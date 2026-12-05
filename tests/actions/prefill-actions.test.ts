import { describe, it, expect, vi, beforeEach } from 'vitest';
import { previewPrefillAction, savePrefillAction } from '@/app/admin/events/prefill/actions';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as adminModule from '@/app/lib/firebase/admin';

vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

const PERIODS = { from: '2027-01-01', to: '2027-01-10', refFrom: '2026-10-01', refTo: '2026-11-30' };

const ride = (isoDate: string, departure: string, extra: Record<string, string> = {}) => ({
  isoDate,
  departure,
  location: 'Club Blanmont',
  address: 'Place de Féchère',
  distances: '60-90',
  group: 'Blanmont',
  remarks: '',
  alternative: '',
  gpxUrl: 'https://example.com/old-trace',
  ...extra,
});

/** Fake RTDB: `calendar-events` holds `stored`; every push().set() is recorded in `written`. */
function mockDatabase(stored: Record<string, unknown>) {
  const written: Record<string, unknown>[] = [];
  const ref = vi.fn(() => ({
    once: vi.fn().mockResolvedValue({ val: () => stored }),
    push: vi.fn(() => ({ set: vi.fn(async (value: Record<string, unknown>) => void written.push(value)) })),
  }));
  vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref } as never);
  return { written, ref };
}

const OCT_NOV = {
  a: ride('2026-10-03', '13h00'),
  b: ride('2026-10-10', '13h00'),
  c: ride('2026-10-04', '9h00'),
  d: ride('2026-11-01', '9h00'),
};

describe('calendar prefill actions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({ id: 'admin-1', isAdmin: true } as never);
  });

  describe('previewPrefillAction', () => {
    it('requires the events section', async () => {
      vi.mocked(adminAccessModule.requireSectionAccess).mockRejectedValue(new Error('Accès refusé.'));
      await expect(previewPrefillAction(PERIODS)).rejects.toThrow('Accès refusé.');
    });

    it('refuses invalid periods before reading the database', async () => {
      const { ref } = mockDatabase({});
      const res = await previewPrefillAction({ ...PERIODS, from: '2027-02-30' });
      expect(res.success).toBe(false);
      expect(res.message).toMatch(/invalides/);
      expect(ref).not.toHaveBeenCalled();
    });

    it('proposes every Saturday and Sunday of the period from the reference models, without traces', async () => {
      mockDatabase(OCT_NOV);
      const res = await previewPrefillAction(PERIODS);
      expect(res.success).toBe(true);
      expect(res.referenceCount).toBe(4);
      expect(res.saturday?.departure).toBe('13h00');
      expect(res.sunday?.departure).toBe('9h00');
      expect(res.rides?.map((r) => r.isoDate)).toEqual([
        '2027-01-02',
        '2027-01-03',
        '2027-01-09',
        '2027-01-10',
      ]);
      expect(res.rides?.[0]).not.toHaveProperty('gpxUrl');
    });

    it('leaves dates that already have a ride alone', async () => {
      mockDatabase({ ...OCT_NOV, x: ride('2027-01-02', '14h00') });
      const res = await previewPrefillAction(PERIODS);
      expect(res.skipped).toEqual(['2027-01-02']);
      expect(res.rides?.map((r) => r.isoDate)).not.toContain('2027-01-02');
    });

    it('fails clearly when the reference has no Sunday', async () => {
      mockDatabase({ a: ride('2026-10-03', '13h00') });
      const res = await previewPrefillAction(PERIODS);
      expect(res.success).toBe(false);
      expect(res.message).toMatch(/samedi et un dimanche/);
    });

    it('says so when everything is already filled', async () => {
      mockDatabase({ ...OCT_NOV, s1: ride('2027-01-02', '13h00'), s2: ride('2027-01-03', '9h00'), s3: ride('2027-01-09', '13h00'), s4: ride('2027-01-10', '9h00') });
      const res = await previewPrefillAction(PERIODS);
      expect(res.success).toBe(false);
      expect(res.message).toMatch(/rien à préremplir/);
    });
  });

  describe('savePrefillAction', () => {
    const proposed = (isoDate: string) => ({
      isoDate,
      departure: '13h00',
      location: 'Club Blanmont',
      address: 'Place de Féchère',
      distances: '60-90',
      group: '',
      remarks: '',
      alternative: '',
    });

    it('requires the events section and rejects an empty or invalid list', async () => {
      mockDatabase({});
      expect((await savePrefillAction([])).success).toBe(false);
      expect((await savePrefillAction([proposed('2027-13-01')])).success).toBe(false);
      expect(adminAccessModule.requireSectionAccess).toHaveBeenCalledTimes(2);
    });

    it('writes each ride in the shape of POST /api/admin/events, group defaulting to Blanmont', async () => {
      const { written } = mockDatabase({});
      const res = await savePrefillAction([proposed('2027-01-02'), proposed('2027-01-09')]);
      expect(res).toMatchObject({ success: true, created: 2, skipped: [] });
      expect(written).toHaveLength(2);
      expect(written[0]).toMatchObject({
        isoDate: '2027-01-02',
        departure: '13h00',
        group: 'Blanmont',
        gpxUrl: '',
      });
      expect(typeof written[0].createdAt).toBe('string');
    });

    it('never overwrites a date that got a ride since the preview, nor writes a date twice', async () => {
      const { written } = mockDatabase({ x: ride('2027-01-02', '14h00') });
      const res = await savePrefillAction([proposed('2027-01-02'), proposed('2027-01-03'), proposed('2027-01-03')]);
      expect(res.success).toBe(true);
      expect(res.created).toBe(1);
      expect(res.skipped).toEqual(['2027-01-02', '2027-01-03']);
      expect(written.map((w) => w.isoDate)).toEqual(['2027-01-03']);
    });

    it('writes nothing when every date is taken', async () => {
      const { written } = mockDatabase({ x: ride('2027-01-02', '14h00') });
      const res = await savePrefillAction([proposed('2027-01-02')]);
      expect(res.success).toBe(false);
      expect(written).toHaveLength(0);
    });
  });
});
