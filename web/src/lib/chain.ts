import { sha256Bytes } from "./sha256";

/** Everything the digest formula in the brief needs, plus seq for the order check. */
export interface ChainEntry {
  id: string;
  type: string;
  amount: number;
  createdAt: string;
  seq: number;
  previousDigest: string;
  digest: string;
}

export type RowStatus = "ok" | "bad" | "after";
export type BadReason = "seq" | "link" | "digest";

export interface RowResult {
  id: string;
  seq: number;
  status: RowStatus;
  reason?: BadReason;
}

export interface ChainResult {
  ok: boolean;
  count: number;
  lastDigest: string;
  firstBadEntryId: string | null;
  rows: RowResult[];
}

const toHex = (bytes: Uint8Array) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");

/** SHA-256 of a UTF-8 string as lowercase hex. Uses Web Crypto when the browser has it. */
export async function sha256hex(s: string): Promise<string> {
  const data = new TextEncoder().encode(s);
  const subtle = globalThis.crypto?.subtle;
  if (subtle) return toHex(new Uint8Array(await subtle.digest("SHA-256", data)));
  return toHex(sha256Bytes(data));
}

export const genesisDigest = (businessId: string, day: string) => sha256hex(["genesis", businessId, day].join("\n"));

export const entryDigest = (previousDigest: string, e: Pick<ChainEntry, "id" | "type" | "amount" | "createdAt">, businessId: string) =>
  sha256hex([previousDigest, e.id, e.type, String(e.amount), e.createdAt, businessId].join("\n"));

/**
 * Re-checks one business-day chain from the entries alone, with the formula in the brief.
 * `entries` must be in the order they will be checked (seq ascending). Stops at the first break:
 *   seq     the entry number is not the next one (an entry was removed)
 *   link    previousDigest is not the digest of the entry before it (removed or reordered)
 *   digest  the stored digest is not the hash of the entry's own fields (a field was changed)
 */
export async function verifyChainLocal(businessId: string, day: string, entries: ChainEntry[]): Promise<ChainResult> {
  let expectedPrev = await genesisDigest(businessId, day);
  let firstBad: string | null = null;
  const rows: RowResult[] = [];
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i]!;
    if (firstBad) {
      rows.push({ id: e.id, seq: e.seq, status: "after" });
      continue;
    }
    let reason: BadReason | undefined;
    if (e.seq !== i + 1) reason = "seq";
    else if (e.previousDigest !== expectedPrev) reason = "link";
    else if (e.digest !== (await entryDigest(e.previousDigest, e, businessId))) reason = "digest";
    if (reason) {
      firstBad = e.id;
      rows.push({ id: e.id, seq: e.seq, status: "bad", reason });
    } else {
      rows.push({ id: e.id, seq: e.seq, status: "ok" });
    }
    expectedPrev = e.digest;
  }
  const last = entries[entries.length - 1];
  return { ok: firstBad === null, count: entries.length, lastDigest: last ? last.digest : await genesisDigest(businessId, day), firstBadEntryId: firstBad, rows };
}

export type TamperKind = "change" | "remove" | "swap";

/** Returns a modified copy for the tamper demo. The real ledger is never touched. */
export function tamper(entries: ChainEntry[], kind: TamperKind, index: number, newAmount?: number): ChainEntry[] {
  const copy = entries.map((e) => ({ ...e }));
  if (kind === "change") {
    const e = copy[index];
    if (e) e.amount = newAmount ?? e.amount + 100;
  } else if (kind === "remove") {
    copy.splice(index, 1);
  } else if (index + 1 < copy.length) {
    [copy[index], copy[index + 1]] = [copy[index + 1]!, copy[index]!];
  }
  return copy;
}

/** "9da402d5…821b" for display. */
export const shortDigest = (d: string) => (d.length > 16 ? `${d.slice(0, 8)}…${d.slice(-4)}` : d);
