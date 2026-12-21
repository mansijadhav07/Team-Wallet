import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const API = process.env.API_URL ?? "http://localhost:3000", WEB = process.env.WEB_URL ?? "http://localhost:5173";
const OUT = process.argv[2] ?? "e2e/shots"; // screenshots land here (git-ignored)
import { mkdirSync } from "node:fs";
mkdirSync(OUT, { recursive: true });
const H = (t, k) => ({ "content-type": "application/json", ...(t ? { authorization: `Bearer ${t}` } : {}), ...(k ? { "idempotency-key": k } : {}) });
const j = async (r) => r.json();

// Responsive and iOS checks: overflow, control sizes, input font size (iOS zoom), noindex when logged in.
// A business with a realistic day of entries, created through the API.
const su = await j(await fetch(`${API}/api/signup`, { method: "POST", headers: H(), body: JSON.stringify({ businessName: "Demo Traders", email: `r${Date.now()}@example.com`, password: "password123" }) }));
const T = su.token;
await fetch(`${API}/api/topups`, { method: "POST", headers: H(T, "a1"), body: JSON.stringify({ amount: 10000000 }) });
const s1 = await j(await fetch(`${API}/api/spends`, { method: "POST", headers: H(T, "a2"), body: JSON.stringify({ amount: 125050, memo: "Office supplies, Pune warehouse, March invoice 4471 with a deliberately long memo to test wrapping" }) }));
await fetch(`${API}/api/spends`, { method: "POST", headers: H(T, "a3"), body: JSON.stringify({ amount: 4900 }) });
await fetch(`${API}/api/spends/${s1.id}/refunds`, { method: "POST", headers: H(T, "a4"), body: JSON.stringify({ amount: 25000 }) });

