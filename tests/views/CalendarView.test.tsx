/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CalendarEvent } from '@/app/types';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams() }));
vi.mock('@/app/components/ui/RideWeatherBadge', () => ({ default: () => null }));
// Codes are their own labels; « B- » merges into « B », like a merged code of the admin settings.
vi.mock('@/app/context/GroupLabelsContext', () => ({
  useGroupLabels: () => ({
    label: (code: string) => code,
    key: (code: string | null | undefined) => (code ?? '').replace(/-$/, ''),
    compare: (a: string, b: string) => a.localeCompare(b),
  }),
}));
let mockIsAdmin = false;
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ isAdmin: mockIsAdmin }) }));
// The drawer has its own tests; here only "is the ride over" matters.
vi.mock('@/app/calendrier/CalendarDrawer', () => ({
  default: () => null,
  isEventDone: (isoDate: string) => isoDate < '2026-11-30',
}));

import CalendarView from '@/app/calendrier/CalendarView';

const ride = (over: Partial<CalendarEvent>): CalendarEvent => ({
  id: 'ride',
  isoDate: '2026-12-05',
  location: 'Blanmont',
  distances: '70-90',
  departure: '13h',
  address: 'Place de la Féchère',
  remarks: '',
  alternative: '',
  group: '',
  ...over,
});

const saturday = ride({
  id: 'sat-5',
  alternative: 'Féchère - 13h',
  gpxUrl: '/api/trace/sat-5',
  traceLabel: 'GR1',
  extraTraces: [{ gpxUrl: '/api/trace/sat-5?t=1', label: 'GR2' }],
});
const sunday = ride({ id: 'sun-6', isoDate: '2026-12-06', departure: '9h' });
const nextSaturday = ride({ id: 'sat-12', isoDate: '2026-12-12', location: 'Chastre' });

const renderView = () =>
  render(
    <CalendarView
      events={[saturday, sunday, nextSaturday]}
      attendanceMap={{ 'sat-5': Array.from({ length: 5 }, (_, i) => ({ name: `Membre ${i}`, group: 'GR1' })) }}
    />
  );

const card = (title: RegExp) => screen.getByRole('button', { name: title }).closest('article') as HTMLElement;

