import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSessionUser = vi.fn();
const memberAnsweredPollForRide = vi.fn();

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));
vi.mock('@/app/lib/auth/session', () => ({
  getSessionUser: (...args: unknown[]) => getSessionUser(...args),
}));
vi.mock('@/app/lib/auth/admin-access', () => ({
  canAccessSection: vi.fn(),
  requireSectionAccess: vi.fn(),
}));
vi.mock('@/app/lib/firebase/polls', () => ({
  submitPollResponse: vi.fn(),
  deletePollResponse: vi.fn(),
  createWeekendPoll: vi.fn(),
  updateWeekendPoll: vi.fn(),
  deleteWeekendPoll: vi.fn(),
}));
vi.mock('@/app/lib/sondage-helpers', () => ({ getSaturdaySortieDetails: vi.fn() }));
vi.mock('@/app/lib/sondage-automation', () => ({ autoCreateUpcomingWeekendPoll: vi.fn() }));
vi.mock('@/app/lib/logging/activityLogger', () => ({ recordActivity: vi.fn() }));
vi.mock('@/app/lib/poll-attendance-loader', () => ({
  memberAnsweredPollForRide: (...args: unknown[]) => memberAnsweredPollForRide(...args),
}));

import { hasAnsweredPollForRideAction } from '@/app/actions/polls';

describe('hasAnsweredPollForRideAction (calendar sheet: "J\'ai déjà voté")', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  it('is false for a visitor, without reading any poll', async () => {
    getSessionUser.mockResolvedValue(null);
    expect(await hasAnsweredPollForRideAction('2026-12-05')).toBe(false);
    expect(memberAnsweredPollForRide).not.toHaveBeenCalled();
  });

  it('asks about the session member only, never a member sent by the browser', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-julie' });
    memberAnsweredPollForRide.mockResolvedValue(true);
    expect(await hasAnsweredPollForRideAction('2026-12-05')).toBe(true);
    expect(memberAnsweredPollForRide).toHaveBeenCalledWith('m-julie', '2026-12-05');
  });

  it('falls back to false when the poll cannot be read', async () => {
    getSessionUser.mockResolvedValue({ id: 'm-julie' });
    memberAnsweredPollForRide.mockRejectedValue(new Error('RTDB down'));
    expect(await hasAnsweredPollForRideAction('2026-12-05')).toBe(false);
  });
});
