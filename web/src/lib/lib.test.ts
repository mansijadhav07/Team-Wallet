import { describe, expect, it } from "vitest";
import { ActionGuard } from "./actionGuard";
import { checkAmount, formatINR, parseRupees } from "./money";
import { summarize, runningNet } from "./summary";
import { formatIST, istToday, shiftDay } from "./time";

describe("money", () => {
  it("formats Indian style", () => {
    expect(formatINR(10_000_000)).toBe("₹1,00,000.00");
    expect(formatINR(0)).toBe("₹0.00");
    expect(formatINR(5)).toBe("₹0.05");
    expect(formatINR(123456789)).toBe("₹12,34,567.89");
    expect(formatINR(99999)).toBe("₹999.99");
  });
  it("parses rupees to integer paise without floats", () => {
    expect(parseRupees("250")).toBe(25000);
    expect(parseRupees("250.5")).toBe(25050);
    expect(parseRupees("0.07")).toBe(7);
    expect(parseRupees("1,00,000")).toBe(10_000_000);
    expect(parseRupees("19.99")).toBe(1999);
  });
  it("rejects junk", () => {
    for (const bad of ["", "abc", "1.234", "-5", "1e3", "1.", ".5", "12 34x"]) expect(parseRupees(bad), bad).toBeNull();
  });
  it("enforces the 1..10,000,000 paise range", () => {
    expect(checkAmount("0")).toHaveProperty("error");
    expect(checkAmount("100000.01")).toHaveProperty("error");
    expect(checkAmount("0.01")).toEqual({ paise: 1 });
    expect(checkAmount("100000")).toEqual({ paise: 10_000_000 });
  });
});

describe("time", () => {
  it("istToday rolls over at 18:30 UTC", () => {
    expect(istToday(Date.parse("2026-12-20T18:29:59.999Z"))).toBe("2026-12-20");
    expect(istToday(Date.parse("2026-12-20T18:30:00.000Z"))).toBe("2026-12-21");
  });
  it("shows IST", () => {
    expect(formatIST("2026-12-20T18:45:00.000Z")).toMatch(/21 Dec 2026.*12:15:00.*am.*IST/i);
  });
});

describe("ActionGuard", () => {
  let n = 0;
  const guard = () => new ActionGuard(() => `key${++n}`);
  const gate = () => { let open!: () => void; const p = new Promise<void>((r) => (open = r)); return { p, open }; };

  it("ignores a double submit while the first is in flight", async () => {
    const g = guard();
    const sent: string[] = [];
    const door = gate();
    const first = g.run("a", async (k) => { sent.push(k); await door.p; return 1; });
    const second = await g.run("a", async (k) => { sent.push(k); return 2; });
    expect(second).toEqual({ ran: false });
    door.open();
    expect(await first).toEqual({ ran: true, value: 1 });
    expect(sent).toHaveLength(1);
  });
  it("reuses the key after a network failure when the form is unchanged", async () => {
    const g = guard();
    const keys: string[] = [];
    await expect(g.run("a", async (k) => { keys.push(k); throw new TypeError("network"); })).rejects.toThrow();
    await g.run("a", async (k) => { keys.push(k); return 1; });
    expect(keys[0]).toBe(keys[1]);
  });
  it("uses a new key once the server has answered, success or refusal", async () => {
    const g = guard();
    const keys: string[] = [];
    await g.run("a", async (k) => { keys.push(k); return 1; });
    await expect(g.run("a", async (k) => { keys.push(k); throw Object.assign(new Error("x"), { status: 409 }); })).rejects.toThrow();
    await g.run("a", async (k) => { keys.push(k); return 1; });
    expect(new Set(keys).size).toBe(3);
  });
  it("uses a new key when the form changed after a network failure", async () => {
    const g = guard();
    const keys: string[] = [];
    await expect(g.run("a", async (k) => { keys.push(k); throw new TypeError("network"); })).rejects.toThrow();
    await g.run("b", async (k) => { keys.push(k); return 1; });
    expect(keys[0]).not.toBe(keys[1]);
  });
});

describe("shiftDay", () => {
  it("moves across month, year and leap boundaries", () => {
    expect(shiftDay("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDay("2027-01-01", -1)).toBe("2026-12-31");
    expect(shiftDay("2028-02-28", 1)).toBe("2028-02-29");
    expect(shiftDay("2026-03-01", -1)).toBe("2026-02-28");
  });
});

describe("summary", () => {
  const e = (type: "TOPUP" | "SPEND" | "REFUND", amount: number, seq: number) =>
    ({ id: `e${seq}`, type, amount, memo: null, refundOf: null, createdAt: "2026-12-21T05:00:00.000Z", day: "2026-12-21", seq, previousDigest: "", digest: "" });
  const list = [e("TOPUP", 10000, 1), e("SPEND", 3000, 2), e("REFUND", 500, 3)];
  it("totals by type and net", () => expect(summarize(list)).toEqual({ topups: 10000, spends: 3000, refunds: 500, net: 7500 }));
  it("running net follows seq", () => expect(runningNet(list).map((p) => p.net)).toEqual([10000, 7000, 7500]));
  it("empty day", () => expect(summarize([])).toEqual({ topups: 0, spends: 0, refunds: 0, net: 0 }));
});
