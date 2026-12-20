import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Guards the Carte IGN system in app/: refuses classes that bypass the tokens of
 * app/globals.css (stock Tailwind palette, raw hex, unknown tokens, a monospace face,
 * literal micro sizes, glass blur). Each rule names the audit issue that removed them.
 */

const appDir = path.resolve(__dirname, '..', 'app');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(tsx?|css)$/.test(entry.name) ? [full] : [];
  });
}

const files = sourceFiles(appDir).map((file) => ({
  file: path.relative(appDir, file).replace(/\\/g, '/'),
  lines: fs.readFileSync(file, 'utf8').split('\n'),
}));

/** Every "file:line: match" where the pattern hits, skipping lines the filter accepts. */
function offenders(pattern: RegExp, skipLine: (line: string) => boolean = () => false): string[] {
  const hits: string[] = [];
  for (const { file, lines } of files) {
    lines.forEach((line, i) => {
      if (skipLine(line)) return;
      for (const m of line.matchAll(pattern)) hits.push(`${file}:${i + 1}: ${m[0]}`);
    });
  }
  return hits;
}

const STOCK =
  'gray|slate|zinc|neutral|stone|emerald|amber|sky|indigo|rose|blue|green|red|yellow|orange|teal|cyan|purple|violet|pink|lime|fuchsia';
const PROPS = 'bg|text|border|ring|from|to|via|fill|stroke|divide|outline|decoration|placeholder|accent|shadow';

describe('design-system guard (app/)', () => {
  it('uses no stock Tailwind palette class (#335)', () => {
    const re = new RegExp(`(?<![\\w-])(?:[\\w-]+:)*(?:${PROPS})-(?:${STOCK})-\\d{2,3}(?![\\w-])`, 'g');
    expect(offenders(re)).toEqual([]);
  });

  it('uses no raw hex colour in a class name (#351)', () => {
    expect(offenders(/\[#[0-9a-fA-F]{3,8}\]/g)).toEqual([]);
  });

  it('uses no colour token that globals.css does not declare (#339)', () => {
    expect(offenders(/(?<![\w-])(?:[\w-]+:)*(?:bg|text|border)-(?:ambre-dark|paper-3|vert-light|snow-1)(?![\w-])/g)).toEqual([]);
  });

  it('sets no monospace face outside code, kbd and pre (#288)', () => {
    expect(offenders(/(?<![\w-])font-mono(?![\w-])/g, (line) => /<(code|kbd|pre)\b/.test(line))).toEqual([]);
  });

  it('sizes micro text on the ramp, not with literal 9–11px values (#338)', () => {
    // SVG map annotations (scale bar, wind rose) keep their literal sizes.
    const svg = (line: string) => /fill-current/.test(line);
    const hits = offenders(/text-\[(?:9|10|10\.5|11)px\]|text-\[0\.6875rem\]/g, svg).filter(
      (hit) => !hit.startsWith('components/carte/ScaleBar.tsx') && !hit.startsWith('components/carte/WindRose.tsx')
    );
    expect(hits).toEqual([]);
  });

  it('paints no frosted glass (#337)', () => {
    expect(offenders(/(?<![\w-])backdrop-blur(?:-[a-z0-9]+)?(?![\w-])/g)).toEqual([]);
  });

  it('grounds night surfaces on the night roles, never on dark:bg-ink (visual audit 2026-12-04)', () => {
    expect(offenders(/dark:bg-ink(?![\w-])/g)).toEqual([]);
  });

  it('keeps placeholder inks paired with their sheet (visual audit 2026-12-04)', () => {
    expect(offenders(/placeholder:text-snow-\d dark:placeholder:text-ink-\d/g)).toEqual([]);
  });

  it('never prints a snow placeholder on a light field (audit 2026-12-20)', () => {
    // placeholder:text-snow-* is the night ink: on paper it falls below 3:1. A light field takes
    // placeholder:text-ink-3 and gives the night sheet its own dark:placeholder:text-snow-3.
    expect(offenders(/(?<!dark:)placeholder:text-snow-\d/g)).toEqual([]);
  });

  it('draws the blog tour and the route preview from tokens, not hex (audit 2026-12-20)', () => {
    const inked = ['admin/blog/components/BlogTour.tsx', 'components/ui/MapPreview.tsx'];
    const hits = offenders(/#[0-9a-fA-F]{6}\b/g).filter((hit) => inked.some((file) => hit.startsWith(`${file}:`)));
    expect(hits).toEqual([]);
  });

  it('reads "today" in the club\'s zone, not in UTC (audit 2026-12-20)', () => {
    // new Date().toISOString().slice(0, 10) is yesterday between 00:00 and 02:00 in Brussels.
    const hits = offenders(/new Date\(\)\.toISOString\(\)\.(?:slice\(0, ?10\)|split\('T'\)\[0\])/g);
    expect(hits).toEqual([]);
  });

  it('gives a page a title without the site name: the root template adds it (audit 2026-12-20)', () => {
    // '%s | CC Saint-Martin Blanmont' would print "Affiliations | Administration | CC Saint-Martin Blanmont".
    const hits = offenders(/^\s*title:\s*['"`][^'"`]*\|/g).filter(
      (hit) => /^admin\/.*\/page\.tsx:/.test(hit) || hit.startsWith('blog/[slug]/page.tsx:')
    );
    expect(hits).toEqual([]);
  });

  it('draws routes, profiles and signal icons from tokens, not hex (visual audit 2026-12-04)', () => {
    const inked = ['features/traces/', 'securite/', 'admin/statistics/'];
    const hits = offenders(/['"]#[0-9a-fA-F]{3,8}['"]/g).filter((hit) => inked.some((dir) => hit.startsWith(dir)));
    expect(hits).toEqual([]);
  });
});
