import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { entryDigest, genesisDigest } from "../src/lib/digest.js";
import { balanceOf, get, makeApp, newBusiness, newKey, post, refund, spend, topup } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof makeApp>>;
let app: Awaited<ReturnType<typeof makeApp>>["app"];
beforeAll(async () => { ctx = await makeApp(); app = ctx.app; });
afterAll(async () => { await ctx.close(); });

describe("auth on money endpoints", () => {
  it("401 UNAUTHENTICATED without or with a bad token", async () => {
    for (const [method, url] of [["GET", "/api/wallet"], ["POST", "/api/topups"], ["POST", "/api/spends"], ["POST", "/api/spends/x/refunds"]] as const) {
      for (const headers of [{}, { authorization: "Bearer nope" }, { authorization: "Basic abc" }]) {
        const res = await app.inject({ method, url, headers, payload: method === "POST" ? { amount: 1 } : undefined });
        expect(res.statusCode, `${method} ${url}`).toBe(401);
        expect(res.json().code).toBe("UNAUTHENTICATED");
      }
    }
  });
});

describe("amount validation", () => {
  it.each([0, -5, 1.5, 10_000_001, "100", null, true, [1], {}, undefined])("400 VALIDATION for amount %j", async (amount) => {
    const { token } = await newBusiness(app);
    for (const url of ["/api/topups", "/api/spends"]) {
      const res = await post(app, { token, url, body: amount === undefined ? {} : { amount } });
      expect(res.statusCode, `${url} ${JSON.stringify(amount)}`).toBe(400);
      expect(res.json().code).toBe("VALIDATION");
    }
  });
  it("accepts the bounds 1 and 10,000,000", async () => {
    const { token } = await newBusiness(app);
    expect((await topup(app, token, 1)).statusCode).toBe(201);
    expect((await topup(app, token, 10_000_000)).statusCode).toBe(201);
    expect(await balanceOf(app, token)).toBe(10_000_001);
  });
  it("memo: up to 140 chars is ok, 141 is rejected, non-string is rejected", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 1000);
    expect((await spend(app, token, 1, { memo: "a".repeat(140) })).statusCode).toBe(201);
    expect((await spend(app, token, 1, { memo: "a".repeat(141) })).statusCode).toBe(400);
    expect((await post(app, { token, url: "/api/spends", body: { amount: 1, memo: 5 } })).statusCode).toBe(400);
    const none = await spend(app, token, 1);
    expect(none.json().memo).toBeNull();
  });
});

