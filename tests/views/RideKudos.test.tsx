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
    getRideKudosAction.mockResolvedValue({ open: true, ballot: { riders, mine: null }, result: null, rider: true });
    render(<RideKudos eventId="e1" />);
    expect(await screen.findByRole('button', { name: 'Voter' })).toBeInTheDocument();
    expect(getRideKudosAction).toHaveBeenCalledWith('e1');
  });

  it('shows the count after the vote, and lets the member change it', async () => {
    getRideKudosAction.mockResolvedValue({
      open: true,
      ballot: { riders, mine: { nomineeId: 'm-bob', reasons: [] } },
      result,
      rider: true,
    });
    render(<RideKudos eventId="e1" />);
    expect(await screen.findByRole('heading', { name: 'Bob' })).toBeInTheDocument();
    expect(screen.getByText('2 votes')).toBeInTheDocument();
    expect(screen.getByText('A pris les relais')).toBeInTheDocument();
    expect(screen.getByText(/Une locomotive/)).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Changer mon vote' }));
    expect(screen.getByRole('radio', { name: /Bob/ })).toBeChecked();
  });

  it("shows the rider of the day's photo, and the initials without one", async () => {
    const photo = 'https://res.cloudinary.com/demo/image/upload/v1/members/bob.jpg';
    getRideKudosAction.mockResolvedValue({
      open: false,
      ballot: null,
      result: { ...result, winners: [{ ...result.winners[0], photoUrl: photo }] },
      rider: true,
    });
    const { unmount } = render(<RideKudos eventId="e1" />);
    const img = await screen.findByRole('img', { name: 'Bob' });
    expect(img.getAttribute('src')).toContain('members/bob.jpg');
    unmount();

    getRideKudosAction.mockResolvedValue({ open: false, ballot: null, result, rider: true });
    render(<RideKudos eventId="e1" />);
    expect(await screen.findByRole('heading', { name: 'Bob' })).toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Bob' })).not.toBeInTheDocument();
  });

  it('tells a member the ride does not list why there is no ballot, during the vote', async () => {
    getRideKudosAction.mockResolvedValue({ open: true, ballot: null, result: null, rider: false });
    render(<RideKudos eventId="e1" />);
    expect(await screen.findByRole('heading', { name: 'Coureur du jour' })).toBeInTheDocument();
    expect(screen.getByText(/réservé aux coureurs de la sortie/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Voter' })).toBeNull();
  });

  it('says nothing more to a rider who rode alone (no one to name)', async () => {
    getRideKudosAction.mockResolvedValue({ open: true, ballot: null, result: null, rider: true });
    const { container } = render(<RideKudos eventId="e1" />);
    await vi.waitFor(() => expect(container.querySelector('.animate-pulse')).toBeNull());
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when there is neither a vote to cast nor a count', async () => {
    getRideKudosAction.mockResolvedValue({ open: false, ballot: null, result: null, rider: false });
    const { container } = render(<RideKudos eventId="e1" />);
    await vi.waitFor(() => expect(container.querySelector('.animate-pulse')).toBeNull());
    expect(container).toBeEmptyDOMElement();
  });
});
