import type { FastifyError, FastifyReply, FastifyRequest } from "fastify";

export type ErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "INVALID_CREDENTIALS"
  | "EMAIL_TAKEN"
  | "INVALID_RESET_TOKEN"
  | "WRONG_PASSWORD"
  | "TOO_MANY_ATTEMPTS"
  | "NOT_FOUND"
  | "INSUFFICIENT_FUNDS"
  | "REFUND_EXCEEDS_SPEND"
  | "IDEMPOTENCY_MISMATCH"
  | "INTERNAL";

export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ErrorCode,
    public readonly detail: string,
  ) {
    super(detail);
  }
}

export const validation = (detail: string) => new AppError(400, "VALIDATION", detail);
export const tooManyAttempts = (seconds: number) =>
  new AppError(429, "TOO_MANY_ATTEMPTS", `Too many failed attempts. Try again in ${Math.ceil(seconds / 60)} minute(s).`);
export const notFound = (detail = "Resource not found") => new AppError(404, "NOT_FOUND", detail);

/** Every error leaves the API as {"code": "...", "detail": "..."}. */
export function errorHandler(err: FastifyError | AppError, req: FastifyRequest, reply: FastifyReply) {
  if (err instanceof AppError) {
    return reply.status(err.status).send({ code: err.code, detail: err.detail });
  }
  const fe = err as FastifyError;
  // Malformed JSON, wrong content type, oversized body, etc. are client errors.
  if (fe.statusCode && fe.statusCode >= 400 && fe.statusCode < 500) {
    return reply.status(400).send({ code: "VALIDATION", detail: fe.message });
  }
  req.log.error(err);
  return reply.status(500).send({ code: "INTERNAL", detail: "Internal server error" });
}
