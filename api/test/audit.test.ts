import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { istDay } from "../src/lib/time.js";
import { balanceOf, get, makeApp, newBusiness, newKey, post, spend, topup } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof makeApp>>;
let app: Awaited<ReturnType<typeof makeApp>>["app"];
beforeAll(async () => { ctx = await makeApp(); app = ctx.app; });
afterAll(async () => { await ctx.close(); });

describe("audit: edge cases beyond the happy path", () => {
  it("memo limit counts characters, not UTF-16 units (140 emoji ok, 141 rejected)", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 1000);
    expect((await spend(app, token, 1, { memo: "😀".repeat(140) })).statusCode).toBe(201);
    expect((await spend(app, token, 1, { memo: "😀".repeat(141) })).statusCode).toBe(400);
  });
  it("401 wins over a malformed body", async () => {
    const res = await app.inject({ method: "POST", url: "/api/topups", headers: { "content-type": "application/json" }, payload: "{oops" });
    expect(res.statusCode).toBe(401);
  });
  it("body of null, array, string or wrong content type is 400 VALIDATION", async () => {
    const { token } = await newBusiness(app);
    for (const payload of ["null", "[]", '"x"', "5"]) {
      const res = await app.inject({
        method: "POST", url: "/api/topups",
        headers: { authorization: `Bearer ${token}`, "idempotency-key": newKey(), "content-type": "application/json" }, payload,
      });
      expect(res.statusCode, payload).toBe(400);
      expect(res.json().code).toBe("VALIDATION");
    }
    const text = await app.inject({
      method: "POST", url: "/api/topups",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": newKey(), "content-type": "text/plain" }, payload: "amount=5",
    });
    expect(text.statusCode).toBe(400);
  });
  it("a bad body with a reused key is a 400, not a 422 (validation runs first)", async () => {
    const { token } = await newBusiness(app);
    const key = newKey();
    await topup(app, token, 100, { key });
    expect((await topup(app, token, -3, { key })).statusCode).toBe(400);
  });
  it("amount 100.0 arrives as the integer 100 and is accepted", async () => {
    const { token } = await newBusiness(app);
    const res = await app.inject({
      method: "POST", url: "/api/topups",
      headers: { authorization: `Bearer ${token}`, "idempotency-key": newKey(), "content-type": "application/json" }, payload: '{"amount": 100.0}',
    });
    expect(res.statusCode).toBe(201);
    expect(res.json().amount).toBe(100);
  });
  it("failed spends write nothing and leave the balance alone", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 100);
    await Promise.all(Array.from({ length: 10 }, () => spend(app, token, 101)));
    expect(await balanceOf(app, token)).toBe(100);
    const { entries } = (await get(app, token, "/api/ledger")).json();
    expect(entries).toHaveLength(1);
  });
  it("GET /api/ledger default day follows X-Clock, else real IST today", async () => {
    const { token } = await newBusiness(app);
    await topup(app, token, 5, { clock: "2026-12-20T18:45:00.000Z" });
    const withClock = (await get(app, token, "/api/ledger", { "x-clock": "2026-12-20T19:00:00.000Z" })).json();
    expect(withClock.day).toBe("2026-12-21");
    expect(withClock.entries).toHaveLength(1);
    expect((await get(app, token, "/api/ledger")).json().day).toBe(istDay(new Date()));
  });
  it("every error body is exactly {code, detail}", async () => {
    const { token } = await newBusiness(app);
    const errors = [
      await app.inject({ url: "/api/wallet" }),
      await spend(app, token, 1),
      await topup(app, token, 0),
      await get(app, token, "/api/entries/nope"),
      await app.inject({ url: "/api/does-not-exist" }),
    ];
    for (const r of errors) {
      expect(Object.keys(r.json()).sort()).toEqual(["code", "detail"]);
      expect(typeof r.json().detail).toBe("string");
    }
  });
  it("CORS preflight allows the headers the web app sends", async () => {
    const res = await app.inject({
      method: "OPTIONS", url: "/api/spends",
      headers: { origin: "https://example.vercel.app", "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type,idempotency-key,x-clock" },
    });
    expect(res.statusCode).toBe(204);
    expect(res.headers["access-control-allow-headers"]).toMatch(/idempotency-key/);
  });
  it("two businesses cannot see each other's idempotent replay", async () => {
    const a = await newBusiness(app);
    const b = await newBusiness(app);
    const key = newKey();
    const ea = (await topup(app, a.token, 111, { key })).json();
    const eb = (await post(app, { token: b.token, url: "/api/topups", body: { amount: 111 }, key })).json();
    expect(eb.id).not.toBe(ea.id);
    expect((await get(app, b.token, `/api/entries/${ea.id}`)).statusCode).toBe(404);
  });
});
