const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function below100(n: number): string {
  if (n < 20) return ONES[n]!;
  return TENS[Math.floor(n / 10)]! + (n % 10 ? `-${ONES[n % 10]}` : "");
}

function below1000(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  return [h ? `${ONES[h]} hundred` : "", rest ? below100(rest) : ""].filter(Boolean).join(" ");
}

/** Whole rupees in the Indian system: thousand, lakh, crore. Supports up to 99 crore. */
export function rupeesInWords(n: number): string {
  if (n === 0) return "zero";
  const parts: string[] = [];
  const crore = Math.floor(n / 10_000_000);
  const lakh = Math.floor((n % 10_000_000) / 100_000);
  const thousand = Math.floor((n % 100_000) / 1000);
  const rest = n % 1000;
  if (crore) parts.push(`${below100(crore)} crore`);
  if (lakh) parts.push(`${below100(lakh)} lakh`);
  if (thousand) parts.push(`${below100(thousand)} thousand`);
  if (rest) parts.push(below1000(rest));
  return parts.join(" ");
}

/** 25050 -> "Two hundred fifty rupees and fifty paise only". The way an amount is written on a cheque. */
export function amountInWords(paise: number): string {
  const rupees = Math.floor(paise / 100);
  const ps = paise % 100;
  const parts: string[] = [];
  if (rupees > 0) parts.push(`${rupeesInWords(rupees)} ${rupees === 1 ? "rupee" : "rupees"}`);
  if (ps > 0) parts.push(`${below100(ps)} ${ps === 1 ? "paisa" : "paise"}`);
  const text = parts.length ? parts.join(" and ") : "zero rupees";
  return `${text.charAt(0).toUpperCase()}${text.slice(1)} only`;
}