describe("Idempotency-Key header", () => {
  it("400 VALIDATION when missing, empty, or longer than 64", async () => {
    const { token } = await newBusiness(app);
    for (const key of [null, "", "k".repeat(65)]) {
      const res = await topup(app, token, 100, { key });
      expect(res.statusCode, String(key)).toBe(400);
      expect(res.json().code).toBe("VALIDATION");
    }
    expect((await topup(app, token, 100, { key: "k".repeat(64) })).statusCode).toBe(201);
    expect((await topup(app, token, 100, { key: "x" })).statusCode).toBe(201);
  });
  it("same key + same body replays the original response and writes nothing", async () => {
    const { token } = await newBusiness(app);
    const key = newKey();
    const a = await topup(app, token, 5000, { key });
    const b = await topup(app, token, 5000, { key });
    expect(a.statusCode).toBe(201);
    expect(b.statusCode).toBe(201);
    expect(b.json()).toEqual(a.json());
    expect(await balanceOf(app, token)).toBe(5000);
  });
  it("422 IDEMPOTENCY_MISMATCH for a different body or a different endpoint", async () => {
    const { token } = await newBusiness(app);
    const key = newKey();
    await topup(app, token, 5000, { key });
    const diffBody = await topup(app, token, 6000, { key });
    expect(diffBody.statusCode).toBe(422);
    expect(diffBody.json().code).toBe("IDEMPOTENCY_MISMATCH");
    const diffEndpoint = await spend(app, token, 5000, { key });
    expect(diffEndpoint.statusCode).toBe(422);
    expect(await balanceOf(app, token)).toBe(5000);
  });
  it("a different memo is a different body", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 5000);
    const key = newKey();
    await spend(app, token, 100, { key, memo: "a" });
    expect((await spend(app, token, 100, { key, memo: "b" })).statusCode).toBe(422);
    expect((await spend(app, token, 100, { key, memo: "a" })).statusCode).toBe(201);
  });
  it("body key order does not matter; absent memo equals memo null", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 5000);
    const key = newKey();
    const a = await post(app, { token, url: "/api/spends", key, body: { amount: 10 } });
    const b = await post(app, { token, url: "/api/spends", key, body: { memo: null, amount: 10 } });
    expect(b.statusCode).toBe(201);
    expect(b.json().id).toBe(a.json().id);
  });
  it("keys are scoped to a business", async () => {
    const a = await newBusiness(app);
    const b = await newBusiness(app);
    const key = newKey();
    const ra = await topup(app, a.token, 100, { key });
    const rb = await topup(app, b.token, 999, { key });
    expect(ra.statusCode).toBe(201);
    expect(rb.statusCode).toBe(201);
    expect(rb.json().id).not.toBe(ra.json().id);
    expect(await balanceOf(app, b.token)).toBe(999);
  });
  it("a 400 does not burn the key", async () => {
    const { token } = await newBusiness(app);
    const key = newKey();
    expect((await topup(app, token, -1, { key })).statusCode).toBe(400);
    expect((await topup(app, token, 100, { key })).statusCode).toBe(201);
  });
  it("replays a stored 409 INSUFFICIENT_FUNDS even after the balance changed", async () => {
    const { token } = await newBusiness(app);
    const key = newKey();
    const first = await spend(app, token, 100, { key });
    expect(first.statusCode).toBe(409);
    await topup(app, token, 1000);
    const again = await spend(app, token, 100, { key });
    expect(again.statusCode).toBe(409);
    expect(again.json()).toEqual(first.json());
    expect(await balanceOf(app, token)).toBe(1000);
  });
});

describe("balance and spends", () => {
  it("balance = topups - spends + refunds", async () => {
    const { token } = await newBusiness(app);
    expect(await balanceOf(app, token)).toBe(0);
    await topup(app, token, 10000);
    const s = (await spend(app, token, 3000)).json();
    expect(await balanceOf(app, token)).toBe(7000);
    await refund(app, token, s.id, 1000);
    expect(await balanceOf(app, token)).toBe(8000);
  });
  it("INSUFFICIENT_FUNDS exactly at the boundary", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 500);
    const over = await spend(app, token, 501);
    expect(over.statusCode).toBe(409);
    expect(over.json().code).toBe("INSUFFICIENT_FUNDS");
    expect((await spend(app, token, 500)).statusCode).toBe(201);
    expect(await balanceOf(app, token)).toBe(0);
    expect((await spend(app, token, 1)).statusCode).toBe(409);
  });
  it("spend on an empty wallet is refused", async () => {
    const { token } = await newBusiness(app);
    expect((await spend(app, token, 1)).statusCode).toBe(409);
  });
});

