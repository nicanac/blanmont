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

// Mock pdf-parse v2: mockPdf stands in for PDFParse#getText
const mockPdf = vi.hoisted(() => vi.fn());
vi.mock('pdf-parse', () => ({
  PDFParse: class {
    getText = mockPdf;
    destroy = vi.fn().mockResolvedValue(undefined);
  },
}));

/** `ref.once('value')` of a calendar holding `rides` (keyed by id). */
const calendarWith = (rides: Record<string, unknown> = {}) => vi.fn().mockResolvedValue({ val: () => rides });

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

      mockPdf.mockResolvedValue({
        text: 'Samedi 16 mai 2026 Club Blanmont 70-90 8h30 FECHERE\nDimanche 24 mai 2026 Sortie Wavre 80-100 9h00 Place Communale',
      });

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
      expect(result.events?.[1].location).toBe('Sortie Wavre');
    });

    it('returns error when PDF text has no recognizable events', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      mockPdf.mockResolvedValue({
        text: 'Document sans aucune date de sortie valide.',
      });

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
      expect(result.message).toMatch(/Erreur lors de l’extraction du PDF/);
      expect(result.message).not.toMatch(/Corrupted PDF header/); // the parser's message stays in the log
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
      const refMock = vi.fn().mockReturnValue({ child: childMock, once: calendarWith() });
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
        ref: vi.fn().mockReturnValue({ child: vi.fn().mockReturnValue({ set: setMock }), once: calendarWith() }),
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

    it('skips a date that already has another ride, so the programme never doubles it (#587)', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({ id: 'admin-1', isAdmin: true } as any);
      const setMock = vi.fn().mockResolvedValue(undefined);
      const childMock = vi.fn().mockReturnValue({ set: setMock });
      const once = calendarWith({
        '-P84hAuk95xSv4': { isoDate: '2027-01-02', location: 'Blanmont', address: 'FECHERE' },
      });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
        ref: vi.fn().mockReturnValue({ child: childMock, once }),
      } as any);

      const result = await saveImportedEventsAction([
        { isoDate: '2027-01-02', location: 'Blanmont', address: 'Place de Féchère' },
        { isoDate: '2027-01-03', location: 'Blanmont', address: 'Place de Féchère' },
      ] as any[]);

      expect(result).toMatchObject({ success: true, count: 1, skipped: ['2027-01-02'] });
      expect(childMock).toHaveBeenCalledTimes(1);
      expect(childMock).toHaveBeenCalledWith('20270103-Blanmont');
    });

    it('still updates its own ride when the same programme is imported again', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({ id: 'admin-1', isAdmin: true } as any);
      const setMock = vi.fn().mockResolvedValue(undefined);
      const childMock = vi.fn().mockReturnValue({ set: setMock });
      const once = calendarWith({ '20270102-Blanmont': { isoDate: '2027-01-02', location: 'Blanmont' } });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
        ref: vi.fn().mockReturnValue({ child: childMock, once }),
      } as any);

      const result = await saveImportedEventsAction([{ isoDate: '2027-01-02', location: 'Blanmont', departure: '13h' }] as any[]);

      expect(result).toMatchObject({ success: true, count: 1, skipped: [] });
      expect(childMock).toHaveBeenCalledWith('20270102-Blanmont');
    });

    it('writes nothing and says so when every date is already taken', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({ id: 'admin-1', isAdmin: true } as any);
      const childMock = vi.fn();
      const once = calendarWith({ abc: { isoDate: '2027-01-02', location: 'Blanmont' } });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
        ref: vi.fn().mockReturnValue({ child: childMock, once }),
      } as any);

      const result = await saveImportedEventsAction([{ isoDate: '2027-01-02', location: 'Blanmont' }] as any[]);

      expect(result.success).toBe(false);
      expect(result.message).toMatch(/déjà une sortie/);
      expect(result.skipped).toEqual(['2027-01-02']);
      expect(childMock).not.toHaveBeenCalled();
    });

    it('handles database errors during save', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      const childMock = vi.fn().mockReturnValue({
        set: vi.fn().mockRejectedValue(new Error('Firebase write blocked')),
      });
      const refMock = vi.fn().mockReturnValue({ child: childMock, once: calendarWith() });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as any);

      const events: any[] = [
        {
          isoDate: '2026-05-16',
          location: 'Walhain',
        },
      ];

      const result = await saveImportedEventsAction(events);
      expect(result.success).toBe(false);
      expect(result.message).toMatch(/Erreur lors de l’enregistrement des événements/);
      expect(result.message).not.toMatch(/Firebase write blocked/); // the database's message stays in the log
    });
  });

  describe('processPdf', () => {
    it('executes end-to-end preview and save when valid', async () => {
      vi.spyOn(adminAccessModule, 'requireSectionAccess').mockResolvedValue({
        id: 'admin-1',
        isAdmin: true,
      } as any);

      mockPdf.mockResolvedValue({
        text: 'Samedi 16 mai 2026 Club Blanmont 70-90 8h30 FECHERE',
      });

      const setMock = vi.fn().mockResolvedValue(undefined);
      const childMock = vi.fn().mockReturnValue({ set: setMock });
      const refMock = vi.fn().mockReturnValue({ child: childMock, once: calendarWith() });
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
