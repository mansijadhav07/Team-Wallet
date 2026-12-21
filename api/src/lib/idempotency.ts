import { createHash } from "node:crypto";
import { validation } from "./errors.js";

/** Reads and validates the Idempotency-Key header (1 to 64 characters). */
export function readIdempotencyKey(headers: Record<string, unknown>): string {
  const raw = headers["idempotency-key"];
  if (typeof raw !== "string" || raw.length < 1 || raw.length > 64) {
    throw validation("Idempotency-Key header is required (1 to 64 characters)");
  }
  return raw;
}

/** Stable hash of the validated request body: property order and whitespace in the raw JSON do not matter. */
export function requestHash(body: Record<string, string | number | null>): string {
  const canonical = JSON.stringify(Object.keys(body).sort().map((k) => [k, body[k]]));
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}
