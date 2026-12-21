export const MIN_PASSWORD = 8;

export interface Strength {
  /** 0 = empty, 1 = too short, 2 = okay, 3 = good, 4 = strong. Advice only; the rule is 8+ characters. */
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
}

const LABELS = ["", "Too short", "Okay", "Good", "Strong"] as const;

export function passwordStrength(pw: string): Strength {
  if (pw.length === 0) return { score: 0, label: LABELS[0] };
  const chars = Array.from(pw).length;
  if (chars < MIN_PASSWORD) return { score: 1, label: LABELS[1] };
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pw)).length;
  let score = 2;
  if (chars >= 12) score++;
  if (classes >= 3) score++;
  const s = Math.min(score, 4) as 2 | 3 | 4;
  return { score: s, label: LABELS[s] };
}
