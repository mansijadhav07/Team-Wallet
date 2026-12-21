import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const URL = process.env.WEB_URL ?? "http://localhost:5173";
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true });
const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, timezoneId: "America/New_York" });
const page = await ctx.newPage();
const results = [];
const ok = (name) => { results.push(name); console.log("PASS", name); };
const email = (p) => `${p}${Date.now()}@example.com`;

const posts = [];
page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/") && !/signup|login/.test(r.url())) posts.push({ url: r.url(), key: r.headers()["idempotency-key"] }); });

async function signup(name) {
  await page.goto(URL);
  await page.getByRole("button", { name: "Create a business" }).click();
  await page.getByLabel("Business name").fill(name);
  await page.getByLabel("Email").fill(email(name.replace(/\W/g, "")));
  await page.getByLabel("Password").fill("password123");
  await page.getByRole("button", { name: "Sign up" }).click();
  await page.getByRole("heading", { name: "Balance" }).waitFor();
}
const noOverflow = async (label) => {
  const o = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  assert.ok(o <= 0, `${label}: horizontal overflow ${o}px at 360px`);
};

// --- signup + 360px ---
await signup("Alpha Co");
await noOverflow("wallet");
ok("signup works and wallet fits 360px");

// --- top up with keyboard only, Indian formatting ---
await page.getByLabel("Amount (₹)").first().focus();
await page.keyboard.type("100000");
await page.keyboard.press("Enter");
await page.getByText("₹1,00,000.00").first().waitFor();
ok("keyboard-only top-up; balance shown as ₹1,00,000.00");

// --- double-click Pay => one entry ---
const spendForm = page.getByRole("form", { name: "Spend" });
await spendForm.getByLabel("Amount (₹)").fill("250.50");
await spendForm.getByLabel("Memo (optional)").fill("alpha-secret");
const before = posts.filter((p) => p.url.endsWith("/api/spends")).length;
await spendForm.getByRole("button", { name: "Pay" }).dblclick();
await page.getByText("Done: ₹250.50 recorded.").waitFor();
await page.waitForTimeout(500);
const sp = posts.filter((p) => p.url.endsWith("/api/spends")).slice(before);
assert.equal(sp.length, 1, `double click sent ${sp.length} spend requests`);
await page.getByText("₹99,749.50").first().waitFor();
ok("double-click Pay sends exactly one request; balance ₹99,749.50");

// --- network failure then retry: same key, one entry ---
let failed = 0;
await page.route("**/api/spends", async (route) => {
  if (failed < 1) { failed++; // the server gets the request but the reply is lost
    const resp = await route.fetch(); void resp; return route.abort("connectionreset"); }
  return route.continue();
});
await spendForm.getByLabel("Amount (₹)").fill("10");
const b2 = posts.filter((p) => p.url.endsWith("/api/spends")).length;
await spendForm.getByRole("button", { name: "Pay" }).click();
await page.getByText("Done: ₹10.00 recorded.").waitFor({ timeout: 15000 });
const retried = posts.filter((p) => p.url.endsWith("/api/spends")).slice(b2);
assert.ok(retried.length >= 2, "expected a retry");
assert.equal(new Set(retried.map((p) => p.key)).size, 1, "retry must reuse the Idempotency-Key");
await page.unroute("**/api/spends");
await page.getByText("₹99,739.50").first().waitFor(); // charged once, not twice
ok("lost reply + automatic retry reuses the key; charged once (₹99,739.50)");

// --- insufficient funds message ---
await spendForm.getByLabel("Amount (₹)").fill("100000");
await spendForm.getByRole("button", { name: "Pay" }).click();
await spendForm.getByText("Not enough balance for this payment").waitFor();
ok("INSUFFICIENT_FUNDS shown as plain words next to the spend form");

// --- ledger ---
await page.getByRole("button", { name: "Ledger", exact: true }).click();
await page.getByText("Verified").waitFor();
const today = await page.getByLabel("Day (IST)").inputValue();
const istNow = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
assert.equal(today, istNow, "day picker defaults to today in IST");
const items = await page.locator("ul.entries > li").allInnerTexts();
assert.equal(items.length, 3);
assert.match(items[0], /#3/); assert.match(items[2], /#1/);
assert.match(items[0], /IST/);
await noOverflow("ledger");
ok("ledger: Verified, IST default day, newest first, IST times, fits 360px");

// --- refunds (a dialog) ---
const spendRow = page.locator("ul.entries > li", { hasText: "alpha-secret" });
await spendRow.getByRole("button", { name: /Refund payment/ }).click();
const dialog = page.getByRole("dialog");
await dialog.getByLabel("Refund amount (₹)").fill("999");
await dialog.getByRole("button", { name: "Refund", exact: true }).click();
await dialog.getByText(/larger than what is left to refund/).waitFor();
ok("refund refusal shown in the refund dialog");
await dialog.getByLabel("Refund amount (₹)").fill("50.50");
await dialog.getByRole("button", { name: "Refund", exact: true }).click();
await page.getByText("Refunded ₹50.50.").waitFor();
await dialog.waitFor({ state: "hidden" });
await page.locator("ul.entries > li", { hasText: "Refund of" }).waitFor();
ok("partial refund works, shows a confirmation toast and appears in the ledger");

// --- clean switching: nothing of Alpha may ever appear for Beta, not even for a moment ---
await page.getByRole("button", { name: "Log out" }).click();
await page.getByLabel("Email").waitFor();
assert.ok(!(await page.locator("body").innerText()).includes("alpha-secret"));
await page.evaluate(() => {
  window.__seen = [];
  const snap = () => window.__seen.push(document.body.innerText);
  new MutationObserver(snap).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
  snap();
});
await page.getByRole("button", { name: "Create a business" }).click();
await page.getByLabel("Business name").fill("Beta Co");
await page.getByLabel("Email").fill(email("beta"));
await page.getByLabel("Password").fill("password123");
await page.getByRole("button", { name: "Sign up" }).click();
await page.getByRole("heading", { name: "Balance" }).waitFor();
await page.getByText("₹0.00").first().waitFor();
await page.getByRole("button", { name: "Ledger", exact: true }).click();
await page.getByText("No entries on this day.").waitFor();
const seen = await page.evaluate(() => window.__seen);
const leak = seen.find((t) => /alpha-secret|99,739|99,790|1,00,000|Alpha/.test(t));
assert.equal(leak, undefined, "Alpha's data appeared for Beta: " + leak);
ok(`clean switching: ${seen.length} DOM snapshots after logout, none contained the previous business's data`);

// --- labels ---
const unlabeled = await page.evaluate(() => [...document.querySelectorAll("input")].filter((i) => !i.labels?.length && !i.getAttribute("aria-label")).length);
assert.equal(unlabeled, 0);
ok("every input has a label");

await browser.close();
console.log(`\n${results.length} checks passed`);
