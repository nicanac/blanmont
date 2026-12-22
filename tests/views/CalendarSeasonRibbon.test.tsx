// @vitest-environment jsdom
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarEvent } from '@/app/types';
import SeasonRibbon from '@/app/calendrier/SeasonRibbon';
import { seasonRibbon } from '@/app/calendrier/season-ribbon';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/components/ui/RideWeatherBadge', () => ({ default: () => null }));
vi.mock('@/app/context/GroupLabelsContext', () => ({
  useGroupLabels: () => ({
    label: (code: string) => code,
    key: (code: string | null | undefined) => code ?? '',
    compare: (a: string, b: string) => a.localeCompare(b),
  }),
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ isAdmin: false }) }));
// The drawer has its own tests; here only "is the ride over" matters.
vi.mock('@/app/calendrier/CalendarDrawer', () => ({
  default: () => null,
  isEventDone: (isoDate: string) => isoDate < '2026-11-30',
}));

import CalendarView from '@/app/calendrier/CalendarView';

const ride = (id: string, isoDate: string, alternative = ''): CalendarEvent => ({
  id,
  isoDate,
  location: 'Blanmont',
  distances: '70-90',
  departure: '9h',
  address: '',
  remarks: '',
  alternative,
  group: '',
});

const events = [
  ride('mar-1', '2026-03-01'),
  ride('mar-8', '2026-03-08'),
  ride('dec-5', '2026-12-05'),
  ride('dec-12', '2026-12-12', 'Féchère - 13h'),
];
const isDone = (e: CalendarEvent): boolean => e.isoDate < '2026-11-30';
// Each name starts with the visible short month (WCAG 2.5.3), then the full month and its count.
const MARCH = /^Mar\S*\s*, Mars 2026 : 2 sorties, 2 roulées$/i;
const DECEMBER = /^Déc\S*\s*, Décembre 2026 : 2 sorties, 1 avec raccourci, dont la prochaine sortie$/i;

describe('SeasonRibbon', () => {
  it('is a navigation of twelve month buttons that read their counts in words', () => {
    render(<SeasonRibbon data={seasonRibbon(events, 2026, isDone, 'dec-5')} currentMonth={11} onJump={() => {}} />);
    const nav = screen.getByRole('navigation', { name: 'Saison 2026' });
    expect(within(nav).getAllByRole('button')).toHaveLength(12);
    expect(within(nav).getByRole('button', { name: DECEMBER })).toHaveAttribute('aria-current', 'true');
    expect(within(nav).getByRole('button', { name: MARCH })).not.toHaveAttribute('aria-current');
  });

  it('draws one decorative tick per ride in its ink', () => {
    const { container } = render(
      <SeasonRibbon data={seasonRibbon(events, 2026, isDone, 'dec-5')} currentMonth={null} onJump={() => {}} />
    );
    const ticks = [...container.querySelectorAll('[data-tick]')];
    expect(ticks.map((t) => t.getAttribute('data-tick'))).toEqual(['done', 'done', 'next', 'rain']);
    expect(ticks[0]).toHaveClass('bg-vert');
    expect(ticks[2]).toHaveClass('bg-brand');
    expect(ticks[3]).toHaveClass('bg-ambre');
    expect(ticks[0].closest('[aria-hidden="true"]')).not.toBeNull();
  });

  it('tells which month was picked', () => {
    const onJump = vi.fn();
    render(<SeasonRibbon data={seasonRibbon(events, 2026, isDone, null)} currentMonth={null} onJump={onJump} />);
    fireEvent.click(screen.getByRole('button', { name: MARCH }));
    expect(onJump).toHaveBeenCalledWith(2);
  });

  // jsdom has no layout, so this pins the rule instead of the pixels. Each month button holds an
  // absolutely positioned `sr-only` span; inside a sideways scroller that is not positioned, that
  // span escapes the clip and widens the whole page. A phone then stretches its layout viewport
  // and the fixed ride sheet (right-0) lands partly off screen. The scroller must contain them.
  it('contains its screen reader texts: the sideways scroller is their containing block', () => {
    const { container } = render(
      <SeasonRibbon data={seasonRibbon(events, 2026, isDone, null)} currentMonth={null} onJump={() => {}} />
    );
    const scroller = container.querySelector('ol');
    expect(scroller).toHaveClass('overflow-x-auto');
    expect(scroller).toHaveClass('relative');
    expect(scroller?.querySelectorAll('.sr-only')).toHaveLength(12);
  });

  it('shows nothing for a year without rides', () => {
    const { container } = render(
      <SeasonRibbon data={seasonRibbon(events, 2030, isDone, null)} currentMonth={0} onJump={() => {}} />
    );
    expect(container).toBeEmptyDOMElement();
  });
});

describe('CalendarView · season ribbon', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T09:00:00'));
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('jumps to the month clicked and leaves the search', () => {
    render(<CalendarView events={events} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Décembre 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: DECEMBER })).toHaveAttribute('aria-current', 'true');
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'blanmont' } });

    fireEvent.click(screen.getByRole('button', { name: MARCH }));

    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('heading', { level: 2, name: 'Mars 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: MARCH })).toHaveAttribute('aria-current', 'true');
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });
});
