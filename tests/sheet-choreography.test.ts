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

describe('/securite peloton diagram is plotted on scroll', () => {
  const block = choreographyBlock(read('app/globals.css'));
  const diagram = read('app/securite/SafetyDiagrams.tsx');

  it('lives in the motion-safe, view-timeline block, so reduced motion gets the printed diagram', () => {
    const supportsAt = block.indexOf('@supports ((animation-timeline: view()) and (animation-range: entry))');
    expect(block.indexOf('.peloton-draw {')).toBeGreaterThan(supportsAt);
    expect(block).toContain('view-timeline: --peloton block;');
  });

  it('plots the pairs from the tail captain to the lead pair, then rules the clearances', () => {
    expect(diagram).toContain('className="peloton-draw ');
    expect(diagram.indexOf('draw-pair draw-pair-5')).toBeGreaterThan(-1);
    expect(diagram).toContain('`draw-pair draw-pair-${4 - i}`');
    expect(diagram.indexOf('draw-pair draw-pair-1')).toBeGreaterThan(-1);
    expect(diagram).toMatch(/draw-rule-x/);
    // Positioned groups keep their transform attribute: the animated wrapper has none.
    expect(diagram).not.toMatch(/className="draw-pair[^"]*" transform=/);
  });
});
