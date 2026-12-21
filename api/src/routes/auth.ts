import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { z } from "zod";
import { signToken } from "../lib/auth.js";
import { AppError, tooManyAttempts, validation } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import type { FailureLimiter } from "../lib/rateLimit.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const signupBody = z.object({
  businessName: z.string().trim().min(1).max(100),
  email: z.string().trim().max(254).regex(EMAIL),
  password: z.string().min(8).max(1000),
});
const loginBody = z.object({ email: z.string().max(254), password: z.string().max(1000) });

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const first = r.error.issues[0];
    throw validation(`${first?.path.join(".") || "body"}: ${first?.message ?? "invalid"}`);
  }
  return r.data;
}

export function authRoutes(app: FastifyInstance, deps: { pool: pg.Pool; jwtSecret: string; loginLimiter: FailureLimiter }) {
  const { pool, jwtSecret, loginLimiter } = deps;

  app.post("/api/signup", async (req, reply) => {
    const { businessName, email, password } = parse(signupBody, req.body);
    const businessId = newId("biz");
    const userId = newId("usr");
    const passwordHash = await hashPassword(password);
    const now = new Date();
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("INSERT INTO businesses (id, name, created_at) VALUES ($1, $2, $3)", [businessId, businessName, now]);
      await client.query(
        "INSERT INTO users (id, business_id, email, password_hash, created_at) VALUES ($1, $2, $3, $4, $5)",
        [userId, businessId, email, passwordHash, now],
      );
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      if ((err as { code?: string }).code === "23505") throw new AppError(409, "EMAIL_TAKEN", "Email is already registered");
      throw err;
    } finally {
      client.release();
    }
    return reply.status(201).send({ token: signToken(jwtSecret, { userId, businessId }), businessId, userId });
  });

  app.post("/api/login", async (req, reply) => {
    const { email, password } = parse(loginBody, req.body);
    // Counted per email whether or not the account exists, so the limit reveals nothing about accounts.
    const limitKey = `login:${email.trim().toLowerCase()}`;
    const wait = loginLimiter.blockedFor(limitKey);
    if (wait > 0) throw tooManyAttempts(wait);
    const { rows } = await pool.query<{ id: string; business_id: string; password_hash: string; token_version: number }>(
      "SELECT id, business_id, password_hash, token_version FROM users WHERE lower(email) = lower($1)",
      [email.trim()],
    );
    const user = rows[0];
    const ok = await verifyPassword(password, user?.password_hash);
    if (!user || !ok) {
      loginLimiter.fail(limitKey);
      throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }
    loginLimiter.clear(limitKey);
    return reply.send({ token: signToken(jwtSecret, { userId: user.id, businessId: user.business_id }, user.token_version) });
  });
}
