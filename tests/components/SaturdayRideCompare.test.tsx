/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import React from 'react';
import type { Member, SaturdayRide, Trace, Vote } from '@/app/types';

const authState = vi.hoisted(() => ({
  user: { id: 'm1' } as { id: string } | null,
  isAuthenticated: true,
}));

vi.mock('@/app/context/AuthContext', () => ({
  useAuth: () => authState,
}));
vi.mock('@/app/actions', () => ({ submitVoteAction: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
// Render only the card's footer: the share bar and the vote button live there.
vi.mock('@/app/features/traces/components/TraceCard', () => ({
  default: ({ footer }: { footer?: React.ReactNode }) => <div data-testid="card">{footer}</div>,
}));
vi.mock('@/app/components/carte/TerritoryMap', () => ({ default: () => null }));

import SaturdayRideView from '@/app/features/saturday-ride/components/SaturdayRideView';
import { candidateFacts, candidateShares, extremeOf, shareReading } from '@/app/features/saturday-ride/lib/vote-compare';

// A one-way route around Blanmont (encoded polyline, precision 5).
const LINE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';

const trace = (id: string, name: string, distance: number, elevation?: number, direction?: string): Trace =>
  ({ id, name, distance, elevation, direction, surface: 'Road', quality: 3, description: '', polyline: LINE }) as Trace;

const TRACES = [trace('t1', 'Boucle de Perwez', 80, 600, 'Nord'), trace('t2', 'Vers Hannut', 110, 700, 'Est')];
const MEMBERS = [{ id: 'm1', role: ['Membre'] }] as unknown as Member[];
const RIDE = { id: 'r1', date: '14/12/2026', status: 'Ouvert', candidateTraceIds: ['t1', 't2'] } as unknown as SaturdayRide;
const vote = (memberId: string, traceId: string): Vote => ({ id: `${memberId}-${traceId}`, rideId: 'r1', memberId, traceId });

describe('vote-compare helpers', () => {
  it('splits the ride votes into whole percents that add up to 100, in candidate order', () => {
    const { total, shares } = candidateShares(['t1', 't2', 't3'], { t1: 2, t2: 1 });
    expect(total).toBe(3);
    expect(shares.map((s) => s.percent)).toEqual([67, 33, 0]);
    expect(shares[0].ink).not.toBe(shares[1].ink);
  });

  it('reads a share in words, and says so before the first vote', () => {
    expect(shareReading(3, 8, 38)).toBe('3 votes sur 8 (38 %)');
    expect(shareReading(1, 1, 100)).toBe('1 vote sur 1 (100 %)');
    expect(shareReading(0, 0, 0)).toBe('Aucun vote pour l’instant');
  });

  it('computes climb per km and names a lone extreme only', () => {
    const facts = candidateFacts([...TRACES, trace('t3', 'Sans D+', 90)]);
    expect(facts[0].climbPerKm).toBe(7.5);
    expect(facts[2].climbPerKm).toBeNull();
    expect(extremeOf(facts, (f) => f.distanceKm, 'min')).toBe('t1');
    expect(extremeOf(facts, (f) => f.climbPerKm, 'max')).toBe('t1');
    const tie = candidateFacts([trace('a', 'A', 80), trace('b', 'B', 80)]);
    expect(extremeOf(tie, (f) => f.distanceKm, 'min')).toBeNull();
  });
});

describe('/saturday-ride comparison and vote shares', () => {
  it('compares the candidates side by side and draws the ride votes as one share bar', () => {
    render(<SaturdayRideView traces={TRACES} members={MEMBERS} activeRides={[RIDE]} votes={[vote('a', 't1'), vote('b', 't1'), vote('c', 't2')]} />);
    const table = screen.getByRole('table', { name: 'Comparaison des parcours proposés' });
    expect(within(table).getByRole('rowheader', { name: 'Boucle de Perwez' })).toBeInTheDocument();
    expect(within(table).getByText('Le plus court')).toBeInTheDocument();
    expect(within(table).getByText('Le plus vallonné')).toBeInTheDocument();
    expect(within(table).getByText('Nord')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Votes : Boucle de Perwez 2 (67 %), Vers Hannut 1 (33 %)' })).toBeInTheDocument();
  });

  it('puts a share bar with its reading under each candidate', () => {
    render(<SaturdayRideView traces={TRACES} members={MEMBERS} activeRides={[RIDE]} votes={[vote('a', 't1'), vote('b', 't1'), vote('c', 't2')]} />);
    const bar = screen.getByRole('progressbar', { name: 'Part des votes pour « Boucle de Perwez »' });
    expect(bar).toHaveAttribute('aria-valuetext', '2 votes sur 3 (67 %)');
  });

  it('stamps the member’s own vote', () => {
    render(<SaturdayRideView traces={TRACES} members={MEMBERS} activeRides={[RIDE]} votes={[vote('m1', 't2')]} />);
    const voted = screen.getByRole('button', { name: 'Voté' });
    expect(voted.querySelector('.stamp-in')).not.toBeNull();
    expect(voted).toBeDisabled();
  });

  it('invites the first vote when nobody voted yet', () => {
    render(<SaturdayRideView traces={TRACES} members={MEMBERS} activeRides={[RIDE]} votes={[]} />);
    expect(screen.getByText('Aucun vote pour l’instant : soyez le premier à choisir.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Votes : aucun' })).toBeInTheDocument();
  });

  it('shows read-only comparison, tallies, and login CTA to guests when a vote is open', () => {
    authState.user = null;
    authState.isAuthenticated = false;
    try {
      render(
        <SaturdayRideView
          traces={TRACES}
          activeRides={[{ ...RIDE, date: '2026-12-12' }]}
          votes={[vote('', 't1')]}
        />
      );
      expect(screen.getByRole('heading', { level: 2, name: /Samedi 12 décembre/i })).toBeInTheDocument();
      expect(screen.getByRole('table', { name: 'Comparaison des parcours proposés' })).toBeInTheDocument();
      expect(screen.getAllByRole('link', { name: 'Se connecter pour voter' })[0]).toHaveAttribute(
        'href',
        '/login?redirect=%2Fsaturday-ride'
      );
      expect(screen.queryByRole('button', { name: 'Voter' })).toBeNull();
    } finally {
      authState.user = { id: 'm1' };
      authState.isAuthenticated = true;
    }
  });

  it('shows a deactivated empty state when the feature is turned off in settings', () => {
    render(<SaturdayRideView traces={[]} activeRides={[]} votes={[]} enabled={false} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Vote de parcours désactivé' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Voir le sondage du week-end' })).toHaveAttribute('href', '/sondage');
  });

  it('renders a synthetic alternative card alongside the linked trace', () => {
    const altTrace = trace('event_alt_1', 'Parcours court 55 km', 55);
    render(
      <SaturdayRideView
        traces={[TRACES[0], altTrace]}
        activeRides={[{ id: 'event_ride_1', date: '2026-12-12', status: 'Voting', candidateTraceIds: ['t1', 'event_alt_1'] }]}
        votes={[]}
        candidateMeta={{
          t1: { traceId: 't1', origin: 'principal', badgeLabel: 'Parcours principal' },
          event_alt_1: { traceId: 'event_alt_1', origin: 'alternative', badgeLabel: 'Alternative', isSynthetic: true },
        }}
      />
    );
    expect(screen.getByRole('heading', { level: 3, name: 'Parcours court 55 km' })).toBeInTheDocument();
    expect(screen.getByText('55')).toBeInTheDocument();
  });
});
