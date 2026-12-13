import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getEventAttendance, getMembers, getRideKudos, pollRespondentsForRide } = vi.hoisted(() => ({
  getEventAttendance: vi.fn(),
  getMembers: vi.fn(),
  getRideKudos: vi.fn(),
  pollRespondentsForRide: vi.fn(),
}));
vi.mock('@/app/lib/firebase/attendance', () => ({ getEventAttendance }));
vi.mock('@/app/lib/firebase/members', () => ({ getMembers }));
vi.mock('@/app/lib/firebase/ride-kudos', () => ({ getRideKudos }));
vi.mock('@/app/lib/poll-attendance-loader', () => ({ pollRespondentsForRide }));

import { loadRideKudosView, loadRideRiders, rideKudosView } from '@/app/lib/ride-kudos-loader';
import type { RideKudosVote } from '@/app/lib/ride-kudos';

const riders = [
  { memberId: 'm-ana', name: 'Ana', group: 'A' },
  { memberId: 'm-bob', name: 'Bob', group: 'B' },
];
const anaVotesBob: RideKudosVote = {
  voterId: 'm-ana',
  nomineeId: 'm-bob',
  nomineeName: 'Bob',
  reasons: [],
  createdAt: '2026-12-06T09:00:00Z',
};

describe('rideKudosView', () => {
  it('hides the count from a rider who has not voted yet', () => {
    const bobVotesAna = { ...anaVotesBob, voterId: 'm-bob', nomineeId: 'm-ana', nomineeName: 'Ana' };
    const view = rideKudosView('m-ana', riders, [bobVotesAna], true);
    expect(view.ballot?.mine).toBeNull();
    expect(view.result).toBeNull();
  });

  it('shows the count once the member voted', () => {
    const view = rideKudosView('m-ana', riders, [anaVotesBob], true);
    expect(view.rider).toBe(true);
    expect(view.ballot?.mine?.nomineeId).toBe('m-bob');
    expect(view.result?.winners[0].name).toBe('Bob');
  });

  it('shows the count to a member who did not ride, and to everyone once closed', () => {
    expect(rideKudosView('m-zoe', riders, [anaVotesBob], true)).toMatchObject({
      ballot: null,
      result: { voters: 1 },
      rider: false,
    });
    expect(rideKudosView('m-bob', riders, [anaVotesBob], false)).toMatchObject({
      open: false,
      ballot: null,
      result: { voters: 1 },
    });
  });
});

describe('loadRideRiders / loadRideKudosView', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getEventAttendance.mockResolvedValue({
      eventId: 'e1',
      members: { 'm-ana': { memberId: 'm-ana', name: 'Ana', group: 'A' } },
    });
    pollRespondentsForRide.mockResolvedValue([{ memberId: 'm-bob', name: 'Bob', group: 'B' }]);
    getRideKudos.mockResolvedValue([anaVotesBob]);
    getMembers.mockResolvedValue([]);
  });

  it('reads the check-in list and the poll of the ride', async () => {
    expect(await loadRideRiders({ id: 'e1', isoDate: '2026-12-05' })).toEqual(riders);
    expect(getEventAttendance).toHaveBeenCalledWith('e1');
    expect(pollRespondentsForRide).toHaveBeenCalledWith('2026-12-05');
  });

  it('counts a rider the sheet ticked under a /leaderboard id as the member, after the poll pre-check', async () => {
    getEventAttendance.mockResolvedValue({
      eventId: 'e1',
      members: {
        entry_7: { memberId: 'entry_7', name: 'Ana', group: 'A' },
        entry_8: { memberId: 'entry_8', name: 'Bob', group: 'B' },
      },
      pollPrefill: { at: 't', by: 'Capitaine', memberIds: {} },
    });
    getMembers.mockResolvedValue([
      { id: 'm-ana', name: 'Ana' },
      { id: 'm-bob', name: 'Bob' },
    ]);
    getRideKudos.mockResolvedValue([]);
    const view = await loadRideKudosView({ id: 'e1', isoDate: '2026-12-05' }, 'm-ana', true);
    expect(view.rider).toBe(true);
    expect(view.ballot?.riders).toEqual([riders[1]]);
  });

  it("gives the riders and the rider of the day the member's current photo", async () => {
    getMembers.mockResolvedValue([
      { id: 'm-ana', name: 'Ana', photoUrl: 'https://placehold.co/400x400' },
      { id: 'm-bob', name: 'Bob', photoUrl: 'https://res.cloudinary.com/x/bob.jpg' },
    ]);
    const view = await loadRideKudosView({ id: 'e1', isoDate: '2026-12-05' }, 'm-ana', true);
    expect(view.ballot?.riders).toEqual([{ ...riders[1], photoUrl: 'https://res.cloudinary.com/x/bob.jpg' }]);
    expect(view.result?.winners[0]).toMatchObject({ name: 'Bob', photoUrl: 'https://res.cloudinary.com/x/bob.jpg' });
    expect((await loadRideRiders({ id: 'e1', isoDate: '2026-12-05' }))[0]).not.toHaveProperty('photoUrl');
  });

  it("builds the member's view from the riders and the votes", async () => {
    const view = await loadRideKudosView({ id: 'e1', isoDate: '2026-12-05' }, 'm-ana', true);
    expect(view.ballot?.riders).toEqual([riders[1]]);
    expect(view.result?.voters).toBe(1);
    expect(getRideKudos).toHaveBeenCalledWith('e1');
  });
});
