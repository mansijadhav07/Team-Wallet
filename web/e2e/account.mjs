// Browser checks for account features: show/hide password, forgot and reset password, change password,
// session end on other devices, offline banner, login lockout. Needs the API with RESET_DEBUG_LINK=true.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const URL = process.env.WEB_URL ?? "http://localhost:5173";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const results = [];
const ok = (name) => { results.push(name); console.log("PASS", name); };
const uniq = () => `acct${Date.now()}${Math.floor(Math.random() * 1e4)}@example.com`;
const newCtx = () => browser.newContext({ viewport: { width: 360, height: 740 } });

const ctx = await newCtx();
const page = await ctx.newPage();
const pw = (p) => p.getByLabel("Password", { exact: true });
const noOverflow = async (p, label) => {
  const o = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(o <= 0, `${label}: horizontal overflow ${o}px at 360px`);
};

// --- show / hide password ---
await page.goto(URL);
await pw(page).fill("secret-pass-1");
assert.equal(await pw(page).getAttribute("type"), "password");
await page.getByRole("button", { name: "Show password" }).click();
assert.equal(await pw(page).getAttribute("type"), "text");
assert.equal(await pw(page).inputValue(), "secret-pass-1");
assert.equal(await page.getByRole("button", { name: "Hide password" }).getAttribute("aria-pressed"), "true");
await page.getByRole("button", { name: "Hide password" }).click();
assert.equal(await pw(page).getAttribute("type"), "password");
assert.equal(await page.getByLabel("Password").count(), 1, "the toggle must not also match the Password label");
ok("show/hide password toggles the field, keeps the value, and is exposed as a pressed button");

// --- signup: strength meter + rules ---
await page.getByRole("button", { name: "Create a business" }).click();
await page.getByLabel("Business name").fill("Account Co");
const email = uniq();
await page.getByLabel("Email").fill(email);
await pw(page).fill("short");
await page.getByText("Too short").waitFor();
await pw(page).fill("Abcdefghij1!");
await page.getByText("Strong", { exact: true }).waitFor();
await pw(page).fill("short");
await page.getByRole("button", { name: "Sign up" }).click();
await page.getByText("Password must be at least 8 characters.").waitFor();
await noOverflow(page, "signup form");
await pw(page).fill("original-pass-1");
await page.getByRole("button", { name: "Sign up" }).click();
await page.getByRole("heading", { name: "Balance" }).waitFor();
ok("signup shows strength, enforces 8 characters, then succeeds");

// --- a second device logs in with the original password ---
const ctxB = await newCtx();
const pageB = await ctxB.newPage();
await pageB.goto(URL);
await pageB.getByLabel("Email").fill(email);
await pw(pageB).fill("original-pass-1");
await pageB.getByRole("button", { name: "Log in", exact: true }).click();
await pageB.getByRole("heading", { name: "Balance" }).waitFor();

// --- account tab ---
await page.getByRole("button", { name: "Account", exact: true }).click();
await page.getByText(email).waitFor();
await page.getByText("Account Co").waitFor();
await noOverflow(page, "account page");
ok("account tab shows the business and email");

// --- change password: wrong current, then success ---
await page.getByLabel("Current password").fill("not-the-password");
await page.getByLabel("New password", { exact: true }).fill("changed-pass-2");
await page.getByRole("button", { name: "Change password" }).click();
await page.getByText("Your current password is not correct.").waitFor();
await page.getByLabel("Current password").fill("original-pass-1");
await page.getByLabel("New password", { exact: true }).fill("original-pass-1");
await page.getByRole("button", { name: "Change password" }).click();
await page.getByText("different from the current one").waitFor();
await page.getByLabel("New password", { exact: true }).fill("changed-pass-2");
await page.getByRole("button", { name: "Change password" }).click();
await page.getByText("Other devices have been signed out.").waitFor();
await page.getByRole("button", { name: "Wallet", exact: true }).click();
await page.getByRole("heading", { name: "Balance" }).waitFor(); // still signed in on this device
ok("change password: wrong current refused, same password refused, success keeps this device signed in");

// --- the other device is signed out with an explanation ---
await pageB.getByRole("button", { name: "Account", exact: true }).click();
await pageB.getByText("Your session ended. Please log in again.").waitFor();
await pageB.getByLabel("Email").waitFor();
ok("another device is signed out after the password change, with a clear message");
await ctxB.close();

