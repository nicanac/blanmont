/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { RideFeedbackSummary } from '@/app/lib/ride-review';

vi.mock('next/link', () => ({
  default: ({ children, href, ...props }: { children: React.ReactNode; href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));
vi.mock('@/app/context/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/app/components/ride-kudos/RideKudosForm', () => ({
  RideKudosForm: ({ ballot }: { ballot: { riders: { name: string }[] } }) => (
    <p>form {ballot.riders.map((r) => r.name).join(',')}</p>
  ),
}));

import RideFeedbackStrip from '@/app/components/home/RideFeedbackStrip';

const one: RideFeedbackSummary = {
  eventId: 'e1',
  isoDate: '2026-12-05',
  location: 'Blanmont',
  traces: [
    {
      traceId: 't1',
      name: 'Boucle de la Hesbaye',
      count: 3,
      average: 4.3,
      comments: [{ rating: 5, text: 'Superbe parcours', author: 'Ana' }],
    },
  ],
};

describe('RideFeedbackStrip', () => {
  it('shows the mean, the count and the comment of a single trace', () => {
    render(<RideFeedbackStrip ride={one} />);
    expect(screen.getByText(/sortie du samedi 5 décembre/i)).toBeTruthy();
    expect(screen.getByText('4,3')).toBeTruthy();
    expect(screen.getByText('3 avis')).toBeTruthy();
    expect(screen.getByText(/Superbe parcours/)).toBeTruthy();
    expect(screen.getByText('Ana')).toBeTruthy();
    const links = screen.getAllByRole('link').map((l) => l.getAttribute('href'));
    expect(links).toEqual(['/traces/t1', '/traces/t1']);
  });

  it('shows one comment, then up to five behind « Voir plus d’avis », then the trace link', () => {
    const six: RideFeedbackSummary = {
      ...one,
      traces: [
        {
          ...one.traces[0],
          comments: Array.from({ length: 5 }, (_, i) => ({
            rating: 5,
            text: `Avis ${i + 1}`,
            author: `Rider ${i + 1}`,
          })),
        },
      ],
    };
    const { container } = render(<RideFeedbackStrip ride={six} />);
    const details = container.querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(screen.getByText(/Voir plus d’avis/)).toBeTruthy();
    // Four extra comments sit inside the disclosure, the first stays outside it.
    expect(within(details).getAllByRole('listitem')).toHaveLength(4);
    expect(within(details).queryByText(/Avis 1/)).toBeNull();
    // The trace link closes the expanded list.
    expect(within(details).getByText(/Tous les avis/)).toBeTruthy();
  });

  it('has no disclosure for a single comment and links to the trace straight away', () => {
    const { container } = render(<RideFeedbackStrip ride={one} />);
    expect(container.querySelector('details')).toBeNull();
    expect(screen.getByText(/Tous les avis/)).toBeTruthy();
  });

  it('never shows the join-the-club call to action', () => {
    render(<RideFeedbackStrip ride={one} />);
    expect(screen.queryByText(/Rejoindre le club/)).toBeNull();
  });

  it('lists each trace of a multi-trace ride and names the trace under each comment', () => {
    const two: RideFeedbackSummary = {
      ...one,
      traces: [
        { ...one.traces[0], label: 'GR1' },
        {
          traceId: 't2',
          name: 'Vallée de la Dyle',
          label: 'GR2',
          count: 1,
          average: 5,
          comments: [{ rating: 5, text: 'Calme', author: 'Bob' }],
        },
      ],
    };
    render(<RideFeedbackStrip ride={two} />);
    const rows = within(screen.getAllByRole('list')[0]).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(screen.getByText(/Bob · Vallée de la Dyle/)).toBeTruthy();
    // Several traces: each name links to its own sheet, no single "all reviews" link.
    expect(screen.queryByText(/Tous les avis/)).toBeNull();
  });

  it('falls back to a neutral author for a comment without a name', () => {
    const anon = { ...one, traces: [{ ...one.traces[0], comments: [{ rating: 4, text: 'Bien' }] }] };
    render(<RideFeedbackStrip ride={anon} />);
    expect(screen.getByText('Un coureur')).toBeTruthy();
  });

  it('shows the rider of the day, ex æquo on a tie, and a ride with votes only', () => {
    const winner = (memberId: string, name: string) => ({
      memberId,
      name,
      votes: 2,
      reasons: [{ id: 'equipier' as const, label: 'Super équipier', count: 2 }],
      notes: [],
    });
    render(
      <RideFeedbackStrip
        ride={{
          ...one,
          traces: [],
          riderOfTheDay: { voters: 4, winners: [winner('m-ana', 'Ana'), winner('m-bob', 'Bob')] },
        }}
      />
    );
    expect(screen.getByText(/Coureurs du jour · ex æquo/)).toBeTruthy();
    expect(screen.getByText(/4 votants/)).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Ana' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Bob' })).toBeTruthy();
    expect(screen.queryByText('3 avis')).toBeNull();
  });

  describe('rider-of-the-day vote', () => {
    const riders = [{ memberId: 'm-seb', name: 'Sébastien', group: 'A' }];

    it('offers « Changer mon vote » to a member who voted, opening the form in place', () => {
      render(
        <RideFeedbackStrip
          ride={one}
          ballot={{ riders, mine: { nomineeId: 'm-seb', reasons: ['equipier'] } }}
        />
      );
      expect(screen.queryByText(/form/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Changer mon vote' }));
      expect(screen.getByText('form Sébastien')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
      expect(screen.queryByText(/form/)).toBeNull();
    });

    it('offers the vote to a rider who has not voted', () => {
      render(<RideFeedbackStrip ride={one} ballot={{ riders, mine: null }} />);
      fireEvent.click(screen.getByRole('button', { name: /Voter pour le coureur du jour/ }));
      expect(screen.getByText('form Sébastien')).toBeTruthy();
    });

    it('shows no button without a ballot (did not ride it)', () => {
      render(<RideFeedbackStrip ride={one} />);
      expect(screen.queryByRole('button', { name: /vote/i })).toBeNull();
    });
  });
});
