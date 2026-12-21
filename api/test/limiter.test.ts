import { describe, expect, it } from "vitest";
import { FailureLimiter } from "../src/lib/rateLimit.js";

describe("FailureLimiter", () => {
  it("blocks at the limit, reports the wait, and frees the key when the window ends", () => {
    let t = 1_000;
    const l = new FailureLimiter(3, 60_000, () => t);
    l.fail("a"); l.fail("a");
    expect(l.blockedFor("a")).toBe(0);
    l.fail("a");
    expect(l.blockedFor("a")).toBe(60);
    t += 30_000;
    expect(l.blockedFor("a")).toBe(30);
    t += 30_001;
    expect(l.blockedFor("a")).toBe(0);
    l.fail("a");
    expect(l.blockedFor("a")).toBe(0);
  });
  it("keeps keys apart and clear() resets one", () => {
    const l = new FailureLimiter(1, 60_000);
    l.fail("a");
    expect(l.blockedFor("a")).toBeGreaterThan(0);
    expect(l.blockedFor("b")).toBe(0);
    l.clear("a");
    expect(l.blockedFor("a")).toBe(0);
  });
});
