import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = path.resolve(__dirname, '..');
const read = (file: string): string => fs.readFileSync(path.join(rootDir, file), 'utf8');

/** Returns the body of the first `@media (prefers-reduced-motion: no-preference)` block that holds the choreography. */
function choreographyBlock(css: string): string {
  const start = css.indexOf('/* ── Sheet choreography');
  expect(start).toBeGreaterThan(-1);
  const end = css.indexOf('/* Legacy cover surfaces');
  expect(end).toBeGreaterThan(start);
  return css.slice(start, end);
}

describe('Sheet choreography (home page motion)', () => {
  const block = choreographyBlock(read('app/globals.css'));

  it('is opt-in: every animation sits inside prefers-reduced-motion: no-preference', () => {
    const mediaAt = block.indexOf('@media (prefers-reduced-motion: no-preference)');
    expect(mediaAt).toBeGreaterThan(-1);
    // Nothing that animates is declared before the media query opens.
    expect(block.slice(0, mediaAt)).not.toMatch(/animation\s*:/);
  });

  it('scroll-driven parts need view() timelines and animation-range', () => {
    const supportsAt = block.indexOf('@supports ((animation-timeline: view()) and (animation-range: entry))');
    expect(supportsAt).toBeGreaterThan(-1);
    const scrollDriven = block.slice(supportsAt);
    for (const name of ['.reveal', '.reveal-window', '.reveal-plate', '.reveal-slide']) {
      expect(scrollDriven).toContain(`${name} {`);
    }
    // The cover letters in on load, with no timeline.
    expect(block.slice(0, supportsAt)).toContain('.rise-in {');
  });

  it('slides in from inside the 1rem page gutter, so a phone page never scrolls sideways', () => {
    const offsets = [...block.matchAll(/translateX\((-?[\d.]+)rem\)/g)].map((m) => Math.abs(Number(m[1])));
    expect(offsets.length).toBeGreaterThan(0);
    for (const offset of offsets) expect(offset).toBeLessThanOrEqual(1);
  });

  it('only moves transform and opacity (compositor properties)', () => {
    const keyframes = [...block.matchAll(/@keyframes [\w-]+ \{([\s\S]*?)\n    \}|@keyframes [\w-]+ \{([\s\S]*?)\n  \}/g)]
      .map((m) => m[1] ?? m[2] ?? '')
      .join('\n');
    const properties = [...keyframes.matchAll(/^\s*([a-z-]+)\s*:/gm)].map((m) => m[1]);
    expect(properties.length).toBeGreaterThan(0);
    for (const property of properties) {
      expect(['opacity', 'transform']).toContain(property);
    }
  });

  it('every reveal block can finish before the end of the page (entry range stays below 100 %)', () => {
    const ends = [...block.matchAll(/animation-range:[^;]*?(?:entry|cover) (\d+)%;/g)].map((m) => Number(m[1]));
    expect(ends.length).toBeGreaterThan(0);
    for (const end of ends) expect(end).toBeLessThanOrEqual(80);
  });
});

describe('Sheet choreography is wired on the home page', () => {
  const hooks: Array<[string, string]> = [
    ['app/components/home/HomeCover.tsx', 'rise-in'],
    ['app/components/home/HomeSlider.tsx', 'reveal-window'],
    ['app/components/home/GroupRoads.tsx', 'reveal'],
    ['app/components/home/SeasonTimetable.tsx', 'reveal'],
    ['app/components/home/WeekendBoard.tsx', 'reveal'],
    ['app/components/home/PhotoPlates.tsx', 'reveal-plate'],
    ['app/components/home/PhotoPlates.tsx', 'reveal-slide'],
    ['app/components/home/CarreVertBand.tsx', 'reveal'],
    ['app/components/home/JoinRoute.tsx', 'reveal'],
  ];

  it.each(hooks)('%s uses "%s"', (file, hook) => {
    expect(read(file)).toMatch(new RegExp(`["'\\s]${hook}[\\s"']`));
  });

  it('never uses inline styles to animate (Tailwind and globals.css only)', () => {
    for (const [file] of hooks) {
      expect(read(file)).not.toMatch(/style=\{\{[^}]*(animation|transform|opacity)/);
    }
  });
});

describe('/securite reading progress follows the page scroll', () => {
  const css = read('app/globals.css');
  const start = css.indexOf('/* Safety charter: reading progress');
  const progress = css.slice(start, css.indexOf('/* Legacy cover surfaces'));

  it('is hidden by default and only printed where scroll timelines exist, with motion allowed', () => {
    expect(start).toBeGreaterThan(-1);
    const mediaAt = progress.indexOf('@media (prefers-reduced-motion: no-preference)');
    const supportsAt = progress.indexOf('@supports ((animation-timeline: scroll()) and (animation-range: entry))');
    expect(progress.slice(0, mediaAt)).toMatch(/\.securite-progress \{\s*display: none;/);
    expect(supportsAt).toBeGreaterThan(mediaAt);
    expect(progress.slice(supportsAt)).toContain('animation-timeline: scroll(root);');
  });

  it('only scales (a transform), never the width', () => {
    expect(progress).toContain('transform: scaleX(0);');
    expect(progress).not.toMatch(/^\s*width\s*:/m);
  });

  it('is wired in the chapter bar', () => {
    expect(read('app/securite/ChapterNav.tsx')).toMatch(/["'\s]securite-progress[\s"']/);
  });
});
