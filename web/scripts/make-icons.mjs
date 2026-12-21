// Renders the PNG icons and the social preview image from public/favicon.svg.
// Run with: node scripts/make-icons.mjs   (uses the system Chrome, or CHROME_PATH)
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";

const svg = readFileSync("public/favicon.svg", "utf8");
const square = svg.replace(' rx="15"', ""); // full-bleed for iOS and maskable icons, the OS rounds them
const uri = (s) => "data:image/svg+xml;base64," + Buffer.from(s).toString("base64");

const b = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" });
async function png(file, w, h, html) {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(`<style>*{margin:0}body{width:${w}px;height:${h}px;overflow:hidden}</style>${html}`);
  await p.screenshot({ path: file });
  await p.close();
}
const img = (s, size) => `<img src="${uri(s)}" width="${size}" height="${size}" style="display:block">`;
await png("public/apple-touch-icon.png", 180, 180, img(square, 180));
await png("public/icon-192.png", 192, 192, img(svg, 192));
await png("public/icon-512.png", 512, 512, img(square, 512));
await png("public/og-image.png", 1200, 630, `
<div style="width:1200px;height:630px;box-sizing:border-box;padding:80px;font-family:'Helvetica Neue',Arial,sans-serif;color:#16294a;
 background:radial-gradient(900px 500px at 90% -10%,#cfe0f5,transparent),linear-gradient(160deg,#f7faff,#e6eef9);display:flex;flex-direction:column;justify-content:center;gap:28px;border-left:14px solid #1b3a69">
 <div style="display:flex;align-items:center;gap:22px">${img(svg, 96)}<span style="font-size:44px;font-weight:800;letter-spacing:-1px">Team Wallet</span></div>
 <div style="font-size:78px;font-weight:800;letter-spacing:-3px;line-height:1">Every rupee,<br>on the record.</div>
 <div style="font-size:30px;color:#4a5b78">A prepaid wallet for Indian businesses, with a tamper-evident ledger.</div></div>`);
await b.close();
