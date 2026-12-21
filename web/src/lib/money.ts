export const MAX_PAISE = 10_000_000;

/** 10000000 -> "₹1,00,000.00" (Indian digit grouping). Pure integer maths: no floating point rupees. */
export function formatINR(paise: number): string {
  const sign = paise < 0 ? "-" : "";
  const abs = Math.abs(paise);
  const rupees = new Intl.NumberFormat("en-IN").format(Math.floor(abs / 100));
  return `${sign}₹${rupees}.${String(abs % 100).padStart(2, "0")}`;
}

/** "250.5" -> 25050. Returns null unless the text is a plain rupee amount with at most 2 decimals. */
export function parseRupees(input: string): number | null {
  const m = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(input.trim().replace(/,/g, ""));
  if (!m) return null;
  return Number(m[1]) * 100 + Number((m[2] ?? "").padEnd(2, "0"));
}

/** Returns the paise amount, or a plain-words problem. */
export function checkAmount(input: string): { paise: number } | { error: string } {
  const paise = parseRupees(input);
  if (paise === null || paise < 1 || paise > MAX_PAISE) {
    return { error: `Enter an amount between ${formatINR(1)} and ${formatINR(MAX_PAISE)}, with at most 2 decimals.` };
  }
  return { paise };
}
