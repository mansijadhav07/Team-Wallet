import type { Entry } from "../api";
import { formatINR } from "./money";
import { formatIST } from "./time";

const TYPE_LABEL = { TOPUP: "Top-up", SPEND: "Payment", REFUND: "Refund" } as const;

export const DIGEST_FORMULA = "SHA-256 of previousDigest, id, type, amount, createdAt, businessId, joined with newline characters";

/** A plain-text proof of one ledger entry that can be pasted into an email or a chat. */
export function receiptText(e: Entry, businessId: string): string {
  return [
    "TEAM WALLET RECEIPT",
    `Entry: ${e.id}`,
    `Type: ${TYPE_LABEL[e.type]}`,
    `Amount: ${formatINR(e.amount)} (${e.amount} paise)`,
    ...(e.memo ? [`Memo: ${e.memo}`] : []),
    ...(e.refundOf ? [`Refund of: ${e.refundOf}`] : []),
    `Recorded: ${formatIST(e.createdAt)} (${e.createdAt})`,
    `Day (IST): ${e.day}, entry number ${e.seq}`,
    `Business: ${businessId}`,
    `Previous digest: ${e.previousDigest}`,
    `Digest: ${e.digest}`,
    `How to check: digest = ${DIGEST_FORMULA}.`,
  ].join("\n");
}

export function receiptJson(e: Entry, businessId: string): string {
  return JSON.stringify({ receipt: "Team Wallet ledger entry", businessId, entry: e, digestFormula: DIGEST_FORMULA }, null, 2);
}