// --- log out, old password fails, new works ---
await page.getByRole("button", { name: "Log out" }).click();
await page.getByLabel("Email").fill(email);
await pw(page).fill("original-pass-1");
await page.getByRole("button", { name: "Log in", exact: true }).click();
await page.getByText("Email or password is incorrect.").waitFor();
await pw(page).fill("changed-pass-2");
await page.getByRole("button", { name: "Log in", exact: true }).click();
await page.getByRole("heading", { name: "Balance" }).waitFor();
await page.getByRole("button", { name: "Log out" }).click();
ok("after the change the old password fails and the new one works");

// --- forgot password: unknown email gets the same answer and no link ---
await page.getByRole("button", { name: "Forgot password?" }).click();
await page.getByLabel("Email").fill("nobody-" + uniq());
await page.getByRole("button", { name: "Send reset link" }).click();
await page.getByText(/we have sent a link to reset its password/).waitFor();
assert.equal(await page.getByRole("link", { name: "Open the reset link" }).count(), 0);
await noOverflow(page, "forgot sent");
await page.getByRole("button", { name: "Back to log in" }).click();
ok("forgot password answers the same for an unknown email and offers no link");

// --- forgot password: real account, full round trip ---
await page.getByRole("button", { name: "Forgot password?" }).click();
await page.getByLabel("Email").fill(email.toUpperCase());
await page.getByRole("button", { name: "Send reset link" }).click();
await page.getByText(/we have sent a link to reset its password/).waitFor();
assert.ok(await page.getByRole("button", { name: /Send again in \d+s/ }).isDisabled(), "resend must be on cooldown");
const link = await page.getByRole("link", { name: "Open the reset link" }).getAttribute("href");
assert.ok(link && link.includes("?reset="));
await page.goto(link);
await page.getByRole("heading", { name: "Choose a new password" }).waitFor();
assert.equal(new globalThis.URL(page.url()).search, "", "the token must be removed from the address bar");
await page.getByLabel("New password", { exact: true }).fill("short");
await page.getByRole("button", { name: "Set new password" }).click();
await page.getByText("Password must be at least 8 characters.").waitFor();
await noOverflow(page, "reset form");
await page.getByLabel("New password", { exact: true }).fill("reset-pass-3");
await page.getByRole("button", { name: "Set new password" }).click();
await page.getByText("Your password has been changed. Log in with your new password.").waitFor();
await page.getByLabel("Email").fill(email);
await pw(page).fill("changed-pass-2");
await page.getByRole("button", { name: "Log in", exact: true }).click();
await page.getByText("Email or password is incorrect.").waitFor();
await pw(page).fill("reset-pass-3");
await page.getByRole("button", { name: "Log in", exact: true }).click();
await page.getByRole("heading", { name: "Balance" }).waitFor();
await page.getByRole("button", { name: "Log out" }).click();
ok("forgot password round trip: link opens the reset form, token leaves the URL, new password works, old one does not");

// --- the same link cannot be used twice ---
await page.goto(link);
await page.getByLabel("New password", { exact: true }).fill("another-pass-4");
await page.getByRole("button", { name: "Set new password" }).click();
await page.getByText("This reset link is invalid or has expired.").first().waitFor();
await page.getByRole("button", { name: "Request a new link" }).click();
await page.getByRole("heading", { name: "Reset your password" }).waitFor();
ok("a used reset link is refused with a way to request a new one");

// --- offline banner ---
await page.goto(URL);
await ctx.setOffline(true);
await page.getByText(/You are offline/).waitFor();
await ctx.setOffline(false);
await page.getByText(/You are offline/).waitFor({ state: "detached" });
ok("offline banner appears and disappears with the connection");

// --- login lockout ---
const victim = uniq();
await page.goto(URL);
await page.getByLabel("Email").fill(victim);
for (let i = 0; i < 10; i++) {
  await pw(page).fill("wrong-guess-" + i);
  const [res] = await Promise.all([page.waitForResponse((r) => r.url().includes("/api/login")), page.getByRole("button", { name: "Log in", exact: true }).click()]);
  assert.equal(res.status(), 401);
}
await pw(page).fill("wrong-guess-final");
await page.getByRole("button", { name: "Log in", exact: true }).click();
await page.getByText(/Too many failed attempts/).waitFor();
ok("too many wrong passwords locks the account for a while, with a plain message");

await browser.close();
console.log(`\n${results.length} checks passed`);
