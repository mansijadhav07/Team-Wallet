import type { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
import type pg from "pg";
import { AppError } from "./errors.js";

export interface AuthContext {
  userId: string;
  businessId: string;
}

declare module "fastify" {
  interface FastifyRequest {
    auth: AuthContext;
    idemKey: string;
    clock: Date;
  }
}

export function signToken(secret: string, ctx: AuthContext, version = 0): string {
  return jwt.sign({ biz: ctx.businessId, v: version }, secret, { subject: ctx.userId, expiresIn: "24h", algorithm: "HS256" });
}

/**
 * Runs before the handler. The tenant (businessId) is taken from the verified token only, never from
 * request input. The user row is also checked, so a token is refused once the password was changed.
 */
export function requireAuth(secret: string, pool: pg.Pool) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    const header = req.headers.authorization;
    const unauth = new AppError(401, "UNAUTHENTICATED", "Missing or invalid token");
    if (!header || !/^Bearer\s+\S+$/i.test(header)) throw unauth;
    const token = header.split(/\s+/)[1]!;
    try {
      const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
      if (typeof payload === "string" || !payload.sub || typeof payload.biz !== "string") throw unauth;
      const { rows } = await pool.query<{ business_id: string; token_version: number }>(
        "SELECT business_id, token_version FROM users WHERE id = $1",
        [payload.sub],
      );
      const user = rows[0];
      if (!user || user.business_id !== payload.biz) throw unauth;
      if ((typeof payload.v === "number" ? payload.v : 0) !== user.token_version) throw unauth;
      req.auth = { userId: payload.sub, businessId: payload.biz };
    } catch (err) {
      if (err instanceof AppError) throw err;
      // A bad token is a 401. A database outage must not be reported as one.
      if (err instanceof jwt.JsonWebTokenError || err instanceof jwt.TokenExpiredError || err instanceof jwt.NotBeforeError) throw unauth;
      throw err;
    }
  };
}
