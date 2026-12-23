/**
 * Builds the HyperFrames project that renders « Le film de l'année » to MP4: the same film
 * (`app/annee/[year]/film/mount-film.ts`) the year page scrubs with the scroll, seeked by
 * HyperFrames frame by frame through `hf-seek`.
 *
 *   npx tsx scripts/year-film-video.ts --year 2026                      # data from the live site
 *   npx tsx scripts/year-film-video.ts --year 2026 --from http://localhost:3000
 *   npx tsx scripts/year-film-video.ts --year 2026 --fixture            # synthetic season, no member data
 *
 * Then, in the printed folder: `npx hyperframes check --json`, `npx hyperframes preview`,
 * `npx hyperframes render`. The folder is generated (git-ignored): rebuild it, don't edit it.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { buildFilmTimeline, toFilmData, type YearFilmData } from '../app/lib/year-film';

const ROOT = path.resolve(__dirname, '..');
const LIVE = 'https://blanmont.vercel.app';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : '';
}

async function filmData(year: number): Promise<YearFilmData> {
  if (arg('fixture') !== undefined) {
    const { seasonFixture } = await import('../tests/lib/year-review-fixture');
    const { buildYearReview } = await import('../app/lib/year-review');
    return toFilmData(buildYearReview(seasonFixture(year)));
  }
  const base = arg('from') || LIVE;
  const res = await fetch(`${base}/annee/${year}/film.json`);
  if (!res.ok) throw new Error(`${base}/annee/${year}/film.json answered ${res.status}`);
  return (await res.json()) as YearFilmData;
}

/**
 * The film bundle: mounts the stage at 1920 × 1080 and paints the frame HyperFrames asks for,
 * through a paused GSAP timeline (one linear tween whose progress is the film's time) and `hf-seek`.
 */
async function bundle(duration: number): Promise<string> {
  const out = await build({
    stdin: {
      contents: `
        import { gsap } from 'gsap';
        import { mountFilm } from './app/annee/[year]/film/mount-film';
        const film = mountFilm(document.getElementById('stage'), window.FILM_DATA, 1920);
        const clock = { t: 0 };
        const tl = gsap.timeline({ paused: true });
        tl.to(clock, { t: ${duration}, duration: ${duration}, ease: 'none', onUpdate: () => film.seek(clock.t) }, 0);
        window.__yearFilm = tl;
        window.addEventListener('hf-seek', (e) => film.seek(e.detail.time));
        film.seek(0);
      `,
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    format: 'iife',
    target: 'es2020',
    minify: true,
    write: false,
    tsconfig: path.join(ROOT, 'tsconfig.json'),
  });
  return out.outputFiles[0].text;
}

/** Top-level blocks of a stylesheet whose prelude starts with one of `keep` (brace-matched). */
function keepBlocks(source: string, keep: string[]): string {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: string[] = [];
  let i = 0;
  while (i < css.length) {
    const open = css.indexOf('{', i);
    const semi = css.indexOf(';', i);
    if (open < 0) break;
    if (semi >= 0 && semi < open) {
      // A statement at the top level (@import, @custom-variant …;).
      const stmt = css.slice(i, semi + 1).trim();
      if (keep.some((k) => stmt.startsWith(k))) out.push(stmt);
      i = semi + 1;
      continue;
    }
    let depth = 0;
    let j = open;
    for (; j < css.length; j++) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}' && --depth === 0) break;
    }
    const block = css.slice(i, j + 1).trim();
    if (keep.some((k) => block.startsWith(k))) out.push(block);
    i = j + 1;
  }
  return out.join('\n');
}

/**
 * The design system's tokens and utilities (from `app/globals.css`), compiled by Tailwind for the
 * classes the film uses only: no preflight, no page styles, nothing on the browser clock.
 */
async function stylesheet(): Promise<string> {
  const globals = await readFile(path.join(ROOT, 'app/globals.css'), 'utf8');
  const input = [
    '@layer theme, utilities;',
    "@import 'tailwindcss/theme.css' layer(theme);",
    "@import 'tailwindcss/utilities.css' layer(utilities) source(none);",
    "@source './app/annee/*/film/mount-film.ts';",
    "@source './app/lib/year-film-sheet.ts';",
    keepBlocks(globals, ['@custom-variant', '@theme', '@utility']),
  ].join('\n');
  const from = path.join(ROOT, 'film-video.css');
  const result = await postcss([tailwind({ base: ROOT })]).process(input, { from });
  return result.css;
}

/** Archivo, variable in weight and width (the design system's width-driven hierarchy). */
async function archivo(dir: string): Promise<void> {
  const css = await (
    await fetch('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=block', {
      headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131 Safari/537.36' },
    })
  ).text();
  const latin = css.split('/* latin */')[1] ?? css;
  const url = /url\((https:[^)]+\.woff2)\)/.exec(latin)?.[1];
  if (!url) throw new Error('Archivo: no woff2 in the Google Fonts answer');
  await writeFile(path.join(dir, 'archivo.woff2'), Buffer.from(await (await fetch(url)).arrayBuffer()));
}

async function main(): Promise<void> {
  const year = Number(arg('year') || new Date().getFullYear());
  const data = await filmData(year);
  const { duration } = buildFilmTimeline(data);
  const dir = path.join(ROOT, 'video', `annee-${year}`);
  await mkdir(path.join(dir, 'assets', 'fonts'), { recursive: true });

  const [js, css] = await Promise.all([bundle(duration), stylesheet(), archivo(path.join(dir, 'assets', 'fonts'))]);
  await writeFile(path.join(dir, 'assets', 'film.js'), js);
  await writeFile(path.join(dir, 'assets', 'app.css'), css);
  // Inline, not fetched: a render reads nothing from the network.
  const json = JSON.stringify(data).replace(/</g, '\\u003c');

  await writeFile(
    path.join(dir, 'index.html'),
    `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <title>L’année ${year} · CC Saint-Martin Blanmont</title>
    <link rel="stylesheet" href="assets/app.css" />
    <style>
      @font-face {
        font-family: 'Archivo';
        src: url('assets/fonts/archivo.woff2') format('woff2');
        font-weight: 100 900;
        font-stretch: 62% 125%;
        font-display: block;
      }
      :root { --font-archivo: 'Archivo'; --font-sans: 'Archivo'; }
      *, ::before, ::after { box-sizing: border-box; border: 0 solid; }
      html, body { margin: 0; background: #fbfbf8; font-family: 'Archivo'; }
      #root { position: relative; width: 1920px; height: 1080px; overflow: hidden; }
      #stage { position: absolute; inset: 0; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${duration}" data-width="1920" data-height="1080">
      <div id="stage"></div>
    </div>
    <script>window.FILM_DATA = ${json};</script>
    <script src="assets/film.js"></script>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = window.__yearFilm;
    </script>
  </body>
</html>
`
  );
  console.log(`HyperFrames project: ${path.relative(ROOT, dir)} (${duration} s, ${data.rides.length} sorties)`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
