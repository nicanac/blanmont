/**
 * @vitest-environment jsdom
 *
 * « Le film de l'année »: the stage renderer paints any instant from `t` alone.
 */
import { describe, expect, it } from 'vitest';
import { buildYearReview } from '@/app/lib/year-review';
import { buildFilmTimeline, toFilmData } from '@/app/lib/year-film';
import { mountFilm } from '@/app/annee/[year]/film/mount-film';
import { seasonFixture } from '../lib/year-review-fixture';

const data = toFilmData(buildYearReview(seasonFixture(2026)));

function mount(w = 1920): { root: HTMLElement; film: ReturnType<typeof mountFilm> } {
  const root = document.createElement('div');
  document.body.append(root);
  return { root, film: mountFilm(root, data, w) };
}

const opacity = (el: Element | null): number => Number((el as HTMLElement).style.opacity);

describe('mountFilm', () => {
  it('lasts as long as the timeline and paints every second without throwing', () => {
    const { film } = mount();
    expect(film.duration).toBe(buildFilmTimeline(data).duration);
    for (let t = 0; t <= film.duration; t += 0.5) film.seek(t);
    film.seek(film.duration + 5);
    film.seek(-1);
  });

  it('opens on the title card and ends on the arrival card', () => {
    const { root, film } = mount();
    film.seek(0);
    expect(opacity(root.querySelector('[data-title]'))).toBe(1);
    expect(opacity(root.querySelector('[data-end]'))).toBe(0);
    film.seek(film.duration);
    expect(opacity(root.querySelector('[data-title]'))).toBe(0);
    expect(opacity(root.querySelector('[data-end]'))).toBe(1);
  });

  it('opens a month sheet at its stop and folds it before the next one', () => {
    const { root, film } = mount();
    const march = buildFilmTimeline(data).scenes.find((s) => s.kind === 'month' && s.open)!;
    const sheet = root.querySelector(`[data-month="${(march as { month: number }).month}"]`);
    film.seek(march.start + 4);
    expect(opacity(sheet)).toBe(1);
    film.seek(march.start + march.dur + 0.5);
    expect(opacity(sheet)).toBe(0);
  });

  it('paints the same frame for the same time, whatever came before', () => {
    const { root, film } = mount();
    film.seek(30);
    const first = root.innerHTML;
    film.seek(90);
    film.seek(30);
    expect(root.innerHTML).toBe(first);
  });

  it('prints names as text, never as markup', () => {
    const root = document.createElement('div');
    const hostile = { ...data, podium: [{ rank: 1, name: '<img src=x onerror=alert(1)>', rides: 3, percent: 50 }] };
    mountFilm(root, hostile, 1920);
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('<img src=x onerror=alert(1)>');
  });

  it('lays a narrow stage out as a phone column', () => {
    const { root, film } = mount(720);
    expect(root.style.width).toBe('720px');
    expect((root.querySelector('[data-frame]') as HTMLElement).dataset.narrow).toBe('true');
    film.layout(1920);
    expect((root.querySelector('[data-frame]') as HTMLElement).dataset.narrow).toBe('false');
  });
});