const profiles = [
  ["iPhone SE (320)", { width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ["Android 360", { width: 360, height: 740, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
  ["iPhone 14 (390)", { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
  ["iPhone Pro Max (430)", { width: 430, height: 932, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
  ["iPhone landscape", { width: 844, height: 390, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
  ["iPad portrait (768)", { width: 768, height: 1024, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ["iPad Pro (1024)", { width: 1024, height: 1366, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
  ["Laptop (1280)", { width: 1280, height: 800, deviceScaleFactor: 2 }],
  ["Desktop (1440)", { width: 1440, height: 900, deviceScaleFactor: 1 }],
  ["Full HD (1920)", { width: 1920, height: 1080, deviceScaleFactor: 1 }],
  ["Ultrawide (2560)", { width: 2560, height: 1080, deviceScaleFactor: 1 }],
];
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
let failures = 0;
const check = (cond, msg) => { if (!cond) { failures++; console.log("   FAIL", msg); } };

for (const [name, vp] of profiles) {
  const touch = !!vp.hasTouch;
  const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: !!vp.isMobile, hasTouch: touch,
    userAgent: touch && vp.width < 1000 ? "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1" : undefined, timezoneId: "Asia/Kolkata" });
  const page = await ctx.newPage();
  const tag = name.replace(/\W+/g, "_");
  const offenders = () => page.evaluate((w) => [...document.querySelectorAll("body *")].map((el) => ({ el: el.tagName + "." + String(el.className).slice(0, 60), right: Math.round(el.getBoundingClientRect().right) })).filter((x) => x.right > w + 0.5).slice(0, 4), vp.width);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  const metrics = () => page.evaluate(() => {
    const px = (el, p) => parseFloat(getComputedStyle(el)[p]);
    const inputs = [...document.querySelectorAll("input")].map((i) => ({ fs: px(i, "fontSize"), h: i.getBoundingClientRect().height }));
    const btns = [...document.querySelectorAll("button:not([data-nav])")].filter((b) => b.offsetParent).map((b) => b.getBoundingClientRect().height);
    return { inputs, btns, bodyFs: px(document.body, "fontSize") };
  });
  console.log(`\n${name}`);

  // Logged-out landing
  await page.goto(WEB); await page.getByRole("heading", { name: /Every rupee/, level: 1 }).waitFor();
  check((await overflow()) <= 0, "auth page overflows horizontally");
  let m = await metrics();
  if (touch) { check(m.inputs.every((i) => i.fs >= 16), `auth inputs under 16px (iOS zoom): ${m.inputs.map((i) => i.fs)}`); check(m.btns.every((h) => h >= 44), `touch buttons under 44px: ${m.btns}`); }
  else { check(m.inputs.every((i) => i.fs <= 15 && i.h <= 40), `desktop inputs oversized: ${JSON.stringify(m.inputs)}`); check(m.btns.every((h) => h <= 40), `desktop buttons oversized: ${m.btns}`); }
  check((await page.evaluate(() => document.documentElement.lang)) === "en-IN", "lang");
  await page.waitForTimeout(900); // let entrance animations finish
  await page.screenshot({ path: `${OUT}/${tag}_auth.png` });

  // The other login screens: forgot password, signup (with the strength bar), reset password
  const sizeCheck = async (label) => {
    check((await overflow()) <= 0, `${label} overflows: ` + JSON.stringify(await offenders()));
    const mm = await metrics();
    if (touch) { check(mm.inputs.every((i) => i.fs >= 16), `${label} inputs under 16px`); check(mm.btns.every((h) => h >= 43.5), `${label} touch buttons under 44px: ${mm.btns}`); }
    else { check(mm.inputs.every((i) => i.fs <= 15 && i.h <= 40), `${label} desktop inputs oversized`); check(mm.btns.every((h) => h <= 40), `${label} desktop buttons oversized: ${mm.btns}`); }
  };
  await page.getByRole("button", { name: "Forgot password?" }).click(); await page.getByRole("heading", { name: "Reset your password" }).waitFor();
  await page.getByLabel("Email").fill("someone@example.com"); await page.getByRole("button", { name: "Send reset link" }).click();
  await page.getByText(/we have sent a link/).waitFor(); await page.waitForTimeout(400); await sizeCheck("forgot password (sent)");
  await page.getByRole("button", { name: "Back to log in" }).click();
  await page.getByRole("button", { name: "Create a business" }).click(); await page.getByLabel("Business name").waitFor();
  await page.getByLabel("Password", { exact: true }).fill("Abcdefghij1!"); await page.getByRole("button", { name: "Show password" }).click();
  await page.waitForTimeout(300); await sizeCheck("signup");
  await page.getByRole("button", { name: "Log in", exact: true }).first().click().catch(() => {});
  await page.goto(WEB + "/?reset=" + "A".repeat(43)); await page.getByRole("heading", { name: "Choose a new password" }).waitFor();
  await page.waitForTimeout(300); await sizeCheck("reset password");

  // Log in via the UI so the real flow is exercised
  await page.evaluate((t) => sessionStorage.setItem("tw_token", t), T); await page.goto(WEB);
  await page.getByRole("heading", { name: "Balance" }).waitFor();
  check((await overflow()) <= 0, "wallet overflows horizontally: " + JSON.stringify(await offenders()));
  check((await page.evaluate(() => document.querySelector('meta[name="robots"]').content)).startsWith("noindex"), "logged-in pages must be noindex");
  m = await metrics();
  if (touch) { check(m.inputs.every((i) => i.fs >= 16), "wallet inputs under 16px"); check(m.btns.every((h) => h >= 44), `wallet touch buttons under 44px: ${m.btns}`); }
  else { check(m.btns.every((h) => h <= 40), `desktop wallet buttons oversized: ${m.btns}`); }
  await page.screenshot({ path: `${OUT}/${tag}_wallet.png`, fullPage: true });

  await page.getByRole("button", { name: "Account", exact: true }).click(); await page.getByText("Change password", { exact: true }).first().waitFor();
  await page.getByText("Your account").waitFor(); await page.waitForTimeout(500);
  await sizeCheck("account page");
  await page.screenshot({ path: `${OUT}/${tag}_account.png`, fullPage: true });

  await page.getByRole("button", { name: "Ledger", exact: true }).click(); await page.getByText("Verified", { exact: true }).waitFor();
  await page.locator("ul.entries > li").first().waitFor();
  check((await overflow()) <= 0, `ledger overflows by ${await overflow()}px: ` + JSON.stringify(await offenders()));
  // open a refund form to check the inline row too
  await page.getByRole("button", { name: /Refund payment/ }).first().click();
  await page.getByRole("dialog").waitFor();
  check((await overflow()) <= 0, "ledger with refund dialog open overflows");
  const dlg = await page.getByRole("dialog").boundingBox();
  check(dlg && dlg.x >= 0 && dlg.x + dlg.width <= vp.width + 0.5, `dialog does not fit the viewport: ${JSON.stringify(dlg)}`);
  await page.screenshot({ path: `${OUT}/${tag}_ledger.png`, fullPage: true });

  // Verify panel (chain, tamper demo) and receipt dialog
  await page.keyboard.press("Escape"); await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.getByText("Show the chain").click(); await page.getByText("Try breaking it").click();
  await page.getByRole("button", { name: "Check in this browser" }).click(); await page.getByText(/The chain is intact/).waitFor();
  await page.getByRole("button", { name: "Tamper with the copy" }).click(); await page.getByText(/^Broken at entry/).first().waitFor();
  await page.waitForTimeout(500);
  check((await overflow()) <= 0, "verify panel expanded overflows: " + JSON.stringify(await offenders()));
  const lm = await page.evaluate(() => ({
    btns: [...document.querySelectorAll("button:not([data-nav])")].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().height)),
    sums: [...document.querySelectorAll("summary")].map((x) => Math.round(x.getBoundingClientRect().height)),
    selects: [...document.querySelectorAll("select")].map((x) => ({ fs: parseFloat(getComputedStyle(x).fontSize), h: Math.round(x.getBoundingClientRect().height) })),
  }));
  if (touch) {
    check(lm.btns.every((h) => h >= 44), `ledger touch buttons under 44px: ${[...new Set(lm.btns)]}`);
    check(lm.sums.every((h) => h >= 44), `summary toggles under 44px: ${lm.sums}`);
    check(lm.selects.every((x) => x.fs >= 16 && x.h >= 44), `selects too small on touch: ${JSON.stringify(lm.selects)}`);
  } else {
    check(lm.btns.every((h) => h <= 40), `desktop ledger buttons oversized: ${[...new Set(lm.btns)]}`);
  }
  await page.screenshot({ path: `${OUT}/${tag}_verify.png`, fullPage: true });
  await page.getByRole("button", { name: /Receipt for entry number 1/ }).click();
  await page.getByText(/Digest check: matches/).waitFor();
  const rb = await page.getByRole("dialog").boundingBox();
  check(rb && rb.x >= 0 && rb.x + rb.width <= vp.width + 0.5 && rb.y >= 0 && rb.y + rb.height <= vp.height + 0.5, `receipt dialog does not fit the viewport: ${JSON.stringify(rb)} in ${vp.width}x${vp.height}`);
  check((await overflow()) <= 0, "receipt dialog overflows horizontally");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/${tag}_receipt.png` });
  await ctx.close();
}
await browser.close();
console.log(failures ? `\n${failures} FAILURES` : "\nALL RESPONSIVE CHECKS PASSED");
process.exit(failures ? 1 : 0);
