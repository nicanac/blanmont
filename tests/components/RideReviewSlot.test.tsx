/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/app/components/home/RideReviewStrip', () => ({
  default: ({ requests, lead }: { requests: { eventId: string }[]; lead?: React.ReactNode }) => (
    <div>
      {lead}
      <p>strip {requests.length}</p>
    </div>
  ),
}));
vi.mock('@/app/components/ui/MemberAvatar', () => ({
  MemberAvatar: ({ name }: { name: string }) => <span>avatar {name}</span>,
}));
vi.mock('@/app/components/home/RideFeedbackStrip', () => ({
  default: ({ ride }: { ride: { eventId: string } }) => <p>feedback {ride.eventId}</p>,
}));

import { rideReviewSlot } from '@/app/components/home/RideReviewSlot';

const feedback = { eventId: 'e-sat', isoDate: '2026-12-12', location: 'B', traces: [] };
const pending = [{ eventId: 'e-sat', isoDate: '2026-12-12', location: 'B', traces: [] }];

describe('rideReviewSlot', () => {
  it('asks the questions left first', () => {
    render(<>{rideReviewSlot({ pending, feedback })}</>);
    expect(screen.getByText('strip 1')).toBeInTheDocument();
  });

  it('shows what the riders said once nothing is left', () => {
    render(<>{rideReviewSlot({ pending: [], feedback })}</>);
    expect(screen.getByText('feedback e-sat')).toBeInTheDocument();
  });

  it('shows the rider of the day above the trace questions once the member voted', () => {
    const voted = {
      ...feedback,
      riderOfTheDay: {
        voters: 1,
        winners: [{ memberId: 'm-seb', name: 'Sébastien Baeyens', votes: 1, reasons: [], notes: [] }],
      },
    };
    render(<>{rideReviewSlot({ pending, feedback: voted })}</>);
    expect(screen.getByText('Sébastien Baeyens')).toBeInTheDocument();
    expect(screen.getByText(/Coureur du jour · samedi 12 décembre/)).toBeInTheDocument();
    expect(screen.getByText('strip 1')).toBeInTheDocument();
  });

  it('is empty without either', () => {
    expect(rideReviewSlot({ pending: [], feedback: null })).toBeNull();
  });
});
