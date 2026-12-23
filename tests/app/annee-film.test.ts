/**
 * @vitest-environment jsdom
 *
 * « Le film de l'année »: what is on screen depends on the film's time alone. jsdom has no
 * WebGL, so these tests also cover the lettering playing without it.
 */
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { buildYearReview } from '@/app/lib/year-review';
import { buildFilmTimeline, toFilmData, type FilmScene } from '@/app/lib/year-film';
import { BEATS, INTRO, direct, heartbeat, layoutFor, lensOf, type Vec3 } from '@/app/annee/[year]/film/direction';
import { FILM_INKS } from '@/app/annee/[year]/film/inks';
import { mountFilm } from '@/app/annee/[year]/film/mount-film';
import { seasonFixture } from '../lib/year-review-fixture';

const data = toFilmData(buildYearReview(seasonFixture(2026)));
const timeline = buildFilmTimeline(data);
const scene = (test: (s: FilmScene) => boolean): FilmScene => timeline.scenes.find(test) as FilmScene;

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});

function mount(film = data): { root: HTMLElement; film: ReturnType<typeof mountFilm> } {
  const root = document.createElement('div');
  document.body.append(root);
  return { root, film: mountFilm(root, film) };
}

const opacity = (el: Element | null): number => Number((el as HTMLElement).style.opacity);

