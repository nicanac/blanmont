import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import * as importCsvRoute from '@/app/api/admin/import-csv/route';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as firebaseRoot from '@/app/lib/firebase';

const tick = (memberId: string, name: string) => ({ memberId, name, group: 'A', markedAt: '2026-12-05T12:00:00Z' });

describe('POST /api/admin/import-csv keeps the riders the weekend poll pre-checked', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.stubEnv('LEADERBOARD_SHEET_CSV_URL', 'https://docs.google.com/spreadsheets/d/example-sheet-id/export?format=csv&gid=0');
    vi.spyOn(adminAccessModule, 'verifySectionRequest').mockResolvedValue({
      authorized: true,
      user: { id: 'adm', name: 'Admin', email: 'a@club.be', isAdmin: true },
    } as any);
  });

  it('clears the ride down to them, adds the sheet riders, and leaves their Carré Vert alone', async () => {
    // The sheet lists Julien only; Ana was pre-checked from the poll, an admin removed Bob since.
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () => ['groupe,prénom,Nom,∑,05/12', 'A,Julien,Cycliste,1,1'].join('\n'),
    } as any);
    vi.spyOn(firebaseRoot, 'getCalendarEvents').mockResolvedValue([{ id: 'ev-sat', isoDate: '2026-12-05' } as any]);
    vi.spyOn(firebaseRoot, 'getLeaderboardEntries').mockResolvedValue([
      { id: 'lb-julien', name: 'Julien Cycliste', group: 'A', rides: 1, dates: ['05/12/2026'] } as any,
      { id: 'lb-ana', name: 'Ana Velo', group: 'A', rides: 1, dates: ['05/12/2026'] } as any,
      { id: 'lb-bob', name: 'Bob Sprint', group: 'A', rides: 1, dates: ['05/12/2026'] } as any,
    ]);
    vi.spyOn(firebaseRoot, 'getAllAttendance').mockResolvedValue([
      {
        eventId: 'ev-sat',
        isoDate: '2026-12-05',
        members: { 'lb-ana': tick('lb-ana', 'Ana Velo') },
        pollPrefill: { at: 'x', memberIds: { 'lb-ana': true, 'lb-bob': true } },
      },
    ]);
    const setAttendance = vi.spyOn(firebaseRoot, 'setEventAttendance').mockResolvedValue({ success: true } as any);
    const updateLeaderboard = vi.spyOn(firebaseRoot, 'updateLeaderboardEntry').mockResolvedValue({ success: true } as any);

    expect((importCsvRoute as Record<string, unknown>).GET).toBeUndefined();
    const res = await importCsvRoute.POST(
      new NextRequest('http://localhost:3000/api/admin/import-csv', { method: 'POST' })
    );
    expect(res.status).toBe(200);

    const [clearCall, writeCall] = setAttendance.mock.calls;
    expect(Object.keys(clearCall[2])).toEqual(['lb-ana']);
    expect(Object.keys(writeCall[2]).sort()).toEqual(['lb-ana', 'lb-julien']);

    const updates = new Map(updateLeaderboard.mock.calls.map(([id, data]) => [id, data]));
    expect(updates.has('lb-ana')).toBe(false);
    expect(updates.get('lb-bob')).toEqual({ dates: [], rides: 0 });
  });
});
