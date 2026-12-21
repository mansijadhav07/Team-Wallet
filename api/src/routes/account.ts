import { createHash, randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import type pg from "pg";
import { z } from "zod";
import type { Config } from "../config.js";
import { requireAuth, signToken } from "../lib/auth.js";
import { AppError, tooManyAttempts, validation } from "../lib/errors.js";
import { newId } from "../lib/ids.js";
import type { Mailer } from "../lib/mailer.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import type { FailureLimiter } from "../lib/rateLimit.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const password = z.string().min(8).max(1000);
const forgotBody = z.object({ email: z.string().trim().max(254).regex(EMAIL) });
const resetBody = z.object({ token: z.string().min(20).max(200), password });
const changeBody = z.object({ currentPassword: z.string().max(1000), newPassword: password });

const RESET_TTL_MS = 30 * 60 * 1000;
const MAX_LINKS_PER_HOUR = 3;
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const r = schema.safeParse(body);
  if (!r.success) {
    const first = r.error.issues[0];
    throw validation(`${first?.path.join(".") || "body"}: ${first?.message ?? "invalid"}`);
  }
  return r.data;
}

interface Deps {
  pool: pg.Pool;
  config: Config;
  mailer: Mailer;
  limiter: FailureLimiter;
}

/** Account endpoints beyond signup and login: profile, change password, and password reset by email. */
export function accountRoutes(app: FastifyInstance, { pool, config, mailer, limiter }: Deps) {
  const auth = { onRequest: requireAuth(config.jwtSecret, pool) };

  app.get("/api/me", auth, async (req) => {
    const { rows } = await pool.query<{ email: string; name: string }>(
      "SELECT u.email, b.name FROM users u JOIN businesses b ON b.id = u.business_id WHERE u.id = $1 AND u.business_id = $2",
      [req.auth.userId, req.auth.businessId],
    );
    const row = rows[0];
    if (!row) throw new AppError(401, "UNAUTHENTICATED", "Missing or invalid token");
    return { userId: req.auth.userId, businessId: req.auth.businessId, businessName: row.name, email: row.email };
  });

  app.post("/api/change-password", auth, async (req) => {
    const { currentPassword, newPassword } = parse(changeBody, req.body);
    const key = `change:${req.auth.userId}`;
    const wait = limiter.blockedFor(key);
    if (wait > 0) throw tooManyAttempts(wait);
    const { rows } = await pool.query<{ password_hash: string }>("SELECT password_hash FROM users WHERE id = $1", [req.auth.userId]);
    if (!(await verifyPassword(currentPassword, rows[0]?.password_hash))) {
      limiter.fail(key);
      throw new AppError(400, "WRONG_PASSWORD", "Your current password is not correct");
    }
    limiter.clear(key);
    const hash = await hashPassword(newPassword);
    const upd = await pool.query<{ token_version: number }>(
      "UPDATE users SET password_hash = $1, token_version = token_version + 1 WHERE id = $2 RETURNING token_version",
      [hash, req.auth.userId],
    );
    // Every older token is now refused. This fresh one keeps the current session signed in.
    return { token: signToken(config.jwtSecret, { userId: req.auth.userId, businessId: req.auth.businessId }, upd.rows[0]!.token_version) };
  });

  // Always the same answer, so the endpoint cannot be used to find out which emails have accounts.
  app.post("/api/forgot-password", async (req) => {
    const { email } = parse(forgotBody, req.body);
    const { rows } = await pool.query<{ id: string }>("SELECT id FROM users WHERE lower(email) = lower($1)", [email]);
    const user = rows[0];
    let resetLink: string | undefined;
    if (user) {
      const now = new Date();
      const recent = await pool.query<{ n: string }>(
        "SELECT count(*) AS n FROM password_reset_tokens WHERE user_id = $1 AND created_at > $2",
        [user.id, new Date(now.getTime() - 3600_000)],
      );
      if (Number(recent.rows[0]!.n) < MAX_LINKS_PER_HOUR) {
        const token = randomBytes(32).toString("base64url");
        await pool.query(
          "INSERT INTO password_reset_tokens (id, user_id, token_hash, created_at, expires_at) VALUES ($1, $2, $3, $4, $5)",
          [newId("prt"), user.id, sha256(token), now, new Date(now.getTime() + RESET_TTL_MS)],
        );
        resetLink = `${config.appUrl}/?reset=${token}`;
        // Not awaited: sending mail must not make this response slower for real accounts than for unknown ones.
        void mailer({
          to: email,
          subject: "Reset your Team Wallet password",
          text: `Someone asked to reset the password for your Team Wallet account.\n\nOpen this link within 30 minutes to choose a new password:\n${resetLink}\n\nIf this was not you, ignore this email. Your password will not change.`,
        });
      }
    }
    return config.resetDebugLink && resetLink ? { ok: true, resetLink } : { ok: true };
  });

  app.post("/api/reset-password", async (req) => {
    const { token, password: newPassword } = parse(resetBody, req.body);
    const invalid = new AppError(400, "INVALID_RESET_TOKEN", "This reset link is invalid or has expired. Request a new one.");
    const hash = await hashPassword(newPassword);
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query<{ id: string; user_id: string }>(
        "SELECT id, user_id FROM password_reset_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > $2 FOR UPDATE",
        [sha256(token), new Date()],
      );
      const row = rows[0];
      if (!row) {
        await client.query("ROLLBACK");
        throw invalid;
      }
      const now = new Date();
      await client.query("UPDATE users SET password_hash = $1, token_version = token_version + 1 WHERE id = $2", [hash, row.user_id]);
      // This link and any other open links for the account are spent.
      await client.query("UPDATE password_reset_tokens SET used_at = $1 WHERE user_id = $2 AND used_at IS NULL", [now, row.user_id]);
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK").catch(() => {});
      throw err;
    } finally {
      client.release();
    }
    return { ok: true };
  });
}
