import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  parsePdfForPreviewAction,
  saveImportedEventsAction,
  processPdf,
} from '@/app/admin/events/import/actions';
import * as adminAccessModule from '@/app/lib/auth/admin-access';
import * as adminModule from '@/app/lib/firebase/admin';
import * as eventTraceCatalog from '@/app/lib/event-trace-catalog';

// Mock next/cache
vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
}));

// mockPdf stands in for the PDF reader: it returns the text runs of each page.
const mockPdf = vi.hoisted(() => vi.fn());
vi.mock('@/app/lib/calendar-pdf', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/calendar-pdf')>()),
  readPdfTextItems: mockPdf,
}));

const run = (str: string, x: number, y: number, width = 20) => ({ str, x, y, width });
const header = [run('Lieu', 259, 552, 7), run('Distances', 292, 552, 15), run('Départ', 319, 552, 10), run('Adresse du rendez-vous', 378, 552, 40)];
/** One table row: date, ride name, place, distances, departure, meeting point. */
const row = (y: number, date: string, name: string, place: string, distances: string, departure: string, address: string) => [
  run(date, 153, y, 22),
  run(name, 200, y, 20),
  run(place, 255, y, 15),
  run(distances, 294, y, 11),
  run(departure, 321, y, 8),
  run(address, 390, y, 17),
];

