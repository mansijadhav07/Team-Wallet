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