describe('CalendarView · agenda of December', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T09:00:00'));
    mockIsAdmin = false;
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('opens each ride from its title, which says the full date', () => {
    renderView();
    expect(screen.getByRole('button', { name: 'Blanmont, samedi 5 décembre 2026' })).toHaveAttribute(
      'aria-haspopup',
      'dialog'
    );
  });

  it('marks the next ride only, never every ride as a club ride', () => {
    renderView();
    expect(within(card(/samedi 5 décembre/)).getByText('Prochaine sortie')).toBeInTheDocument();
    expect(within(card(/samedi 12 décembre/)).queryByText('Prochaine sortie')).toBeNull();
    expect(screen.queryByText(/sortie club/i)).toBeNull();
  });

  it('prints one compact GPX button per group trace, with the whole label as its name', () => {
    renderView();
    const gr1 = screen.getByRole('link', { name: 'Télécharger le GPX · GR1' });
    expect(gr1).toHaveTextContent('GPX · GR1');
    expect(gr1).toHaveAttribute('href', '/api/trace/sat-5');
    expect(screen.getByRole('link', { name: 'Télécharger le GPX · GR2' })).toHaveTextContent('GPX · GR2');
  });

  it('puts the downloads and the attendees in the footer, and leaves a ride without either bare', () => {
    renderView();
    const footer = card(/samedi 5 décembre/).querySelector('footer') as HTMLElement;
    expect(within(footer).getByRole('button', { name: '5 inscrits' })).toBeInTheDocument();
    expect(within(footer).getAllByRole('link')).toHaveLength(2);
    expect(card(/dimanche 6 décembre/).querySelector('footer')).toBeNull();
  });

  it('counts the sign-ups per group in the phone badges, in group order, members without a group last', () => {
    render(
      <CalendarView
        events={[ride({ id: 'sat-5', group: 'GR2' }), ride({ id: 'sun-6', isoDate: '2026-12-06', group: 'GR3' })]}
        attendanceMap={{
          'sat-5': [
            { name: 'a', group: 'GR2' },
            { name: 'b', group: '' },
            { name: 'c', group: 'GR1' },
            { name: 'd', group: 'GR2-' },
            { name: 'e', group: 'GR1' },
          ],
        }}
      />
    );
    const tallies = (title: RegExp): string[] =>
      [...card(title).querySelectorAll('.sm\\:hidden')].map((badge) => badge.textContent ?? '');
    expect(tallies(/samedi 5 décembre/)).toEqual([
      'GR1\u00a0: 2 inscrits',
      'GR2\u00a0: 2 inscrits',
      'Sans groupe\u00a0: 1 inscrit',
    ]);
    // The ride's own group keeps its badge, with no count while nobody from it signed up.
    expect(tallies(/dimanche 6 décembre/)).toEqual(['GR3']);
    // From sm: the plain group badge and the « inscrits » button of the footer, both hidden on a phone.
    expect(within(card(/samedi 5 décembre/)).getByText('GR2').closest('.max-sm\\:hidden')).not.toBeNull();
    expect(within(card(/samedi 5 décembre/)).getByRole('button', { name: '5 inscrits' })).toHaveClass('max-sm:hidden');
  });

  it('shows the shortcut as plain text, never cut', () => {
    renderView();
    expect(within(card(/samedi 5 décembre/)).getByText('Féchère - 13h')).toBeInTheDocument();
  });

  it('filters with gallery-style pressed chips, active filter tag, and the phone « Filtres » drawer (#512)', () => {
    renderView();
    const filters = screen.getByRole('group', { name: 'Filtrer les sorties' });
    expect(within(filters).getByRole('button', { name: 'Toutes 3' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(within(filters).getByRole('button', { name: 'Samedi 2' }));
    expect(within(filters).getByRole('button', { name: 'Samedi 2' })).toHaveAttribute('aria-pressed', 'true');
    expect(within(filters).getByRole('button', { name: 'Toutes 3' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /dimanche 6 décembre/ })).toBeNull();

    // Active filter pill clears back to all rides
    fireEvent.click(screen.getByRole('button', { name: 'Retirer le filtre de sorties' }));
    expect(screen.getAllByRole('article')).toHaveLength(3);

    // Phone « Filtres » drawer shows wrapped chips with counts and live CTA
    fireEvent.click(screen.getByRole('button', { name: /^Filtres/ }));
    const drawer = screen.getByRole('dialog', { name: 'Filtres' });
    fireEvent.click(within(drawer).getByRole('button', { name: 'Dimanche 1' }));
    expect(within(drawer).getByRole('button', { name: 'Voir 1 sortie' })).toBeInTheDocument();
    fireEvent.click(within(drawer).getByRole('button', { name: 'Voir 1 sortie' }));
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Filtres (1 actif)' })).toBeInTheDocument();
  });

  it('switches between agenda and grid with pressed toggles', () => {
    renderView();
    const view = screen.getByRole('group', { name: 'Affichage' });
    expect(within(view).getByRole('button', { name: 'Agenda' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(within(view).getByRole('button', { name: 'Grille' }));
    expect(within(view).getByRole('button', { name: 'Grille' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryAllByRole('article')).toHaveLength(0);
  });

  it('searches the whole season with one « Voir le mois » per month, not per ride', () => {
    renderView();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'blanmont' } });
    expect(screen.getAllByRole('button', { name: /^Voir le mois/ })).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Voir le mois de Décembre 2026' }));
    expect(screen.queryByRole('searchbox')).toHaveValue('');
  });

  it('offers the edit link to admins only', () => {
    renderView();
    expect(screen.queryByRole('link', { name: /Modifier la sortie/ })).toBeNull();
  });

  it('gives admins an edit link per ride positioned top-right without inflating the date column (#513)', () => {
    mockIsAdmin = true;
    renderView();
    const editLink = screen.getAllByRole('link', { name: 'Modifier la sortie Blanmont' })[0];
    expect(editLink).toHaveAttribute('href', '/admin/events/sat-5/edit');
    expect(editLink).toHaveClass('col-start-2', 'row-start-1', 'self-start');
    const rideCard = editLink.closest('article') as HTMLElement;
    expect(rideCard.className).not.toContain('grid-rows-[auto_auto_1fr_auto]');
  });
});
