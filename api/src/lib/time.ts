import { validation } from "./errors.js";

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** The Indian day (YYYY-MM-DD, IST midnight to midnight) an instant falls in. */
export function istDay(instant: Date): string {
  return new Date(instant.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** Strict YYYY-MM-DD check that also rejects impossible dates such as 2026-02-30. */
export function isValidDay(day: string): boolean {
  if (!DAY.test(day)) return false;
  const d = new Date(`${day}T00:00:00.000Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === day;
}

/** Parses an X-Clock value. Any valid ISO instant is accepted and truncated to milliseconds. */
export function parseClock(value: string): Date {
  if (!ISO_INSTANT.test(value)) throw validation("X-Clock must be an ISO 8601 instant");
  const ms = Date.parse(value);
  if (Number.isNaN(ms)) throw validation("X-Clock must be an ISO 8601 instant");
  return new Date(ms); // Date has ms resolution, so extra digits are dropped
}

/** "Now" for a request: X-Clock if present, otherwise the real time (ms precision). */
export function nowFor(headers: Record<string, unknown>): Date {
  const raw = headers["x-clock"];
  if (raw === undefined) return new Date();
  if (typeof raw !== "string") throw validation("X-Clock must be a single value");
  return parseClock(raw);
}
