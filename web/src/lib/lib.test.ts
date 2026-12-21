import { describe, expect, it } from "vitest";
import { ActionGuard } from "./actionGuard";
import { entryDigest, genesisDigest, sha256hex, tamper, verifyChainLocal, type ChainEntry } from "./chain";
import { csvCell, ledgerCsv, plainRupees } from "./csv";
import { businessIdFromToken } from "./jwt";
import { passwordStrength } from "./password";
import { parseResetToken, withoutResetParam } from "./resetLink";
import { receiptText } from "./receipt";
import { sha256Bytes } from "./sha256";
import { amountInWords, rupeesInWords } from "./words";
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

describe("sha256 and the chain (spec worked example)", () => {
  it("matches the digests printed in the brief", async () => {
    const g = await genesisDigest("biz_demo", "2026-12-21");
    expect(g).toBe("354c36834472c1f48a796d9a2cc807d6eb8c08280118585712572ef64795b114");
    expect(await entryDigest(g, { id: "ent_001", type: "TOPUP", amount: 100000, createdAt: "2026-12-20T18:45:00.000Z" }, "biz_demo")).toBe(
      "9da402d550c532b7fc85358ce15b50c1760b14408bf3ffb5ca7d2e84dd5b821b",
    );
  });
  it("the no-Web-Crypto fallback agrees with Web Crypto, including multi-block and non-ASCII input", async () => {
    const enc = new TextEncoder();
    const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    for (const text of ["", "abc", "x".repeat(55), "x".repeat(56), "x".repeat(64), "x".repeat(1000), "₹ रुपया 😀 \n line"]) {
      expect(hex(sha256Bytes(enc.encode(text))), JSON.stringify(text.slice(0, 12))).toBe(await sha256hex(text));
    }
  });

  async function chain(n = 5): Promise<ChainEntry[]> {
    const out: ChainEntry[] = [];
    let prev = await genesisDigest("biz_t", "2026-12-21");
    for (let i = 1; i <= n; i++) {
      const e = { id: `ent_${i}`, type: i % 2 ? "TOPUP" : "SPEND", amount: i * 100, createdAt: `2026-12-21T05:00:0${i}.000Z` };
      const digest = await entryDigest(prev, e, "biz_t");
      out.push({ ...e, seq: i, previousDigest: prev, digest });
      prev = digest;
    }
    return out;
  }
  it("accepts an untouched chain and reports the last digest", async () => {
    const c = await chain();
    const r = await verifyChainLocal("biz_t", "2026-12-21", c);
    expect(r).toMatchObject({ ok: true, count: 5, lastDigest: c[4]!.digest, firstBadEntryId: null });
    expect(r.rows.every((x) => x.status === "ok")).toBe(true);
  });
  it("an empty day is ok with the genesis digest", async () => {
    expect(await verifyChainLocal("biz_t", "2026-12-21", [])).toMatchObject({ ok: true, count: 0, lastDigest: await genesisDigest("biz_t", "2026-12-21") });
  });
  it("changed amount breaks at that entry with reason digest, later entries are marked after", async () => {
    const c = tamper(await chain(), "change", 2, 99999);
    const r = await verifyChainLocal("biz_t", "2026-12-21", c);
    expect(r).toMatchObject({ ok: false, firstBadEntryId: "ent_3" });
    expect(r.rows.map((x) => x.status)).toEqual(["ok", "ok", "bad", "after", "after"]);
    expect(r.rows[2]!.reason).toBe("digest");
  });
  it("removed middle entry is caught at the next entry (seq)", async () => {
    const r = await verifyChainLocal("biz_t", "2026-12-21", tamper(await chain(), "remove", 1));
    expect(r).toMatchObject({ ok: false, firstBadEntryId: "ent_3" });
    expect(r.rows[1]!.reason).toBe("seq");
  });
  it("swapped neighbours are caught at the first swapped position", async () => {
    const r = await verifyChainLocal("biz_t", "2026-12-21", tamper(await chain(), "swap", 1));
    expect(r).toMatchObject({ ok: false, firstBadEntryId: "ent_3" });
  });
  it("a removed LAST entry cannot be detected (known limit of a chain)", async () => {
    expect((await verifyChainLocal("biz_t", "2026-12-21", tamper(await chain(), "remove", 4))).ok).toBe(true);
  });
  it("tamper never mutates the original", async () => {
    const c = await chain();
    const before = JSON.stringify(c);
    tamper(c, "change", 0, 1); tamper(c, "remove", 0); tamper(c, "swap", 0);
    expect(JSON.stringify(c)).toBe(before);
  });
});