describe("refunds", () => {
  it("partial, then the rest, then 409 REFUND_EXCEEDS_SPEND", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 10000);
    const s = (await spend(app, token, 1000)).json();
    const r1 = await refund(app, token, s.id, 400);
    expect(r1.statusCode).toBe(201);
    expect(r1.json().type).toBe("REFUND");
    expect(r1.json().refundOf).toBe(s.id);
    expect((await refund(app, token, s.id, 601)).json().code).toBe("REFUND_EXCEEDS_SPEND");
    expect((await refund(app, token, s.id, 600)).statusCode).toBe(201);
    const over = await refund(app, token, s.id, 1);
    expect(over.statusCode).toBe(409);
    expect(over.json().code).toBe("REFUND_EXCEEDS_SPEND");
    expect(await balanceOf(app, token)).toBe(10000);
  });
  it("one refund larger than the spend is refused", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 10000);
    const s = (await spend(app, token, 100)).json();
    expect((await refund(app, token, s.id, 101)).statusCode).toBe(409);
  });
  it("404 NOT_FOUND for a topup, a refund, an unknown id, or another business's spend", async () => {
    const a = await newBusiness(app);
    const b = await newBusiness(app);
    const t = (await topup(app, a.token, 1000)).json();
    const s = (await spend(app, a.token, 100)).json();
    const r = (await refund(app, a.token, s.id, 10)).json();
    for (const id of [t.id, r.id, "ent_doesnotexist"]) {
      const res = await refund(app, a.token, id, 1);
      expect(res.statusCode, id).toBe(404);
      expect(res.json().code).toBe("NOT_FOUND");
    }
    const cross = await refund(app, b.token, s.id, 10);
    const missing = await refund(app, b.token, "ent_doesnotexist", 10);
    expect(cross.statusCode).toBe(404);
    expect(cross.json()).toEqual({ ...missing.json() });
    expect(await balanceOf(app, a.token)).toBe(910);
  });
  it("validates amount and key before looking up the spend", async () => {
    const { token } = await newBusiness(app);
    expect((await refund(app, token, "ent_nope", 0)).statusCode).toBe(400);
    expect((await refund(app, token, "ent_nope", 5, { key: null })).statusCode).toBe(400);
  });
  it("same key on a different spend id is a mismatch", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 1000);
    const s1 = (await spend(app, token, 100)).json();
    const s2 = (await spend(app, token, 100)).json();
    const key = newKey();
    expect((await refund(app, token, s1.id, 10, { key })).statusCode).toBe(201);
    expect((await refund(app, token, s2.id, 10, { key })).statusCode).toBe(422);
  });
});

