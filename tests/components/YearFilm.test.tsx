/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import YearFilm from '@/app/annee/[year]/film/YearFilm';
import SeasonSheet from '@/app/annee/[year]/SeasonSheet';
import { buildYearReview } from '@/app/lib/year-review';
import { buildFilmTimeline, toFilmData } from '@/app/lib/year-film';
import { seasonFixture } from '../lib/year-review-fixture';

const film = vi.hoisted(() => ({
  duration: 0,
  seek: vi.fn(),
  resize: vi.fn(),
  point: vi.fn(),
  ready: Promise.resolve(),
  destroy: vi.fn(),
}));
const mountFilm = vi.hoisted(() => vi.fn(() => film));
vi.mock('@/app/annee/[year]/film/mount-film', () => ({ mountFilm }));

const review = buildYearReview(seasonFixture(2026));
const data = toFilmData(review);
const timeline = buildFilmTimeline(data);

let reduced = false;
let frames: FrameRequestCallback[] = [];
let now = 0;

/** Runs the player's clock for `seconds`, at 25 frames a second. */
function run(seconds: number): void {
  act(() => {
    for (let i = 0; i < seconds * 25; i++) {
      now += 40;
      const due = frames;
      frames = [];
      due.forEach((f) => f(now));
    }
  });
}
const slider = (): HTMLInputElement => screen.getByRole('slider');

beforeEach(() => {
  reduced = false;
  frames = [];
  now = 1000;
  vi.clearAllMocks();
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = [];
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  );
  // Everything observed is on screen.
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly cb: (entries: unknown[]) => void) {}
      observe(): void {
        this.cb([{ isIntersecting: true, intersectionRatio: 1 }]);
      }
      disconnect(): void {}
    }
  );
  window.matchMedia = ((query: string) => ({
    matches: query.includes('reduced-motion') && reduced,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function open(): Promise<void> {
  render(<YearFilm data={data} />);
  await waitFor(() => expect(film.seek).toHaveBeenCalled());
}

describe('YearFilm', () => {
  it('plays by itself on screen, and pauses and resumes on demand', async () => {
    await open();
    run(2);
    expect(Number(slider().value)).toBeGreaterThan(1);
    fireEvent.click(screen.getByRole('button', { name: 'Mettre en pause' }));
    const held = slider().value;
    run(1);
    expect(slider().value).toBe(held);
    fireEvent.click(screen.getByRole('button', { name: 'Lire le film' }));
    run(1);
    expect(Number(slider().value)).toBeGreaterThan(Number(held));
  });

  it('jumps to a chapter and marks it', async () => {
    await open();
    const june = timeline.scenes.find((s) => s.kind === 'month' && s.month === 6)!;
    const button = screen.getByRole('button', { name: 'Juin' });
    fireEvent.click(button);
    expect(Number(slider().value)).toBeGreaterThanOrEqual(june.start - 0.1);
    expect(film.seek.mock.lastCall?.[0]).toBeCloseTo(june.start, 0);
    expect(button.getAttribute('aria-current')).toBeTruthy();
  });

  it('says where the film is in words', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Mars' }));
    expect(slider().getAttribute('aria-valuetext')).toMatch(/^\d:\d\d sur \d:\d\d, Mars$/);
  });

  it('offers to play again at the end', async () => {
    await open();
    fireEvent.click(screen.getByRole('button', { name: 'Arrivée' }));
    run(12);
    expect(Number(slider().value)).toBeCloseTo(timeline.duration, 1);
    fireEvent.click(screen.getByRole('button', { name: 'Revoir le film' }));
    run(1);
    expect(Number(slider().value)).toBeLessThan(3);
  });

  it('shows the last frame and stays still with reduced motion, one press away from playing', async () => {
    reduced = true;
    await open();
    run(2);
    expect(film.seek.mock.lastCall?.[0]).toBe(timeline.duration);
    fireEvent.click(screen.getByRole('button', { name: 'Revoir le film' }));
    run(1);
    expect(Number(slider().value)).toBeLessThan(3);
  });

  it('frees the stage when the page goes', async () => {
    await open();
    cleanup();
    expect(film.destroy).toHaveBeenCalledTimes(1);
  });
});

describe('SeasonSheet', () => {
  it('tells the season in text: figures, every ride, records, podium and courses', () => {
    const { container } = render(<SeasonSheet review={review} />);
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.trim());
    expect(headings).toEqual(
      expect.arrayContaining(['La saison en chiffres', 'Mois après mois', 'Les records de la saison', 'Le Carré Vert', 'Les parcours préférés'])
    );
    const open = review.months.filter((m) => m.rides > 0);
    expect(container.querySelectorAll('details')).toHaveLength(open.length);
    expect(container.querySelectorAll('details li')).toHaveLength(review.rides.length);
    const podium = within(screen.getByRole('region', { name: 'Le Carré Vert' }));
    review.podium.slice(0, 3).forEach((p) => expect(podium.getAllByText(p.name).length).toBeGreaterThan(0));
    review.favouriteRoutes.forEach((id) => expect(container.querySelector(`a[href="/traces/${id}"]`)).not.toBeNull());
  });

  it('ranks no course when none was ridden twice, and keeps the best rated ones', () => {
    render(<SeasonSheet review={{ ...review, favouriteRoutes: [] }} />);
    const routes = within(screen.getByRole('region', { name: 'Les parcours' }));
    expect(routes.queryByText(/le plus roulées/)).toBeNull();
    review.topRated.forEach((r) => expect(routes.getByText(r.name)).not.toBeNull());
  });

  it('says nothing about courses when there is nothing to say', () => {
    render(<SeasonSheet review={{ ...review, favouriteRoutes: [], topRated: [] }} />);
    expect(screen.queryByRole('region', { name: /parcours/ })).toBeNull();
  });
});