describe("amount in words (Indian system)", () => {
  it.each([
    [25050, "Two hundred fifty rupees and fifty paise only"],
    [10_000_000, "One lakh rupees only"],
    [12_550_000, "One lakh twenty-five thousand five hundred rupees only"],
    [100, "One rupee only"],
    [1, "One paisa only"],
    [101, "One rupee and one paisa only"],
    [150_000_000, "Fifteen lakh rupees only"],
    [1_000_000_000, "One crore rupees only"],
    [123_456_789_00, "Twelve crore thirty-four lakh fifty-six thousand seven hundred eighty-nine rupees only"],
    [0, "Zero rupees only"],
  ])("%d paise", (p, text) => expect(amountInWords(p)).toBe(text));
  it("rupeesInWords handles round numbers", () => {
    expect(rupeesInWords(1000)).toBe("one thousand");
    expect(rupeesInWords(99999)).toBe("ninety-nine thousand nine hundred ninety-nine");
  });
});

describe("csv", () => {
  it("escapes commas, quotes and newlines", () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
    expect(csvCell(null)).toBe("");
    expect(csvCell(42)).toBe("42");
  });
  it("neutralises spreadsheet formulas typed into a memo", () => {
    for (const bad of ["=1+1", "+cmd", "-2", "@SUM(A1)"]) expect(csvCell(bad).startsWith("'"), bad).toBe(true);
  });
  it("formats paise to plain rupees without floats", () => {
    expect(plainRupees(125050)).toBe("1250.50");
    expect(plainRupees(5)).toBe("0.05");
  });
  it("builds a header plus one row per entry", () => {
    const e = { id: "ent_1", type: "SPEND" as const, amount: 125050, memo: "Tea, snacks", refundOf: null, createdAt: "2026-12-20T18:45:00.000Z", day: "2026-12-21", seq: 1, previousDigest: "p", digest: "d" };
    const lines = ledgerCsv([e]).trimEnd().split("\r\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^seq,id,type,amount_rupees,amount_paise,memo/);
    expect(lines[1]).toContain('1,ent_1,SPEND,1250.50,125050,"Tea, snacks"');
    expect(lines[1]).toContain("21 Dec 2026, 12:15:00");
  });
});

describe("jwt and receipt", () => {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  it("reads the business id from the token payload", () => {
    expect(businessIdFromToken(`h.${b64({ biz: "biz_abc", sub: "usr_1" })}.s`)).toBe("biz_abc");
  });
  it("returns null for junk", () => {
    for (const bad of [null, "", "abc", "a.b.c", "a.!!!.c"]) expect(businessIdFromToken(bad as string | null), String(bad)).toBeNull();
  });
  it("receipt text carries the proof fields", () => {
    const t = receiptText({ id: "ent_9", type: "SPEND", amount: 125050, memo: "Tea", refundOf: null, createdAt: "2026-12-20T18:45:00.000Z", day: "2026-12-21", seq: 2, previousDigest: "aaa", digest: "bbb" }, "biz_x");
    for (const part of ["ent_9", "Payment", "₹1,250.50", "125050 paise", "Memo: Tea", "biz_x", "Previous digest: aaa", "Digest: bbb", "2026-12-21"]) expect(t).toContain(part);
  });
});

describe("password strength", () => {
  it("is advice only and scores by length and variety", () => {
    expect(passwordStrength("").score).toBe(0);
    expect(passwordStrength("abc1234").score).toBe(1); // 7 characters
    expect(passwordStrength("abcdefgh").score).toBe(2);
    expect(passwordStrength("abcdefghijkl").score).toBe(3); // long
    expect(passwordStrength("Abcdef1!").score).toBe(3); // varied
    expect(passwordStrength("Abcdefghij1!").score).toBe(4);
    expect(passwordStrength("Abcdefghij1!").label).toBe("Strong");
  });
  it("counts characters, not bytes", () => {
    expect(passwordStrength("ééééééé").score).toBe(1); // 7 characters, 14 bytes
    expect(passwordStrength("éééééééé").score).toBe(2);
  });
});

describe("reset link", () => {
  const tok = "A".repeat(43);
  it("reads a well-formed token and ignores junk", () => {
    expect(parseResetToken(`?reset=${tok}`)).toBe(tok);
    expect(parseResetToken(`?x=1&reset=${tok}`)).toBe(tok);
    expect(parseResetToken("")).toBeNull();
    expect(parseResetToken("?reset=short")).toBeNull();
    expect(parseResetToken("?reset=<script>alert(1)</script>aaaaaaaaaaaaaaaa")).toBeNull();
  });
  it("removes only the reset parameter from the address", () => {
    expect(withoutResetParam(`https://app.example/?reset=${tok}`)).toBe("/");
    expect(withoutResetParam(`https://app.example/?a=1&reset=${tok}#x`)).toBe("/?a=1#x");
  });
});
