/**
 * @vitest-environment jsdom
 *
 * The year page opens on the season's video when there is one, on the scroll-driven film otherwise.
 */
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import YearReviewView from '@/app/annee/[year]/YearReviewView';
import { toFilmData } from '@/app/lib/year-film';
import { buildYearReview, type YearReview } from '@/app/lib/year-review';
import { yearVideo } from '@/app/lib/year-video';
import { seasonFixture } from '../lib/year-review-fixture';

vi.mock('@/app/annee/[year]/film/YearFilm', () => ({ default: () => <div data-testid="scroll-film" /> }));

const review = buildYearReview(seasonFixture(2026));
const show = (r: YearReview, video = yearVideo(r.year)): ReturnType<typeof render> =>
  render(<YearReviewView review={r} film={toFilmData(r)} video={video} />);

beforeAll(() => {
  window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
});

describe('the season’s video', () => {
  it('exists for 2026, with its files in public/ and light enough for a phone', () => {
    const video = yearVideo(2026)!;
    for (const file of [video.src, video.poster]) expect(existsSync(join('public', file))).toBe(true);
    expect(statSync(join('public', video.src)).size).toBeLessThan(16 * 1024 * 1024);
    expect(yearVideo(2025)).toBeNull();
  });

  it('opens the page in place of the scroll-driven film, and never plays by itself', () => {
    show(review);
    const player = screen.getByLabelText('Film de la saison 2026, 52 secondes');
    expect(player.tagName).toBe('VIDEO');
    expect(player).toHaveProperty('controls', true);
    expect(player).toHaveProperty('autoplay', false);
    expect(player.getAttribute('src')).toBe('/films/annee-2026-v1.mp4');
    expect(player.getAttribute('poster')).toBe('/films/annee-2026-v1.jpg');
    expect(document.getElementById('film')).not.toBeNull();
    expect(screen.getByText(/Chiffres arrêtés au 23 décembre 2026/)).toBeTruthy();
    expect(screen.queryByTestId('scroll-film')).toBeNull();
    expect(screen.getByLabelText('La saison 2026 en détail')).toBeTruthy();
  });

  it('leaves the scroll-driven film to a season without a video', () => {
    show(review, null);
    expect(screen.getByTestId('scroll-film')).toBeTruthy();
    expect(document.querySelector('video')).toBeNull();
  });
});

describe('the courses', () => {
  it('are favourites only when one was ridden more than once', () => {
    const once = { ...review, routes: Object.fromEntries(Object.entries(review.routes).map(([id, r]) => [id, { ...r, rides: 1 }])) };
    const { unmount } = show(once);
    expect(screen.getByRole('heading', { name: 'Les parcours' })).toBeTruthy();
    unmount();
    show(review);
    expect(screen.getByRole('heading', { name: 'Les parcours préférés' })).toBeTruthy();
  });
});