describe("entry shape, digests and time", () => {
  it("returns the documented entry object with a valid chain", async () => {
    const { token, businessId } = await newBusiness(app);
    const a = (await topup(app, token, 100000, { clock: "2026-12-20T18:45:00.000Z" })).json();
    expect(Object.keys(a).sort()).toEqual(["amount", "createdAt", "day", "digest", "id", "memo", "previousDigest", "refundOf", "seq", "type"]);
    expect(a).toMatchObject({ type: "TOPUP", amount: 100000, memo: null, refundOf: null, createdAt: "2026-12-20T18:45:00.000Z", day: "2026-12-21", seq: 1 });
    expect(a.previousDigest).toBe(genesisDigest(businessId, "2026-12-21"));
    expect(a.digest).toBe(entryDigest(a.previousDigest, { id: a.id, type: a.type, amount: a.amount, createdAt: a.createdAt, businessId }));
    const b = (await spend(app, token, 5, { clock: "2026-12-20T18:45:01.000Z" })).json();
    expect(b.seq).toBe(2);
    expect(b.previousDigest).toBe(a.digest);
  });
  it("X-Clock decides createdAt and the IST day; seq restarts each day", async () => {
    const { token } = await newBusiness(app);
    const x = (await topup(app, token, 10, { clock: "2026-12-20T18:29:59.999Z" })).json();
    const y = (await topup(app, token, 10, { clock: "2026-12-20T18:30:00.000Z" })).json();
    expect([x.day, x.seq]).toEqual(["2026-12-20", 1]);
    expect([y.day, y.seq]).toEqual(["2026-12-21", 1]);
    expect(y.createdAt).toBe("2026-12-20T18:30:00.000Z");
  });
  it("without X-Clock uses the real time; invalid X-Clock is 400", async () => {
    const { token } = await newBusiness(app);
    const e = (await topup(app, token, 10)).json();
    expect(Math.abs(Date.parse(e.createdAt) - Date.now())).toBeLessThan(5000);
    expect(e.createdAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect((await topup(app, token, 10, { clock: "not-a-date" })).statusCode).toBe(400);
  });
});

describe("concurrency", () => {
  it("50 simultaneous spends of 100 against a balance of 1000: exactly 10 succeed, balance never negative", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 1000);
    const results = await Promise.all(Array.from({ length: 50 }, () => spend(app, token, 100)));
    const codes = results.map((r) => r.statusCode);
    expect(codes.filter((c) => c === 201)).toHaveLength(10);
    expect(codes.filter((c) => c === 409)).toHaveLength(40);
    expect(await balanceOf(app, token)).toBe(0);
  });
  it("the same key sent 25 times at once creates one entry and every reply is identical", async () => {
    const { token } = await newBusiness(app);
    const key = newKey();
    const results = await Promise.all(Array.from({ length: 25 }, () => topup(app, token, 700, { key })));
    expect(new Set(results.map((r) => r.statusCode))).toEqual(new Set([201]));
    expect(new Set(results.map((r) => r.body)).size).toBe(1);
    expect(await balanceOf(app, token)).toBe(700);
  });
  it("concurrent mixed writes give seq 1..n with no gaps and an unforked chain", async () => {
    const { token, businessId } = await newBusiness(app);
    await topup(app, token, 100000, { clock: "2026-12-22T05:00:00.000Z" });
    const writes = Array.from({ length: 40 }, (_, i) =>
      i % 2 ? topup(app, token, 10, { clock: "2026-12-22T05:00:01.000Z" }) : spend(app, token, 10, { clock: "2026-12-22T05:00:01.000Z" }),
    );
    const res = await Promise.all(writes);
    expect(res.every((r) => r.statusCode === 201)).toBe(true);
    const { rows } = await ctx.pool.query(
      "SELECT seq, previous_digest, digest FROM ledger_entries WHERE business_id = $1 AND day = '2026-12-22' ORDER BY seq",
      [businessId],
    );
    expect(rows.map((r) => r.seq)).toEqual(Array.from({ length: 41 }, (_, i) => i + 1));
    expect(rows[0].previous_digest).toBe(genesisDigest(businessId, "2026-12-22"));
    for (let i = 1; i < rows.length; i++) expect(rows[i].previous_digest).toBe(rows[i - 1].digest);
    expect(new Set(rows.map((r) => r.previous_digest)).size).toBe(41);
  });
  it("concurrent refunds cannot exceed the spend", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 10000);
    const s = (await spend(app, token, 1000)).json();
    const results = await Promise.all(Array.from({ length: 20 }, () => refund(app, token, s.id, 100)));
    expect(results.filter((r) => r.statusCode === 201)).toHaveLength(10);
    expect(results.filter((r) => r.statusCode === 409)).toHaveLength(10);
    expect(await balanceOf(app, token)).toBe(10000);
  });
  it("different businesses do not interfere", async () => {
    const bs = await Promise.all(Array.from({ length: 5 }, () => newBusiness(app)));
    await Promise.all(bs.map((b, i) => topup(app, b.token, (i + 1) * 100)));
    const balances = await Promise.all(bs.map((b) => balanceOf(app, b.token)));
    expect(balances).toEqual([100, 200, 300, 400, 500]);
  });
});

describe("immutability", () => {
  it("the database rejects UPDATE, DELETE and TRUNCATE on ledger_entries", async () => {
    const { token, businessId } = await newBusiness(app);
    await topup(app, token, 100);
    await expect(ctx.pool.query("UPDATE ledger_entries SET amount = 1 WHERE business_id = $1", [businessId])).rejects.toThrow(/append-only/);
    await expect(ctx.pool.query("DELETE FROM ledger_entries WHERE business_id = $1", [businessId])).rejects.toThrow(/append-only/);
    await expect(ctx.pool.query("TRUNCATE ledger_entries")).rejects.toThrow(/append-only/);
    expect(await balanceOf(app, token)).toBe(100);
  });
});

void get;
