import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { z } from "zod";
import { signToken } from "../lib/auth.js";
import { AppError, validation } from "../lib/errors.js";
import { newId } from "../lib/ids.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const signupBody = z.object({
  businessName: z.string().trim().min(1).max(100),
  email: z.string().trim().max(254).regex(EMAIL),
  password: z.string().min(8).max(1000),
});
const loginBody = z.object({ email: z.string().max(254), password: z.string().max(1000) });

// bcrypt only reads the first 72 bytes, so hash a fixed-length digest of the password instead.
const prehash = (password: string) => createHash("sha256").update(password, "utf8").digest("base64");
const hashPassword = (password: string) => bcrypt.hash(prehash(password), 10);
// Compared against when the email is unknown so both failure paths cost the same time.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const first = r.error.issues[0];
    throw validation(`${first?.path.join(".") || "body"}: ${first?.message ?? "invalid"}`);
  }
  return r.data;
}

export function authRoutes(app: FastifyInstance, deps: { pool: pg.Pool; jwtSecret: string }) {
  const { pool, jwtSecret } = deps;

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
    const { rows } = await pool.query<{ id: string; business_id: string; password_hash: string }>(
      "SELECT id, business_id, password_hash FROM users WHERE lower(email) = lower($1)",
      [email.trim()],
    );
    const user = rows[0];
    const ok = await bcrypt.compare(prehash(password), user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    return reply.send({ token: signToken(jwtSecret, { userId: user.id, businessId: user.business_id }) });
  });
}
