import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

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

// --- rupee smart input: amount in words, quick amounts, balance preview ---
{
  const form = page.getByRole("form", { name: "Spend" });
  await form.getByLabel("Amount (₹)").fill("125000.5");
  await form.getByText("Up to ₹1,00,000.00 at a time").waitFor();
  await form.getByLabel("Amount (₹)").fill("12550");
  await form.getByText("Twelve thousand five hundred fifty rupees only").waitFor();
  await form.getByRole("button", { name: "₹500", exact: true }).click();
  assert.equal(await form.getByLabel("Amount (₹)").inputValue(), "500");
  await form.getByText("Balance after: ₹99,500.00").waitFor();
  await form.getByLabel("Amount (₹)").fill("");
  ok("amount in words (lakh system), quick amount chip, balance-after preview");
}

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
await spendForm.getByText(/more than your current balance of ₹99,739.50/).waitFor();
await spendForm.getByRole("button", { name: "Pay" }).click();
await spendForm.getByText("Not enough balance for this payment").waitFor();
ok("INSUFFICIENT_FUNDS shown as plain words next to the spend form");

// --- ledger ---
await page.getByRole("button", { name: "Ledger", exact: true }).click();
await page.getByText("Verified", { exact: true }).waitFor();
const today = await page.getByLabel("Day (IST)").inputValue();
const istNow = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
assert.equal(today, istNow, "day picker defaults to today in IST");
const items = await page.locator("ul.entries > li").allInnerTexts();
assert.equal(items.length, 3);
assert.match(items[0], /#3/); assert.match(items[2], /#1/);
assert.match(items[0], /IST/);
await noOverflow("ledger");
ok("ledger: Verified, IST default day, newest first, IST times, fits 360px");

// --- Verify it yourself, tamper demo, receipts, CSV, print ---
await page.getByRole("button", { name: "Check in this browser" }).click();
await page.getByText(/in your browser\. The chain is intact and it matches the server's answer/).waitFor();
await page.getByText("Show the chain").click();
const chainItems = page.getByRole("list", { name: /Digest chain/ }).first().getByRole("listitem");
assert.equal(await chainItems.count(), 3);
ok("browser recomputes the SHA-256 chain and agrees with the server");

await page.getByText("Try breaking it").click();
await page.getByRole("button", { name: "Tamper with the copy" }).click();
await page.getByText(/^Broken at entry ent_/).first().waitFor();
await page.getByText(/follows a broken entry/).first().waitFor();
await page.getByText("Verified", { exact: true }).waitFor(); // the real ledger is untouched
await page.getByLabel("What to do").selectOption("remove");
await page.getByLabel("Which entry").selectOption({ index: 2 }); // the very last entry
await page.getByRole("button", { name: "Tamper with the copy" }).click();
await page.getByText(/cannot be caught from the chain alone/).waitFor();
await page.getByLabel("What to do").selectOption("swap");
await page.getByLabel("Which entry").selectOption({ index: 0 });
await page.getByRole("button", { name: "Tamper with the copy" }).click();
await page.getByText(/^Broken at entry ent_/).first().waitFor();
ok("tamper demo: changed amount and swapped order break the chain, removing the last entry is honestly reported as undetectable, real ledger stays Verified");

await page.getByRole("button", { name: "Receipt for entry number 1" }).click();
await page.getByText(/Digest check: matches/).waitFor();
await page.getByRole("dialog").getByRole("button", { name: "Copy receipt" }).waitFor();
await page.keyboard.press("Escape");
await page.getByRole("dialog").waitFor({ state: "hidden" });
ok("receipt dialog recomputes the digest in the browser");

const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
assert.match(dl.suggestedFilename(), /^team-wallet-ledger-\d{4}-\d{2}-\d{2}\.csv$/);
const csv = readFileSync(await dl.path(), "utf8").replace(/^\uFEFF/, "");
const lines = csv.trimEnd().split("\r\n");
assert.equal(lines.length, 4, "header plus 3 entries");
assert.match(lines[0], /^seq,id,type,amount_rupees,amount_paise,memo/);
assert.match(lines[2], /,SPEND,250\.50,25050,alpha-secret,/);
ok("CSV download: header plus one row per entry, rupees from integer paise");

await page.emulateMedia({ media: "print" });
assert.equal(await page.locator("header").isVisible(), false, "app header must be hidden when printing");
assert.equal(await page.getByRole("button", { name: "Download CSV" }).isVisible(), false);
await page.getByText("Team Wallet statement").waitFor();
await page.locator("ul.entries > li").first().waitFor();
await page.emulateMedia({ media: "screen" });
ok("print statement hides app chrome and shows a statement heading");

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
// The fixed form hint also contains "1,00,000", so it is removed first; every other trace of Alpha's data still counts.
const leak = seen.find((t) => /alpha-secret|99,739|99,790|1,00,000|Alpha/.test(t.replaceAll("Up to ₹1,00,000.00 at a time", "")));
assert.equal(leak, undefined, "Alpha's data appeared for Beta: " + leak);
ok(`clean switching: ${seen.length} DOM snapshots after logout, none contained the previous business's data`);

// --- labels ---
const unlabeled = await page.evaluate(() => [...document.querySelectorAll("input")].filter((i) => !i.labels?.length && !i.getAttribute("aria-label")).length);
assert.equal(unlabeled, 0);
ok("every input has a label");

await browser.close();
console.log(`\n${results.length} checks passed`);
