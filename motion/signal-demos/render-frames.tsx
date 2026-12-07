/**
 * Renders the frames of one signal demo (scene.tsx) to PNGs through Chromium.
 *
 *   npx tsx motion/signal-demos/render-frames.tsx <signal> <day|night> <out dir> [--only <frame>]
 *   npx tsx motion/signal-demos/render-frames.tsx plans <file.json>   (frame counts and posters, for build.sh)
 *
 * Needs Playwright + Chromium (`npx playwright install chromium` once).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright';
import {
  HEIGHT,
  PLANS,
  SIGNAL_IDS,
  WIDTH,
  frameAt,
  frameSvg,
  type SignalId,
  type Theme,
} from './scene';

async function main(): Promise<void> {
  const [what, theme, outDir, flag, only] = process.argv.slice(2);
  if (what === 'plans') {
    const plans = Object.fromEntries(
      SIGNAL_IDS.map((id) => [id, { frames: PLANS[id].frames, poster: PLANS[id].poster }])
    );
    writeFileSync(theme, `${JSON.stringify(plans, null, 2)}\n`);
    return;
  }
  if (!SIGNAL_IDS.includes(what as SignalId) || (theme !== 'day' && theme !== 'night') || !outDir) {
    console.error('usage: render-frames.tsx <signal> <day|night> <out dir> [--only <frame>]');
    process.exit(2);
  }
  const id = what as SignalId;
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
  });
  const frames =
    flag === '--only' ? [Number(only)] : Array.from({ length: PLANS[id].frames }, (_, i) => i);
  for (const f of frames) {
    await page.setContent(
      `<!doctype html><html><body style="margin:0">${frameSvg(frameAt(id, f), theme as Theme)}</body></html>`
    );
    await page.screenshot({
      path: join(outDir, `${String(f).padStart(4, '0')}.png`),
      clip: { x: 0, y: 0, width: WIDTH, height: HEIGHT },
    });
  }
  await browser.close();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