describe('PDF Calendar Ingestion Actions', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('parsePdfForPreviewAction', () => {
    it('requires admin session and returns error when file is missing', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      const formData = new FormData();
      const result = await parsePdfForPreviewAction(formData);

      expect(adminAccessModule.requireSectionAccess).toHaveBeenCalledTimes(1);
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/Aucun fichier fourni/i);
    });

    it('parses valid calendar PDF text into structured CalendarEvent objects', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      mockPdf.mockResolvedValue([
        [
          ...header,
          ...row(540, '16 mai 2026', 'Club', 'Blanmont', '70-90', '8h30', 'FECHERE'),
          ...row(530, '24 mai 2026', 'Sortie', 'Wavre', '80-100', '9h00', 'Place Communale'),
        ],
      ]);

      const formData = new FormData();
      const fakeFile = new File(['fake-pdf'], 'programme.pdf', { type: 'application/pdf' });
      formData.set('file', fakeFile);

      const result = await parsePdfForPreviewAction(formData);

      expect(result.success).toBe(true);
      expect(result.events).toBeDefined();
      expect(result.events?.length).toBe(2);
      expect(result.events?.[0].isoDate).toBe('2026-05-16');
      expect(result.events?.[0].location).toBe('Blanmont');
      expect(result.events?.[0].address).toBe('Place de Féchère');
      expect(result.events?.[1].isoDate).toBe('2026-05-24');
      expect(result.events?.[1].location).toBe('Wavre');
      expect(result.events?.[1].remarks).toBe('Sortie');
    });

    it('returns error when PDF text has no recognizable events', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      mockPdf.mockResolvedValue([[run('Document sans aucune date de sortie valide.', 100, 500)]]);

      const formData = new FormData();
      const fakeFile = new File(['fake-pdf'], 'empty.pdf', { type: 'application/pdf' });
      formData.set('file', fakeFile);

      const result = await parsePdfForPreviewAction(formData);

      expect(result.success).toBe(false);
      expect(result.message).toMatch(/Aucun événement détecté dans le PDF/);
    });

    it('catches PDF parsing exceptions gracefully', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      mockPdf.mockRejectedValue(new Error('Corrupted PDF header'));

      const formData = new FormData();
      const fakeFile = new File(['corrupted'], 'corrupted.pdf', { type: 'application/pdf' });
      formData.set('file', fakeFile);

      const result = await parsePdfForPreviewAction(formData);

      expect(result.success).toBe(false);
      expect(result.message).toMatch(/Corrupted PDF header/);
    });
  });

  describe('saveImportedEventsAction', () => {
    it('requires admin session and returns error when events array is empty', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      const result = await saveImportedEventsAction([]);

      expect(adminAccessModule.requireSectionAccess).toHaveBeenCalledTimes(1);
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/Aucun événement/i);
    });

    it('saves events to Firebase calendar-events with formatted IDs', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      const setMock = vi.fn().mockResolvedValue(undefined);
      const childMock = vi.fn().mockReturnValue({ set: setMock });
      const refMock = vi.fn().mockReturnValue({ child: childMock });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as any);

      const events: any[] = [
        {
          isoDate: '2026-05-16',
          location: 'Walhain',
          departure: '8h30',
          distances: '70-90',
        },
        {
          isoDate: '2026-05-23',
          location: 'Jodoigne',
          departure: '8h30',
          distances: '80-100',
        },
      ];

      const result = await saveImportedEventsAction(events);

      expect(result.success).toBe(true);
      expect(result.count).toBe(2);
      expect(refMock).toHaveBeenCalledWith('calendar-events');
      expect(childMock).toHaveBeenCalledWith('20260516-Walhain');
      expect(childMock).toHaveBeenCalledWith('20260523-Jodoigne');
      expect(setMock).toHaveBeenCalledTimes(2);
    });

    it('adds an imported trace link to the club catalogue and links the ride (#263)', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({ id: 'admin-1', isAdmin: true } as any);
      const link = vi
        .spyOn(eventTraceCatalog, 'linkRideToCatalog')
        .mockResolvedValue({ traceId: 'trace_1', gpxUrl: 'https://f.io/walhain.gpx', created: true });
      const setMock = vi.fn().mockResolvedValue(undefined);
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
        ref: vi.fn().mockReturnValue({ child: vi.fn().mockReturnValue({ set: setMock }) }),
      } as any);

      await saveImportedEventsAction([
        { isoDate: '2026-05-16', location: 'Walhain', gpxUrl: 'https://www.f.io/walhain.gpx' },
        { isoDate: '2026-05-23', location: 'Jodoigne' },
        { isoDate: '2026-05-30', location: 'Perwez', gpxUrl: 'https://f.io/p.gpx', traceId: 'dyle' },
      ] as any[]);

      // Only the ride with a link and no catalog trace goes through the catalogue.
      expect(link).toHaveBeenCalledTimes(1);
      expect(link).toHaveBeenCalledWith(expect.objectContaining({ location: 'Walhain' }));
      expect(setMock).toHaveBeenNthCalledWith(
        1,
        expect.objectContaining({ traceId: 'trace_1', gpxUrl: 'https://f.io/walhain.gpx' })
      );
      expect(setMock.mock.calls[1][0]).not.toHaveProperty('traceId');
      expect(setMock.mock.calls[2][0]).toMatchObject({ traceId: 'dyle' });
    });

    it('replaces the rides still to come on the imported dates, never a past one', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({ id: 'admin-1', isAdmin: true } as any);
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-10T12:00:00Z'));
      const removed: string[] = [];
      const setMock = vi.fn().mockResolvedValue(undefined);
      const child = vi.fn((id: string) => ({ set: setMock, remove: vi.fn(async () => void removed.push(id)) }));
      const once = vi.fn().mockResolvedValue({
        val: () => ({
          '-Nprefill1': { isoDate: '2027-01-02', location: 'Blanmont' }, // prefilled, same date: replaced
          '20270102-Blanmont': { isoDate: '2027-01-02', location: 'Blanmont' }, // overwritten by the import
          '-Nprefill2': { isoDate: '2027-01-16', location: 'Blanmont' }, // date not in the import: kept
          'event_old': { isoDate: '2026-12-05', location: 'Blanmont' }, // past ride: kept
        }),
      });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: vi.fn().mockReturnValue({ child, once }) } as any);

      const result = await saveImportedEventsAction(
        [
          { isoDate: '2027-01-02', location: 'Blanmont' },
          { isoDate: '2026-12-05', location: 'Blanmont' },
        ] as any[],
        { replaceDates: true }
      );
      vi.useRealTimers();

      expect(result).toMatchObject({ success: true, count: 2, removed: 1 });
      expect(removed).toEqual(['-Nprefill1']);
      expect(result.message).toMatch(/1 ancienne sortie remplacée/);
    });

    it('leaves the other rides of those dates alone without the replace option', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({ id: 'admin-1', isAdmin: true } as any);
      const once = vi.fn();
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
        ref: vi.fn().mockReturnValue({ child: vi.fn().mockReturnValue({ set: vi.fn() }), once }),
      } as any);

      const result = await saveImportedEventsAction([{ isoDate: '2027-01-02', location: 'Blanmont' }] as any[]);

      expect(result).toMatchObject({ success: true, count: 1, removed: 0 });
      expect(once).not.toHaveBeenCalled();
    });

    it('handles database errors during save', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      const childMock = vi.fn().mockReturnValue({
        set: vi.fn().mockRejectedValue(new Error('Firebase write blocked')),
      });
      const refMock = vi.fn().mockReturnValue({ child: childMock });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as any);

      const events: any[] = [
        {
          isoDate: '2026-05-16',
          location: 'Walhain',
        },
      ];

      const result = await saveImportedEventsAction(events);
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/Firebase write blocked/);
    });
  });

  describe('processPdf', () => {
    it('executes end-to-end preview and save when valid', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      mockPdf.mockResolvedValue([[...header, ...row(540, '16 mai 2026', 'Club', 'Blanmont', '70-90', '8h30', 'FECHERE')]]);

      const setMock = vi.fn().mockResolvedValue(undefined);
      const childMock = vi.fn().mockReturnValue({ set: setMock });
      const refMock = vi.fn().mockReturnValue({ child: childMock });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as any);

      const formData = new FormData();
      const fakeFile = new File(['fake-pdf'], 'prog.pdf', { type: 'application/pdf' });
      formData.set('file', fakeFile);

      const result = await processPdf(formData);
      expect(result.success).toBe(true);
      expect((result as any).count).toBe(1);
    });
  });
});
