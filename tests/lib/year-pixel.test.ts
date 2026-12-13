import { describe, expect, it } from 'vitest';
import { buildYearReview } from '@/app/lib/year-review';
import { FLIGHT_SHARE, buildStorySteps, cubicBezier, sceneShot } from '@/app/lib/year-review-story';
import { seasonLight } from '@/app/annee/[year]/season-light';
import { BAYER4, MAX_SWATCHES, buildPalette } from '@/app/annee/[year]/pixel-palette';
import { DRAWING_ROWS, SPRITES, TILE, ATLAS_COLS, ATLAS_ROWS, selout, tileUv } from '@/app/annee/[year]/pixel-sprites';
import { keepsClear, placeTrees, placeVillages } from '@/app/annee/[year]/set-dressing';
import { seasonFixture } from './year-review-fixture';

describe('shotcraft camera', () => {
  const review = buildYearReview(seasonFixture(2026));
  const steps = buildStorySteps(review);

  it('eases like the CSS curve: pinned ends, monotone, slow start', () => {
    const ease = cubicBezier(0.62, 0, 0.16, 1);
    expect(ease(0)).toBe(0);
    expect(ease(1)).toBe(1);
    let last = 0;
    for (let x = 0.05; x <= 1; x += 0.05) {
      const y = ease(x);
      expect(y).toBeGreaterThanOrEqual(last - 1e-9);
      last = y;
    }
    expect(ease(0.2)).toBeLessThan(0.1);
    // The linear curve is the identity.
    expect(cubicBezier(0.25, 0.25, 0.75, 0.75)(0.37)).toBeCloseTo(0.37, 4);
  });

  it('flies each chapter in from exactly where the last one ended', () => {
    for (let i = 1; i < steps.length; i++) {
      const end = sceneShot(review, steps, i - 1, 1);
      const start = sceneShot(review, steps, i, 0);
      expect(start.distance).toBeCloseTo(end.distance, 6);
      expect(start.polar).toBeCloseTo(end.polar, 6);
      expect(start.azimuth).toBeCloseTo(end.azimuth, 6);
      expect(start.focus.x).toBeCloseTo(end.focus.x, 6);
    }
  });

  it('pulls back mid-flight, never spins round, keeps the season in [0, 1)', () => {
    const month = steps.findIndex((s, i) => s.kind === 'month' && i > 1 && steps[i - 1].kind === 'month');
    const mid = sceneShot(review, steps, month, FLIGHT_SHARE / 2);
    const from = sceneShot(review, steps, month, 0);
    const to = sceneShot(review, steps, month, FLIGHT_SHARE);
    expect(mid.distance).toBeGreaterThan(Math.max(from.distance, to.distance) * 1.2);
    steps.forEach((_, i) => {
      for (const t of [0, 0.15, 0.3, 0.6, 1]) {
        const shot = sceneShot(review, steps, i, t);
        expect(shot.season).toBeGreaterThanOrEqual(0);
        expect(shot.season).toBeLessThan(1);
        if (i > 0) expect(Math.abs(shot.azimuth - sceneShot(review, steps, i - 1, 1).azimuth)).toBeLessThan(Math.PI * 1.2);
      }
    });
  });
});

describe('season light', () => {
  it('bares the trees and lights the windows in winter, not in summer', () => {
    const winter = seasonLight(0.04);
    const summer = seasonLight(0.55);
    expect(winter.bare).toBeGreaterThanOrEqual(0.5);
    expect(summer.bare).toBeLessThan(0.5);
    expect(winter.windows).toBeGreaterThan(summer.windows);
    expect(winter.elevation).toBeLessThan(summer.elevation);
  });

  it('turns the year round without a jump at New Year', () => {
    const late = seasonLight(0.999);
    const early = seasonLight(0.001);
    expect(Math.abs(late.keyIntensity - early.keyIntensity)).toBeLessThan(0.05);
    expect(late.fog).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('lights every window by night', () => {
    expect(seasonLight(0.55, 'dark').windows).toBe(1);
  });
});

describe('pixel palette', () => {
  it('keeps the warm ink as its darkest value and stays within the shader slots', () => {
    const swatches = buildPalette(['#fbfbf8', '#dcebcf', '#e03e3e', '#2b78c2', ...Array(20).fill('#808080')], '#211913', '#fffaf0');
    expect(swatches.length).toBeLessThanOrEqual(MAX_SWATCHES);
    const dark = Math.min(...swatches.map((c) => c[0] + c[1] + c[2]));
    expect(dark).toBeGreaterThan(0);
    expect(swatches[0]).toEqual([0x21 / 255, 0x19 / 255, 0x13 / 255]);
    // Near-duplicates are dropped.
    expect(swatches.filter((c) => c[0] === 128 / 255 && c[1] === 128 / 255).length).toBe(1);
  });

  it('uses a full 4×4 Bayer matrix', () => {
    expect(BAYER4).toHaveLength(16);
    expect(new Set(BAYER4).size).toBe(16);
  });
});

describe('pixel sprites', () => {
  it('draws every sprite on one tile', () => {
    for (const rows of DRAWING_ROWS) {
      expect(rows).toHaveLength(TILE);
      rows.forEach((row) => expect(row).toHaveLength(TILE));
    }
    for (const [c, r] of Object.values(SPRITES)) {
      expect(c).toBeLessThan(ATLAS_COLS);
      expect(r).toBeLessThan(ATLAS_ROWS);
    }
    expect(tileUv('tree')).toEqual([0, 0.5]);
  });

  it('outlines a sprite with its own colour pushed toward the ink, inside its tile', () => {
    const w = TILE * 2;
    const data = new Uint8ClampedArray(w * TILE * 4);
    const set = (x: number, y: number, rgb: number[]): void => {
      const k = (y * w + x) * 4;
      data.set([...rgb, 255], k);
    };
    set(TILE - 1, 5, [200, 100, 50]);
    selout(data, w, TILE, [0, 0, 0], 0.5);
    const at = (x: number, y: number): number[] => Array.from(data.slice((y * w + x) * 4, (y * w + x) * 4 + 4));
    expect(at(TILE - 2, 5)).toEqual([100, 50, 25, 255]);
    // The pixel across the tile edge belongs to the next sprite: left untouched.
    expect(at(TILE, 5)[3]).toBe(0);
  });
});

describe('set dressing', () => {
  const cover = (x: number, y: number): number => (x < 50 && y < 50 ? 1 : 0);

  it('plants trees only in the woods, off the clock track, the same way every time', () => {
    const trees = placeTrees(cover);
    expect(trees.length).toBeGreaterThan(50);
    trees.forEach((t) => {
      expect(keepsClear(t.x, t.y)).toBe(true);
      expect(cover(t.x, t.y)).toBe(1);
    });
    expect(placeTrees(cover)).toEqual(trees);
    expect(placeTrees(cover, { max: 40 }).length).toBeLessThanOrEqual(60);
  });

  it('builds a church per village and more houses in towns, nothing for hamlets', () => {
    const props = placeVillages([
      { name: 'Town', kind: 'town', x: 20, y: 20 },
      { name: 'Village', kind: 'village', x: 85, y: 85 },
      { name: 'Hamlet', kind: 'hamlet', x: 20, y: 70 },
    ]);
    expect(props.filter((p) => p.kind === 'church')).toHaveLength(2);
    expect(props.filter((p) => p.kind === 'house' && p.x < 40 && p.y < 40)).toHaveLength(4);
    expect(props.some((p) => p.x < 30 && p.y > 60)).toBe(false);
  });
});
