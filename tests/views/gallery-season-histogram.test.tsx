// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { seasonBars } from '@/app/galerie/gallery-filters';
import { SeasonHistogram } from '@/app/galerie/SeasonHistogram';

describe('seasonBars', () => {
  it('runs oldest first with gap years, heights relative to the busiest season', () => {
    const bars = seasonBars([2025, 2022], new Map([[2025, 4], [2022, 2]]));
    expect(bars.map((b) => b.year)).toEqual([2022, 2023, 2024, 2025]);
    expect(bars.map((b) => b.gap)).toEqual([false, true, true, false]);
    expect(bars[0].share).toBe(0.5);
    expect(bars[3].share).toBe(1);
  });

  it('is empty without seasons and caps the axis to the newest years', () => {
    expect(seasonBars([], new Map())).toEqual([]);
    const bars = seasonBars([1990, 2025], new Map([[1990, 1], [2025, 1]]), 10);
    expect(bars).toHaveLength(10);
    expect(bars[0].year).toBe(2016);
  });
});

describe('SeasonHistogram', () => {
  const props = {
    years: [2025, 2023],
    yearCounts: new Map([[2025, 3], [2023, 1]]),
    total: 4,
  };

  it('makes each archived season a toggle that reads its count; gap years are not buttons', () => {
    const onSelect = vi.fn();
    render(<SeasonHistogram {...props} selected={2025} onSelect={onSelect} />);
    const list = screen.getByRole('list', { name: 'Albums par saison' });
    const buttons = within(list).getAllByRole('button');
    expect(buttons).toHaveLength(2);
    const y2025 = screen.getByRole('button', { name: 'Saison 2025, 3 albums' });
    expect(y2025).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Saison 2023, 1 album' })).toHaveAttribute('aria-pressed', 'false');
    // Pressing the selected season again clears it.
    fireEvent.click(y2025);
    expect(onSelect).toHaveBeenLastCalledWith('all');
    fireEvent.click(screen.getByRole('button', { name: 'Saison 2023, 1 album' }));
    expect(onSelect).toHaveBeenLastCalledWith(2023);
  });

  it('keeps « Toutes les saisons » with the total', () => {
    render(<SeasonHistogram {...props} selected="all" onSelect={() => {}} />);
    expect(screen.getByRole('button', { name: /Toutes les saisons.*4 albums/ })).toHaveAttribute('aria-pressed', 'true');
  });
});
