/**
 * Renders « Le film de l'année » to MP4: the same film (`app/annee/[year]/film/mount-film.ts`) the
 * year page plays, painted frame by frame in a headless Chromium and encoded by ffmpeg.
 *
 *   npx tsx scripts/year-film-video.ts --year 2026                       # data from the live site
 *   npx tsx scripts/year-film-video.ts --year 2026 --from http://localhost:3000
 *   npx tsx scripts/year-film-video.ts --year 2026 --fixture             # synthetic season, no member data
 *
 * Options: `--size 1080x1920` (default 1920x1080), `--fps 30`, `--workers 4`, `--stills 5,20.5,60`
 * (PNG frames at those seconds instead of a video), `--data season.json`, `--build` (build the page only).
 * Needs Playwright's Chromium and ffmpeg. Output: `video/annee-<year>/` (git-ignored).
 */
import { spawn } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import postcss from 'postcss';
import tailwind from '@tailwindcss/postcss';
import { buildFilmTimeline, toFilmData, type YearFilmData } from '../app/lib/year-film';

const ROOT = path.resolve(__dirname, '..');
const LIVE = 'https://blanmont.nicode.eu';

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const next = process.argv[i + 1];
  return next && !next.startsWith('--') ? next : '';
}

async function filmData(year: number): Promise<YearFilmData> {
  const file = arg('data');
  if (file) return JSON.parse(await readFile(file, 'utf8')) as YearFilmData;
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

/** The film bundle: mounts the film on the whole window and exposes `seek`. */
async function bundle(): Promise<string> {
  const out = await build({
    stdin: {
      contents: `
        import { mountFilm } from './app/annee/[year]/film/mount-film';
        window.filmReady = document.fonts.load("800 expanded 100px Archivo", '0123456789').then(async () => {
          const film = mountFilm(document.getElementById('stage'), window.FILM_DATA, { assets: 'assets/carte', phone: false });
          film.resize(innerWidth, innerHeight, devicePixelRatio);
          await film.ready;
          window.seekFilm = (t) => new Promise((done) => { film.seek(t); requestAnimationFrame(() => done()); });
          return film.duration;
        });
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
    "@source './app/annee/*/film/*.ts';",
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

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

/** The built folder over HTTP: the map files are fetched, which a file:// page may not do. */
async function serve(dir: string): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const name = decodeURIComponent((req.url ?? '/').split('?')[0]);
    const file = path.join(dir, name === '/' ? 'index.html' : name);
    if (!file.startsWith(dir)) return void res.writeHead(403).end();
    readFile(file).then(
      (body) => res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(body),
      () => res.writeHead(404).end()
    );
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/` };
}

type FilmWindow = { filmReady: Promise<number>; seekFilm: (t: number) => Promise<void> };

async function render(dir: string, year: number): Promise<void> {
  const [width, height] = (arg('size') || '1920x1080').split('x').map(Number);
  const fps = Number(arg('fps') || 30);
  const stills = arg('stills')?.split(',').map(Number);
  const workers = Math.max(1, Number(arg('workers') || 4));
  const { server, url } = await serve(dir);
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const frames = path.join(dir, 'frames');
  await rm(frames, { recursive: true, force: true });
  await mkdir(frames, { recursive: true });
  try {
    const open = async (): Promise<{ page: import('@playwright/test').Page; duration: number }> => {
      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
      page.on('pageerror', (e) => console.error('page:', e.message));
      page.on('console', (m) => m.type() === 'error' && console.error('page:', m.text()));
      await page.goto(url);
      const duration = await page.evaluate(() => (window as unknown as FilmWindow).filmReady);
      return { page, duration };
    };
    const first = await open();
    const times = stills ?? Array.from({ length: Math.ceil(first.duration * fps) }, (_, i) => i / fps);
    const pages = [first.page, ...(await Promise.all(Array.from({ length: Math.min(workers, times.length) - 1 }, () => open()))).map((p) => p.page)];
    let next = 0;
    await Promise.all(
      pages.map(async (page) => {
        for (let i = next++; i < times.length; i = next++) {
          await page.evaluate((t) => (window as unknown as FilmWindow).seekFilm(t), times[i]);
          const name = stills ? `still-${times[i]}.png` : `${String(i).padStart(5, '0')}.jpg`;
          await page.screenshot({ path: path.join(frames, name), ...(stills ? {} : { type: 'jpeg' as const, quality: 94 }) });
        }
      })
    );
    if (stills) return void console.log(`Stills: ${path.relative(ROOT, frames)}`);
  } finally {
    await browser.close();
    server.close();
  }
  const out = path.join(dir, `annee-${year}-${width}x${height}.mp4`);
  await new Promise<void>((done, fail) => {
    const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps), '-i', path.join(frames, '%05d.jpg'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'inherit' });
    ffmpeg.on('error', fail);
    ffmpeg.on('exit', (code) => (code === 0 ? done() : fail(new Error(`ffmpeg: ${code}`))));
  });
  await rm(frames, { recursive: true, force: true });
  console.log(`Video: ${path.relative(ROOT, out)}`);
}

async function main(): Promise<void> {
  const year = Number(arg('year') || new Date().getFullYear());
  const data = await filmData(year);
  const { duration } = buildFilmTimeline(data);
  const dir = path.join(ROOT, 'video', arg('out') || `annee-${year}`);
  await mkdir(path.join(dir, 'assets', 'fonts'), { recursive: true });
  await cp(path.join(ROOT, 'public', 'carte'), path.join(dir, 'assets', 'carte'), { recursive: true });

  const [js, css] = await Promise.all([bundle(), stylesheet(), archivo(path.join(dir, 'assets', 'fonts'))]);
  await writeFile(path.join(dir, 'assets', 'film.js'), js);
  await writeFile(path.join(dir, 'assets', 'app.css'), css);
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
      html, body { margin: 0; height: 100%; background: #0d1013; font-family: 'Archivo'; }
      #stage { position: fixed; inset: 0; }
    </style>
  </head>
  <body>
    <div id="stage"></div>
    <script>window.FILM_DATA = ${json};</script>
    <script src="assets/film.js"></script>
  </body>
</html>
`
  );
  console.log(`Film: ${path.relative(ROOT, dir)} (${duration.toFixed(1)} s, ${data.rides.length} sorties)`);
  if (arg('build') === undefined) await render(dir, year);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
