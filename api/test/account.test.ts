import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { get, makeApp, signup, uniqueEmail } from "./helpers.js";

let ctx: Awaited<ReturnType<typeof makeApp>>;
beforeAll(async () => { ctx = await makeApp(); });
afterAll(async () => { await ctx.close(); });

const json = (app: typeof ctx.app, url: string, payload: unknown, token?: string) =>
  app.inject({ method: "POST", url, payload: payload as object, headers: token ? { authorization: `Bearer ${token}` } : {} });
const login = (email: string, password: string) => json(ctx.app, "/api/login", { email, password });
const tokenOf = (link: string) => new URL(link).searchParams.get("reset")!;

async function account(password = "password123") {
  const email = uniqueEmail();
  const { body } = await signup(ctx.app, { email, password });
  return { email, token: body.token!, userId: body.userId! };
}
async function requestLink(email: string) {
  const res = await json(ctx.app, "/api/forgot-password", { email });
  return { res, link: res.json().resetLink as string | undefined };
}

describe("GET /api/me", () => {
  it("returns the signed-in account", async () => {
    const a = await account();
    const res = await get(ctx.app, a.token, "/api/me");
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ email: a.email, businessName: "Test Biz", userId: a.userId });
  });
  it("401 without a token", async () => {
    const res = await ctx.app.inject({ url: "/api/me" });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe("UNAUTHENTICATED");
  });
});

describe("forgot password", () => {
  it("gives the same answer for unknown and known emails, and never leaks the link when debug is off", async () => {
    const off = await makeApp({ resetDebugLink: false });
    try {
      const a = await account();
      const known = await off.app.inject({ method: "POST", url: "/api/forgot-password", payload: { email: a.email } });
      const unknown = await off.app.inject({ method: "POST", url: "/api/forgot-password", payload: { email: "nobody-here@example.com" } });
      expect(known.statusCode).toBe(200);
      expect(known.json()).toEqual({ ok: true });
      expect(unknown.json()).toEqual({ ok: true });
    } finally { await off.close(); }
  });
  it("debug mode returns a link only for real accounts, matched case-insensitively", async () => {
    const a = await account();
    expect((await requestLink("nobody-here@example.com")).link).toBeUndefined();
    const { link } = await requestLink(a.email.toUpperCase());
    expect(link).toContain("/?reset=");
  });
  it("400 VALIDATION for a malformed email", async () => {
    const res = await json(ctx.app, "/api/forgot-password", { email: "nope" });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("VALIDATION");
  });
  it("stores only a hash of the token", async () => {
    const a = await account();
    const { link } = await requestLink(a.email);
    const { rows } = await ctx.pool.query("SELECT token_hash FROM password_reset_tokens WHERE user_id = $1", [a.userId]);
    expect(rows).toHaveLength(1);
    expect(rows[0].token_hash).not.toContain(tokenOf(link!));
    expect(rows[0].token_hash).toMatch(/^[0-9a-f]{64}$/);
  });
  it("issues at most 3 links an hour per account", async () => {
    const a = await account();
    for (let i = 0; i < 3; i++) expect((await requestLink(a.email)).link).toBeDefined();
    const fourth = await requestLink(a.email);
    expect(fourth.res.statusCode).toBe(200);
    expect(fourth.link).toBeUndefined();
  });
});