describe('mountFilm', () => {
  it('lasts as long as the timeline and paints every instant without throwing', () => {
    const { film } = mount();
    expect(film.duration).toBe(timeline.duration);
    for (let t = 0; t <= film.duration; t += 0.5) film.seek(t);
    film.seek(film.duration + 5);
    film.seek(-1);
  });

  it('opens on what a point stands for and ends on next year', () => {
    const { root, film } = mount();
    film.seek(0);
    expect(opacity(root.querySelector('[data-first]'))).toBe(1);
    expect(root.querySelector('[data-first]')?.textContent).toBe('Un point rouge, c’est un kilomètre roulé par l’un de nous.');
    expect(opacity(root.querySelector('[data-end-b]'))).toBe(0);
    film.seek(film.duration);
    expect(opacity(root.querySelector('[data-first]'))).toBe(0);
    expect(opacity(root.querySelector('[data-end-b]'))).toBe(1);
    expect(root.querySelector('[data-end-b]')?.textContent).toBe('Rendez-vous en 2027');
  });

  it('opens each month along the width axis and closes it before the next', () => {
    const { root, film } = mount();
    const march = scene((s) => s.kind === 'month' && s.open) as Extract<FilmScene, { kind: 'month' }>;
    const block = root.querySelector(`[data-month="${march.month}"]`);
    const title = block?.querySelector('[data-wide]') as HTMLElement;
    film.seek(march.start + 0.2);
    const narrow = parseFloat(title.style.fontStretch);
    film.seek(march.start + march.dur - 0.4);
    expect(opacity(block)).toBe(1);
    expect(parseFloat(title.style.fontStretch)).toBeGreaterThan(narrow);
    film.seek(march.start + march.dur + 0.3);
    expect(opacity(block)).toBe(0);
  });

  it('paints the same frame for the same time, whatever came before', () => {
    const { root, film } = mount();
    film.seek(30);
    const first = root.innerHTML;
    film.seek(70);
    film.seek(30);
    expect(root.innerHTML).toBe(first);
  });

  it('counts every ride and every kilometre by the end of the season', () => {
    const { root, film } = mount();
    film.seek(timeline.seasonEnd - 0.01);
    const gauge = root.querySelector('[data-gauge]')?.textContent?.replace(/\D+/g, ' ').trim();
    const n = data.rides.length;
    expect(gauge?.startsWith(`${n} ${n} `)).toBe(true);
    expect(gauge?.replace(/ /g, '')).toBe(`${n}${n}${data.totals.pelotonKm}`);
  });

  it('prints names as text, never as markup', () => {
    const { root } = mount({ ...data, podium: [{ rank: 1, name: '<img src=x onerror=alert(1)>', rides: 3, percent: 50 }] });
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('lays a tall stage out as a phone column', () => {
    const { root, film } = mount();
    const frame = root.querySelector('[data-frame]') as HTMLElement;
    film.resize(390, 700, 2);
    expect(frame.dataset.narrow).toBe('true');
    film.resize(1600, 900, 1);
    expect(frame.dataset.narrow).toBe('false');
  });
});

describe('direction', () => {
  const film = direct(data);
  const month = (m: number): number => scene((s) => s.kind === 'month' && s.month === m).start;

  it('prints the season by day from April to September and by night the rest of the year', () => {
    expect(film.at(month(4) - 0.01, 1.8).day).toBe(false);
    expect(film.at(month(5), 1.8).day).toBe(true);
    expect(film.at(month(9), 1.8).day).toBe(true);
    expect(film.at(month(11), 1.8).day).toBe(false);
  });

  it('ends on the day sheet, or stays by night for the night theme', () => {
    expect(film.at(timeline.duration, 1.8).day).toBe(true);
    expect(direct(data, false).at(timeline.duration, 1.8).day).toBe(false);
  });

  it('turns the points into one shape at a time', () => {
    const at = (s: FilmScene): ReturnType<typeof film.at> => film.at(s.start + s.dur - 0.05, 1.8);
    expect(film.at(INTRO.dock, 1.8)).toMatchObject({ burst: 1, bars: 0, squares: 0, favourites: 0, heart: 0 });
    expect(at(scene((s) => s.kind === 'record' && s.record === 'longest'))).toMatchObject({ bars: 1, squares: 0 });
    expect(at(scene((s) => s.kind === 'carre'))).toMatchObject({ squares: 1, favourites: 0 });
    expect(at(scene((s) => s.kind === 'routes'))).toMatchObject({ favourites: 1, heart: 0 });
    expect(at(scene((s) => s.kind === 'arrivee'))).toMatchObject({ heart: 1 });
  });

  it('moves the camera without a jump from one frame to the next', () => {
    for (const aspect of [0.55, 1.78]) {
      let last: Vec3 | null = null;
      for (let t = INTRO.map; t < timeline.duration; t += 1 / 30) {
        const { eye, target } = film.at(t, aspect);
        const far = Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]);
        expect(eye.every(Number.isFinite)).toBe(true);
        if (last) expect(Math.hypot(eye[0] - last[0], eye[1] - last[1], eye[2] - last[2])).toBeLessThan(Math.max(1, far) * 0.16);
        last = eye;
      }
    }
  });

  it('beats the heart twice and rests', () => {
    expect(heartbeat(0)).toBe(0);
    expect(heartbeat(0.12)).toBeGreaterThan(0.9);
    expect(heartbeat(1)).toBe(0);
    const end = scene((s) => s.kind === 'arrivee').start;
    expect(film.at(end + BEATS[0] + 0.12, 1.8).beat).toBeGreaterThan(0.9);
  });

  it('projects the point it looks at to the middle of the stage', () => {
    const lens = lensOf([10, 8, 20], [1, 0.5, -2], 1.6);
    const p = lens.project([1, 0.5, -2]);
    expect(p.x).toBeCloseTo(0, 5);
    expect(p.y).toBeCloseTo(0, 5);
    expect(p.depth).toBeGreaterThan(0);
  });

  it('keeps every shape on the stage', () => {
    for (const aspect of [0.5, 0.75, 1.3, 1.78, 2.3]) {
      const l = layoutFor(aspect, data, 5);
      expect((l.figures.scale * 5) / 2).toBeLessThan(aspect);
      expect(l.bars.top - l.bars.row * (data.rides.length + 4)).toBeGreaterThan(-1);
      expect(-l.squares.left).toBeLessThan(aspect);
      const crowd = Math.max(...data.rides.map((r) => r.riders));
      expect(l.squares.base + l.squares.rowHeight * (l.squares.rows - 1) + crowd * l.squares.step).toBeLessThan(0.3);
      l.favourites.forEach((f) => expect(Math.abs(f.x) + f.r).toBeLessThan(aspect * 1.02));
    }
  });
});

describe('inks', () => {
  it('prints with the tokens of globals.css', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../../app/globals.css'), 'utf8');
    const block = (start: string): string => css.slice(css.indexOf(start), css.indexOf('}', css.indexOf(start)));
    const theme = block('@theme {');
    const read = (source: string, token: string): string | undefined => new RegExp(`${token}: (#[0-9a-f]{6})`).exec(source)?.[1];
    for (const [sheet, vars] of [
      ['night', block('.dark {')],
      ['day', block(':root {')],
    ] as const) {
      for (const [token, value] of Object.values(FILM_INKS[sheet])) {
        expect(`${token} ${read(token.startsWith('--color') ? theme : vars, token)}`).toBe(`${token} ${value}`);
      }
    }
    for (const [token, value] of [FILM_INKS.red, FILM_INKS.green]) expect(read(theme, token)).toBe(value);
  });
});
