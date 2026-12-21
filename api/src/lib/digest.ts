import { createHash } from "node:crypto";

export const sha256hex = (s: string): string => createHash("sha256").update(s, "utf8").digest("hex");

/** Digest that starts each business's chain for a given IST day. */
export function genesisDigest(businessId: string, day: string): string {
  return sha256hex(["genesis", businessId, day].join("\n"));
}

export interface DigestInput {
  id: string;
  type: string;
  amount: number;
  createdAt: string; // exactly as the API returns it (ISO, ms, trailing Z)
  businessId: string;
}

export function entryDigest(previousDigest: string, e: DigestInput): string {
  return sha256hex([previousDigest, e.id, e.type, String(e.amount), e.createdAt, e.businessId].join("\n"));
}

export interface ChainEntry extends DigestInput {
  day: string;
  seq: number;
  previousDigest: string;
  digest: string;
}

export interface VerifyResult {
  ok: boolean;
  count: number;
  lastDigest: string;
  firstBadEntryId: string | null;
}

/**
 * Recomputes one business-day chain from stored data. `entries` must be ordered by seq.
 * An entry is bad when any of these fail:
 *   - seq is not the expected next number (a gap means an entry was deleted)
 *   - previousDigest is not the digest of the entry before it (a deletion or a swap)
 *   - its digest is not the hash of its own fields (a changed field)
 * Known limit: if the very last entry of a day is deleted nothing follows it, so the chain still looks valid.
 */
export function verifyChain(businessId: string, day: string, entries: ChainEntry[]): VerifyResult {
  let expectedPrev = genesisDigest(businessId, day);
  let firstBadEntryId: string | null = null;
  entries.forEach((e, i) => {
    if (firstBadEntryId) return;
    const good =
      e.seq === i + 1 &&
      e.previousDigest === expectedPrev &&
      e.digest === entryDigest(e.previousDigest, e);
    if (!good) firstBadEntryId = e.id;
    expectedPrev = e.digest;
  });
  const last = entries[entries.length - 1];
  return {
    ok: firstBadEntryId === null,
    count: entries.length,
    lastDigest: last ? last.digest : genesisDigest(businessId, day),
    firstBadEntryId,
  };
}
