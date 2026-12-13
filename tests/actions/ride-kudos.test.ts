import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  getCalendarEvents: vi.fn(),
  getRideKudos: vi.fn(),
  setRideKudosVote: vi.fn(),
  getRideReviewSettings: vi.fn(),
  loadRideRiders: vi.fn(),
  recordActivity: vi.fn(),
  revalidatePath: vi.fn(),
  getBrusselsTodayIso: vi.fn(),
}));

vi.mock('@/app/lib/auth/session', () => ({ getSessionUser: mocks.getSessionUser }));
vi.mock('@/app/lib/firebase/calendar', () => ({ getCalendarEvents: mocks.getCalendarEvents }));
vi.mock('@/app/lib/firebase/ride-kudos', () => ({
  getRideKudos: mocks.getRideKudos,
  setRideKudosVote: mocks.setRideKudosVote,
}));
vi.mock('@/app/lib/firebase/ride-review-settings', () => ({
  getRideReviewSettings: mocks.getRideReviewSettings,
}));
vi.mock('@/app/lib/ride-kudos-loader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/ride-kudos-loader')>()),
  loadRideRiders: mocks.loadRideRiders,
}));
vi.mock('@/app/lib/logging/activityLogger', () => ({ recordActivity: mocks.recordActivity }));
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock('@/app/utils/date', () => ({ getBrusselsTodayIso: mocks.getBrusselsTodayIso }));

import { getRideKudosAction, submitRideKudosAction } from '@/app/actions/ride-kudos';

const ana = { id: 'm-ana', name: 'Ana', email: null, role: [] };
const ride = { id: 'e1', isoDate: '2026-12-05', location: 'Blanmont' };
const riders = [
  { memberId: 'm-ana', name: 'Ana', group: 'A' },
  { memberId: 'm-bob', name: 'Bob', group: 'B' },
];

describe('rider-of-the-day actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mocks.getSessionUser.mockResolvedValue(ana);
    mocks.getCalendarEvents.mockResolvedValue([ride]);
    mocks.getRideReviewSettings.mockResolvedValue({ closeWeekday: 4 });
    // Monday after the Saturday ride: the window is open (it closes on Thursday).
    mocks.getBrusselsTodayIso.mockReturnValue('2026-12-07');
    mocks.loadRideRiders.mockResolvedValue(riders);
    mocks.getRideKudos.mockResolvedValue([]);
    mocks.recordActivity.mockResolvedValue('log');
    mocks.setRideKudosVote.mockImplementation(async (_e: string, v: object) => ({
      ...v,
      createdAt: '2026-12-07T10:00:00Z',
    }));
  });

  describe('getRideKudosAction', () => {
    it('is closed and empty for a visitor or an unknown ride', async () => {
      mocks.getSessionUser.mockResolvedValueOnce(null);
      expect(await getRideKudosAction('e1')).toEqual({ open: false, ballot: null, result: null, rider: false });
      expect(await getRideKudosAction('nope')).toEqual({ open: false, ballot: null, result: null, rider: false });
      expect(mocks.loadRideRiders).not.toHaveBeenCalled();
    });

    it('gives a rider their ballot while the window is open', async () => {
      const view = await getRideKudosAction('e1');
      expect(view).toEqual({ open: true, ballot: { riders: [riders[1]], mine: null }, result: null, rider: true });
    });

    it('closes the ballot after the closing weekday', async () => {
      mocks.getBrusselsTodayIso.mockReturnValue('2026-12-11');
      expect((await getRideKudosAction('e1')).ballot).toBeNull();
    });

    it('falls back to closed when a read fails', async () => {
      mocks.loadRideRiders.mockRejectedValue(new Error('down'));
      expect(await getRideKudosAction('e1')).toEqual({ open: false, ballot: null, result: null, rider: false });
    });
  });

  describe('submitRideKudosAction', () => {
    it('saves a rider’s vote for another rider and returns the count', async () => {
      const result = await submitRideKudosAction({
        eventId: 'e1',
        nomineeId: 'm-bob',
        reasons: ['relais'],
        note: ' Merci ',
      });
      expect(mocks.setRideKudosVote).toHaveBeenCalledWith('e1', {
        voterId: 'm-ana',
        nomineeId: 'm-bob',
        nomineeName: 'Bob',
        reasons: ['relais'],
        note: 'Merci',
      });
      expect(result).toMatchObject({
        ok: true,
        updated: false,
        view: { ballot: { mine: { nomineeId: 'm-bob' } }, result: { voters: 1 } },
      });
      expect(mocks.recordActivity).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'participation:ride_kudos_voted' })
      );
    });

    it('says when it replaces an earlier vote', async () => {
      mocks.getRideKudos.mockResolvedValue([
        { voterId: 'm-ana', nomineeId: 'm-bob', nomineeName: 'Bob', reasons: [], createdAt: 'x' },
      ]);
      const result = await submitRideKudosAction({ eventId: 'e1', nomineeId: 'm-bob' });
      expect(result).toMatchObject({ ok: true, updated: true, view: { result: { voters: 1 } } });
    });

    it.each([
      ['a visitor', () => mocks.getSessionUser.mockResolvedValue(null), { nomineeId: 'm-bob' }, /Connectez-vous/],
      ['a vote for oneself', () => undefined, { nomineeId: 'm-ana' }, /autre coureur/],
      ['an unknown reason', () => undefined, { nomineeId: 'm-bob', reasons: ['x'] }, /./],
      ['a closed vote', () => mocks.getBrusselsTodayIso.mockReturnValue('2026-12-11'), { nomineeId: 'm-bob' }, /clos/],
      [
        'a member who did not ride',
        () => mocks.loadRideRiders.mockResolvedValue([riders[1], { memberId: 'm-zoe', name: 'Zoé', group: '' }]),
        { nomineeId: 'm-bob' },
        /Seuls les coureurs/,
      ],
      ['a nominee who did not ride', () => undefined, { nomineeId: 'm-zoe' }, /n’a pas roulé/],
      ['an unknown ride', () => mocks.getCalendarEvents.mockResolvedValue([]), { nomineeId: 'm-bob' }, /n’existe plus/],
    ])('refuses %s without writing', async (_name, arrange, input, message) => {
      arrange();
      const result = await submitRideKudosAction({ eventId: 'e1', ...(input as { nomineeId: string }) });
      expect(result.ok).toBe(false);
      expect(result.ok === false && result.message).toMatch(message);
      expect(mocks.setRideKudosVote).not.toHaveBeenCalled();
    });

    it('answers an error, not a throw, when the write fails', async () => {
      mocks.setRideKudosVote.mockRejectedValue(new Error('down'));
      expect(await submitRideKudosAction({ eventId: 'e1', nomineeId: 'm-bob' })).toEqual({
        ok: false,
        message: 'Votre vote n’a pas pu être enregistré.',
      });
    });
  });
});
