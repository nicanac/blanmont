import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GET as getSyncLeaderboard, POST as postSyncLeaderboard } from '@/app/api/cron/sync-leaderboard/route';
import * as firebaseRoot from '@/app/lib/firebase';

describe('Synchronization Cron Endpoints', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv(
      'LEADERBOARD_SHEET_CSV_URL',
      'https://docs.google.com/spreadsheets/d/example-sheet-id/export?format=csv&gid=0'
    );
  });

  describe('GET & POST /api/cron/sync-leaderboard', () => {
    it('returns 500 without fetching when LEADERBOARD_SHEET_CSV_URL is missing', async () => {
      vi.stubEnv('LEADERBOARD_SHEET_CSV_URL', '');
      global.fetch = vi.fn();

      const res = await getSyncLeaderboard();
      expect(res.status).toBe(500);
      expect((await res.json()).error).toContain('LEADERBOARD_SHEET_CSV_URL');
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('rejects requests without the cron bearer token when CRON_SECRET is set', async () => {
      vi.stubEnv('CRON_SECRET', 'example_cron_secret_for_tests_only');
      global.fetch = vi.fn();

      const res = await getSyncLeaderboard(new Request('http://localhost:3000/api/cron/sync-leaderboard'));
      expect(res.status).toBe(401);
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('returns 500 when Google Sheet CSV fetch fails', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
      } as any);

      const res = await getSyncLeaderboard();
      expect(res.status).toBe(500);
      const data = await res.json();
      expect(data.error).toContain('Failed to fetch CSV');
    });

    it('returns 400 when CSV content is empty or invalid', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: async () => 'SingleHeaderLineOnly\n',
      } as any);

      const res = await getSyncLeaderboard();
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/CSV file is empty or invalid/);
    });

    it('processes CSV rows, updates attendance and leaderboard carres, and returns 200', async () => {
      const mockCsv = [
        'groupe,prénom,Nom,∑,16/05,23/05',
        'A,Julien,Cycliste,2,1,2',
      ].join('\n');

      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: async () => mockCsv,
      } as any);

      vi.spyOn(firebaseRoot, 'getCalendarEvents').mockResolvedValue([
        {
          id: 'ev-16mai',
          isoDate: '2026-05-16',
          location: 'Blanmont',
        } as any,
      ]);

      vi.spyOn(firebaseRoot, 'getLeaderboardEntries').mockResolvedValue([
        {
          id: 'lb-1',
          name: 'Julien Cycliste',
          group: 'A',
          rides: 1,
          dates: ['16/05/2026'],
        } as any,
      ]);

      vi.spyOn(firebaseRoot, 'getAllAttendance').mockResolvedValue([]);
      vi.spyOn(firebaseRoot, 'setEventAttendance').mockResolvedValue({ success: true } as any);
      vi.spyOn(firebaseRoot, 'updateLeaderboardEntry').mockResolvedValue({ success: true } as any);
      vi.spyOn(firebaseRoot, 'createCalendarEvent').mockResolvedValue({ success: true, id: 'ev-23mai' } as any);

      const res = await getSyncLeaderboard();
      expect(res.status).toBe(200);

      const data = await res.json();
      expect(data.success).toBe(true);
      expect(data.message).toContain('Firebase leaderboard sync complete');
      expect(data.stats).toBeDefined();

      // Also verify POST handler delegates to GET
      const postRes = await postSyncLeaderboard();
      expect(postRes.status).toBe(200);
    });

    it('keeps the riders the weekend poll pre-checked: ticked on the ride and in their Carré Vert (the ride shows them after the sync)', async () => {
      // The sheet only lists Julien on Saturday 05/12. Ana and Bob were pre-checked from the poll in the app.
      global.fetch = vi.fn().mockResolvedValue({
        ok: true,
        text: async () => ['groupe,prénom,Nom,∑,05/12', 'A,Julien,Cycliste,1,1'].join('\n'),
      } as any);
      const tick = (memberId: string, name: string) => ({ memberId, name, group: 'A', markedAt: '2026-12-05T12:00:00Z' });

      vi.spyOn(firebaseRoot, 'getCalendarEvents').mockResolvedValue([
        { id: 'ev-sat', isoDate: '2026-12-05', location: 'Blanmont' } as any,
      ]);
      vi.spyOn(firebaseRoot, 'getLeaderboardEntries').mockResolvedValue([
        { id: 'lb-julien', name: 'Julien Cycliste', group: 'A', rides: 1, dates: ['05/12/2026'] } as any,
        { id: 'lb-ana', name: 'Ana Velo', group: 'A', rides: 1, dates: ['05/12/2026'] } as any,
        { id: 'lb-bob', name: 'Bob Sprint', group: 'A', rides: 1, dates: ['05/12/2026'] } as any,
      ]);
      vi.spyOn(firebaseRoot, 'getAllAttendance').mockResolvedValue([
        {
          eventId: 'ev-sat',
          isoDate: '2026-12-05',
          // Ana is still ticked; an admin removed Bob (his id stays on the marker so the poll never re-ticks him).
          members: { 'lb-ana': tick('lb-ana', 'Ana Velo') },
          pollPrefill: { at: '2026-12-05T12:00:00Z', memberIds: { 'lb-ana': true, 'lb-bob': true } },
        },
      ]);
      const setAttendance = vi.spyOn(firebaseRoot, 'setEventAttendance').mockResolvedValue({ success: true } as any);
      const updateLeaderboard = vi.spyOn(firebaseRoot, 'updateLeaderboardEntry').mockResolvedValue({ success: true } as any);

      const res = await getSyncLeaderboard();
      expect(res.status).toBe(200);

      // The ride is cleared down to the pre-checked rider, then written with the sheet's rider added.
      const [clearCall, writeCall] = setAttendance.mock.calls;
      expect(Object.keys(clearCall[2])).toEqual(['lb-ana']);
      expect(writeCall[0]).toBe('ev-sat');
      expect(Object.keys(writeCall[2]).sort()).toEqual(['lb-ana', 'lb-julien']);

      // Ana keeps her Carré Vert (never cleared). Bob, removed by an admin, loses his: the day is no longer his.
      const updates = new Map(updateLeaderboard.mock.calls.map(([id, data]) => [id, data]));
      expect(updates.has('lb-ana')).toBe(false);
      expect(updates.get('lb-bob')).toEqual({ dates: [], rides: 0 });
    });
  });
});
