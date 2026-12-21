import type { Entry } from "../api";

export interface DaySummary {
  topups: number;
  spends: number;
  refunds: number;
  net: number;
}

/** Totals in paise for one day's entries. Net is what the day did to the balance. */
export function summarize(entries: Entry[]): DaySummary {
  let topups = 0, spends = 0, refunds = 0;
  for (const e of entries) {
    if (e.type === "TOPUP") topups += e.amount;
    else if (e.type === "SPEND") spends += e.amount;
    else refunds += e.amount;
  }
  return { topups, spends, refunds, net: topups - spends + refunds };
}

/** Running net movement through the day, oldest first (entries must be in seq order). */
export function runningNet(entries: Entry[]): { seq: number; createdAt: string; net: number }[] {
  let net = 0;
  return entries.map((e) => {
    net += e.type === "SPEND" ? -e.amount : e.amount;
    return { seq: e.seq, createdAt: e.createdAt, net };
  });
}
