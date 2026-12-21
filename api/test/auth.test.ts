import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { makeApp, signup, uniqueEmail } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { ctx = await makeApp(); });
afterAll(async () => { await ctx.close(); });

describe("health", () => {
  it("returns ok", async () => {
    const res = await ctx.app.inject({ url: "/health" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
  });
});

describe("signup", () => {
  it("creates business and user", async () => {
    const { res, body } = await signup(ctx.app);
    expect(res.statusCode).toBe(201);
    expect(body.token).toBeTruthy();
    expect(body.businessId).toMatch(/^biz_/);
    expect(body.userId).toMatch(/^usr_/);
  });
  it.each([
    ["short password", { password: "short" }],
    ["missing name", { businessName: "" }],
    ["bad email", { email: "nope" }],
    ["non-string password", { password: 12345678 }],
  ])("400 VALIDATION for %s", async (_n, over) => {
    const { res, body } = await signup(ctx.app, over);
    expect(res.statusCode).toBe(400);
    expect(body.code).toBe("VALIDATION");
  });
  it("400 VALIDATION for malformed JSON and empty body", async () => {
    const bad = await ctx.app.inject({ method: "POST", url: "/api/signup", headers: { "content-type": "application/json" }, payload: "{oops" });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().code).toBe("VALIDATION");
    const empty = await ctx.app.inject({ method: "POST", url: "/api/signup" });
    expect(empty.statusCode).toBe(400);
    expect(empty.json().code).toBe("VALIDATION");
  });
  it("409 EMAIL_TAKEN, case-insensitive", async () => {
    const email = uniqueEmail();
    expect((await signup(ctx.app, { email })).res.statusCode).toBe(201);
    const again = await signup(ctx.app, { email: email.toUpperCase() });
    expect(again.res.statusCode).toBe(409);
    expect(again.body.code).toBe("EMAIL_TAKEN");
  });
  it("only one of two simultaneous signups with one email wins", async () => {
    const email = uniqueEmail();
    const rs = await Promise.all([signup(ctx.app, { email }), signup(ctx.app, { email })]);
    expect(rs.map((r) => r.res.statusCode).sort()).toEqual([201, 409]);
  });
});

describe("login", () => {
  it("returns a token", async () => {
    const email = uniqueEmail();
    await signup(ctx.app, { email, password: "correct-horse" });
    const res = await ctx.app.inject({ method: "POST", url: "/api/login", payload: { email, password: "correct-horse" } });
    expect(res.statusCode).toBe(200);
    expect(res.json().token).toBeTruthy();
  });
  it("same 401 for unknown email and wrong password", async () => {
    const email = uniqueEmail();
    await signup(ctx.app, { email });
    const wrong = await ctx.app.inject({ method: "POST", url: "/api/login", payload: { email, password: "wrong-password" } });
    const unknown = await ctx.app.inject({ method: "POST", url: "/api/login", payload: { email: uniqueEmail(), password: "wrong-password" } });
    expect(wrong.statusCode).toBe(401);
    expect(unknown.statusCode).toBe(401);
    expect(wrong.json()).toEqual(unknown.json());
    expect(wrong.json().code).toBe("INVALID_CREDENTIALS");
  });
});
