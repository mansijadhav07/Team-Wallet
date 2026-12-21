import type { Entry } from "../api";
import { formatIST } from "./time";

/** 125050 -> "1250.50" (integer maths, no floats). */
export const plainRupees = (paise: number) => `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`;

/**
 * One CSV cell. A cell that starts with = + - @ (or a tab or return) would be run as a formula by
 * spreadsheet programs, and memos are typed by users, so those get a leading apostrophe.
 */
export function csvCell(value: string | number | null): string {
  let s = value === null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const CSV_HEADER = ["seq", "id", "type", "amount_rupees", "amount_paise", "memo", "refund_of", "created_at_utc", "created_at_ist", "day_ist", "previous_digest", "digest"];

/** The day's entries, oldest first, ready to save as a .csv file. */
export function ledgerCsv(entries: Entry[]): string {
  const rows = entries.map((e) => [e.seq, e.id, e.type, plainRupees(e.amount), e.amount, e.memo, e.refundOf, e.createdAt, formatIST(e.createdAt), e.day, e.previousDigest, e.digest]);
  return [CSV_HEADER, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
