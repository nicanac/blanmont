/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getRideKudosAction, submitRideKudosAction } = vi.hoisted(() => ({
  getRideKudosAction: vi.fn(),
  submitRideKudosAction: vi.fn(),
}));
vi.mock('@/app/actions/ride-kudos', () => ({ getRideKudosAction, submitRideKudosAction }));
vi.mock('sonner', () => ({ toast: { success: vi.fn() } }));

import RideKudos from '@/app/calendrier/RideKudos';

const riders = [{ memberId: 'm-bob', name: 'Bob', group: 'B' }];
const result = {
  voters: 2,
  winners: [
    {
      memberId: 'm-bob',
      name: 'Bob',
      votes: 2,
      reasons: [{ id: 'relais' as const, label: 'A pris les relais', count: 2 }],
      notes: ['Une locomotive'],
    },
  ],
};

describe('RideKudos (calendar drawer)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('offers the vote to a rider who has not voted', async () => {
    getRideKudosAction.mockResolvedValue({ open: true, ballot: { riders, mine: null }, result: null });
    render(<RideKudos eventId="e1" />);
    expect(await screen.findByRole('button', { name: 'Voter' })).toBeInTheDocument();
    expect(getRideKudosAction).toHaveBeenCalledWith('e1');
  });

  it('shows the count after the vote, and lets the member change it', async () => {
    getRideKudosAction.mockResolvedValue({
      open: true,
      ballot: { riders, mine: { nomineeId: 'm-bob', reasons: [] } },
      result,
    });
    render(<RideKudos eventId="e1" />);
    expect(await screen.findByRole('heading', { name: 'Bob' })).toBeInTheDocument();
    expect(screen.getByText('2 votes')).toBeInTheDocument();
    expect(screen.getByText('A pris les relais')).toBeInTheDocument();
    expect(screen.getByText(/Une locomotive/)).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Changer mon vote' }));
    expect(screen.getByRole('radio', { name: /Bob/ })).toBeChecked();
  });

  it('renders nothing when there is neither a vote to cast nor a count', async () => {
    getRideKudosAction.mockResolvedValue({ open: false, ballot: null, result: null });
    const { container } = render(<RideKudos eventId="e1" />);
    await vi.waitFor(() => expect(container.querySelector('.animate-pulse')).toBeNull());
    expect(container).toBeEmptyDOMElement();
  });
});
