import type { FastifyReply, FastifyRequest } from "fastify";
import jwt from "jsonwebtoken";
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

export function signToken(secret: string, ctx: AuthContext): string {
  return jwt.sign({ biz: ctx.businessId }, secret, { subject: ctx.userId, expiresIn: "24h", algorithm: "HS256" });
}

/** preHandler: the tenant (businessId) is taken from the verified token only, never from request input. */
export function requireAuth(secret: string) {
  return async (req: FastifyRequest, _reply: FastifyReply) => {
    const header = req.headers.authorization;
    const unauth = new AppError(401, "UNAUTHENTICATED", "Missing or invalid token");
    if (!header || !/^Bearer\s+\S+$/i.test(header)) throw unauth;
    const token = header.split(/\s+/)[1]!;
    try {
      const payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
      if (typeof payload === "string" || !payload.sub || typeof payload.biz !== "string") throw unauth;
      req.auth = { userId: payload.sub, businessId: payload.biz };
    } catch {
      throw unauth;
    }
  };
}
