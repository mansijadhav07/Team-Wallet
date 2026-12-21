/**
 * Counts failures per key inside a sliding window. In memory, so it is per server process, which is
 * enough for a single instance and keeps guessing of one account's password slow.
 */
export class FailureLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();
  constructor(private readonly max: number, private readonly windowMs: number, private readonly now: () => number = Date.now) {}

  /** Seconds until the key may try again, or 0 if it is not blocked. */
  blockedFor(key: string): number {
    const h = this.hits.get(key);
    if (!h || h.resetAt <= this.now()) return 0;
    return h.count >= this.max ? Math.ceil((h.resetAt - this.now()) / 1000) : 0;
  }

  fail(key: string): void {
    const t = this.now();
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (v.resetAt <= t) this.hits.delete(k);
    const h = this.hits.get(key);
    if (!h || h.resetAt <= t) this.hits.set(key, { count: 1, resetAt: t + this.windowMs });
    else h.count++;
  }

  clear(key: string): void {
    this.hits.delete(key);
  }
}