describe("reset password", () => {
  it("sets the new password, and the old one stops working", async () => {
    const a = await account();
    const { link } = await requestLink(a.email);
    const res = await json(ctx.app, "/api/reset-password", { token: tokenOf(link!), password: "brand-new-pass" });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ ok: true });
    expect((await login(a.email, "brand-new-pass")).statusCode).toBe(200);
    expect((await login(a.email, "password123")).statusCode).toBe(401);
  });
  it("a link works once", async () => {
    const a = await account();
    const { link } = await requestLink(a.email);
    const t = tokenOf(link!);
    expect((await json(ctx.app, "/api/reset-password", { token: t, password: "first-new-pass" })).statusCode).toBe(200);
    const again = await json(ctx.app, "/api/reset-password", { token: t, password: "second-new-pass" });
    expect(again.statusCode).toBe(400);
    expect(again.json().code).toBe("INVALID_RESET_TOKEN");
    expect((await login(a.email, "first-new-pass")).statusCode).toBe(200);
  });
  it("an expired link is refused", async () => {
    const a = await account();
    const { link } = await requestLink(a.email);
    await ctx.pool.query("UPDATE password_reset_tokens SET expires_at = now() - interval '1 minute' WHERE user_id = $1", [a.userId]);
    const res = await json(ctx.app, "/api/reset-password", { token: tokenOf(link!), password: "brand-new-pass" });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("INVALID_RESET_TOKEN");
    expect((await login(a.email, "password123")).statusCode).toBe(200);
  });
  it("a made-up token is refused", async () => {
    const res = await json(ctx.app, "/api/reset-password", { token: "x".repeat(43), password: "brand-new-pass" });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("INVALID_RESET_TOKEN");
  });
  it("a too-short password is a VALIDATION error and does not spend the link", async () => {
    const a = await account();
    const { link } = await requestLink(a.email);
    const bad = await json(ctx.app, "/api/reset-password", { token: tokenOf(link!), password: "short" });
    expect(bad.statusCode).toBe(400);
    expect(bad.json().code).toBe("VALIDATION");
    expect((await json(ctx.app, "/api/reset-password", { token: tokenOf(link!), password: "long-enough-pass" })).statusCode).toBe(200);
  });
  it("using one link spends the account's other open links", async () => {
    const a = await account();
    const first = (await requestLink(a.email)).link!;
    const second = (await requestLink(a.email)).link!;
    expect((await json(ctx.app, "/api/reset-password", { token: tokenOf(second), password: "chosen-pass-1" })).statusCode).toBe(200);
    expect((await json(ctx.app, "/api/reset-password", { token: tokenOf(first), password: "chosen-pass-2" })).statusCode).toBe(400);
  });
  it("signs out sessions that existed before the reset", async () => {
    const a = await account();
    expect((await get(ctx.app, a.token, "/api/wallet")).statusCode).toBe(200);
    const { link } = await requestLink(a.email);
    await json(ctx.app, "/api/reset-password", { token: tokenOf(link!), password: "brand-new-pass" });
    const old = await get(ctx.app, a.token, "/api/wallet");
    expect(old.statusCode).toBe(401);
    const fresh = (await login(a.email, "brand-new-pass")).json().token;
    expect((await get(ctx.app, fresh, "/api/wallet")).statusCode).toBe(200);
  });
});

describe("change password", () => {
  const change = (token: string, body: unknown) => json(ctx.app, "/api/change-password", body, token);
  it("changes it, returns a working token, and retires the old token", async () => {
    const a = await account();
    const res = await change(a.token, { currentPassword: "password123", newPassword: "another-pass-1" });
    expect(res.statusCode).toBe(200);
    const fresh = res.json().token as string;
    expect((await get(ctx.app, fresh, "/api/wallet")).statusCode).toBe(200);
    expect((await get(ctx.app, a.token, "/api/wallet")).statusCode).toBe(401);
    expect((await login(a.email, "another-pass-1")).statusCode).toBe(200);
    expect((await login(a.email, "password123")).statusCode).toBe(401);
  });
  it("400 WRONG_PASSWORD when the current password is wrong", async () => {
    const a = await account();
    const res = await change(a.token, { currentPassword: "not-it-at-all", newPassword: "another-pass-1" });
    expect(res.statusCode).toBe(400);
    expect(res.json().code).toBe("WRONG_PASSWORD");
    expect((await login(a.email, "password123")).statusCode).toBe(200);
  });
  it("400 VALIDATION for a short new password, 401 without a token", async () => {
    const a = await account();
    const short = await change(a.token, { currentPassword: "password123", newPassword: "short" });
    expect(short.statusCode).toBe(400);
    expect(short.json().code).toBe("VALIDATION");
    const anon = await json(ctx.app, "/api/change-password", { currentPassword: "password123", newPassword: "another-pass-1" });
    expect(anon.statusCode).toBe(401);
  });
  it("blocks guessing after 10 wrong current passwords", async () => {
    const a = await account();
    for (let i = 0; i < 10; i++) expect((await change(a.token, { currentPassword: "wrong-guess-" + i, newPassword: "another-pass-1" })).statusCode).toBe(400);
    const blocked = await change(a.token, { currentPassword: "password123", newPassword: "another-pass-1" });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().code).toBe("TOO_MANY_ATTEMPTS");
  });
});

describe("login throttle", () => {
  it("blocks an email after 10 failures, even with the right password, but not other emails", async () => {
    const a = await account();
    const other = await account();
    for (let i = 0; i < 10; i++) expect((await login(a.email, "wrong-guess-" + i)).statusCode).toBe(401);
    const blocked = await login(a.email, "password123");
    expect(blocked.statusCode).toBe(429);
    expect(blocked.json().code).toBe("TOO_MANY_ATTEMPTS");
    expect((await login(other.email, "password123")).statusCode).toBe(200);
  });
  it("a successful login resets the count", async () => {
    const a = await account();
    for (let i = 0; i < 9; i++) await login(a.email, "wrong-guess-" + i);
    expect((await login(a.email, "password123")).statusCode).toBe(200);
    for (let i = 0; i < 9; i++) expect((await login(a.email, "wrong-again-" + i)).statusCode).toBe(401);
  });
  it("counts unknown emails too, so it reveals nothing", async () => {
    const ghost = `ghost-${Date.now()}@example.com`;
    for (let i = 0; i < 10; i++) expect((await login(ghost, "whatever-" + i)).statusCode).toBe(401);
    expect((await login(ghost, "whatever")).statusCode).toBe(429);
  });
});
