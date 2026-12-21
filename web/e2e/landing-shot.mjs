import { chromium } from "playwright-core";
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
await p.goto(process.env.WEB_URL ?? "http://localhost:5173");
for (let y = 0; y < 3200; y += 400) { await p.evaluate((y) => window.scrollTo(0, y), y); await p.waitForTimeout(350); }
await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300);
await p.screenshot({ path: process.argv[2], fullPage: true });
await b.close();
