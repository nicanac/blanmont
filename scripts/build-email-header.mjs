#!/usr/bin/env node
// Prints the map band of the site's e-mails (app/lib/mail/email-sheet.ts) from the live territory sheet,
// with the cartouche set in Archivo: mail programs load no web font, so the lettering is in the picture.
// Run with the site up: `node scripts/build-email-header.mjs [http://localhost:3000]` (needs Playwright).
//
// Output: public/email/entete.jpg, 1200×336 for a 600×168 band.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://localhost:3000';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/email/entete.jpg');
const WIDTH = 600;
const HEIGHT = 168;

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1280, height: 900 },
  deviceScaleFactor: 2,
  colorScheme: 'light',
  reducedMotion: 'reduce',
});
await page.goto(`${BASE}/auth/action`, { waitUntil: 'load' });
await page.waitForTimeout(2500);

await page.evaluate(
  ({ width, height }) => {
    const sheet = document.querySelector('[data-full-map] .carte-relief').parentElement.parentElement;
    const band = document.createElement('div');
    band.id = 'email-band';
    band.style.cssText = `position:fixed;inset:0 auto auto 0;z-index:9999;width:${width}px;height:${height}px;overflow:hidden;background:#fbfbf8`;
    sheet.className = 'absolute aspect-square';
    // 32 km over 1500 px; the departure point sits at the right of the cartouche.
    sheet.style.cssText = 'width:1500px;left:-282px;top:-672px';
    for (const label of sheet.querySelectorAll('span.map-label')) label.style.fontSize = '9.5px';
    band.append(sheet);
    const card = document.createElement('div');
    card.className = 'neatline';
    card.style.cssText = 'position:absolute;left:24px;top:26px;background:#fbfbf8;padding:20px 26px 19px;color:#16181b';
    card.innerHTML =
      '<div class="font-narrow" style="font-size:11.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#b82b2b;line-height:1">Cyclo Club Saint-Martin</div>' +
      '<div class="font-wide" style="margin-top:9px;font-size:38px;font-weight:800;line-height:.92;text-transform:uppercase">Blanmont</div>' +
      '<div class="tabular-nums" style="margin-top:10px;font-size:10.5px;line-height:1;color:#5c6069">50°37′23″ N · 4°38′32″ E</div>';
    band.append(card);
    document.body.append(band);
  },
  { width: WIDTH, height: HEIGHT }
);
await page.waitForTimeout(1200);
await page.screenshot({ path: OUT, type: 'jpeg', quality: 82, clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT } });
await browser.close();
console.log(`Wrote ${OUT}`);
