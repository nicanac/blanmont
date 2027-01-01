import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getKomootImage,
  getTrace,
  getTraces,
  getTraceCatalogue,
  getTraceSummaries,
  SUMMARY_LINE_POINTS,
  getTracesSchema,
  createTrace,
  updateTrace,
  deleteTrace,
  updateTraceMapPreview,
  createTraceFromAdmin,
  submitMapPreview,
  createTraceWithGPX,
  revalidateTracesCache,
  revalidateTraceCache,
} from '@/app/lib/firebase/traces';
import polyline from '@mapbox/polyline';
import { MAX_PATH_POINTS, sheetPath } from '@/app/lib/year-review';
import * as adminModule from '@/app/lib/firebase/admin';
import * as clientModule from '@/app/lib/firebase/client';
import * as mapImageModule from '@/app/lib/trace-map-image';
import * as cacheModule from 'next/cache';
import { notifyInBackground } from '@/app/lib/push/send';

vi.mock('@/app/lib/push/send', () => ({ notifyInBackground: vi.fn() }));

vi.mock('next/cache', () => ({
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  unstable_cache: vi.fn((fn) => fn),
}));

vi.mock('@/app/lib/firebase/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/app/lib/firebase/client')>();
  return {
    ...actual,
    isMockMode: false,
    useNotionFallback: false,
    getFirebaseDatabase: vi.fn(),
    ref: vi.fn((db, path) => ({ db, path })),
    get: vi.fn(),
    set: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    snapshotToArray: vi.fn((snap) => {
      const arr: any[] = [];
      snap.forEach((child: any) => {
        arr.push({ id: child.key, ...child.val() });
      });
      return arr;
    }),
    snapshotToObject: vi.fn((snap, id) => {
      if (!snap || !snap.exists()) return null;
      return { id, ...snap.val() };
    }),
  };
});

describe('Firebase Traces Service (app/lib/firebase/traces.ts)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  describe('getKomootImage', () => {
    it('returns undefined if url is falsy or does not include komoot', async () => {
      expect(await getKomootImage('')).toBeUndefined();
      expect(await getKomootImage('https://strava.com/routes/123')).toBeUndefined();
    });

    it('extracts og:image url from Komoot page HTML and decodes &amp;', async () => {
      global.fetch = vi.fn().mockResolvedValue({
        text: async () =>
          '<html><head><meta property="og:image" content="https://tourpic-vector.maps.komoot.net/r/big/abc?width=768&amp;height=576&amp;crop=true" /></head></html>',
      } as any);

      const img = await getKomootImage('https://www.komoot.com/tour/12345');
      expect(img).toBe(
        'https://tourpic-vector.maps.komoot.net/r/big/abc?width=768&height=576&crop=true'
      );
    });

    it('returns undefined if fetch fails', async () => {
      global.fetch = vi.fn().mockRejectedValue(new Error('Network error'));
      const img = await getKomootImage('https://www.komoot.com/tour/fail');
      expect(img).toBeUndefined();
    });
  });

  describe('getTrace (uncached/cached)', () => {
    it('fetches a trace by ID using admin SDK on server', async () => {
      const mockTraceData = {
        name: 'Boucle Brabant Wallon',
        distance: 85,
        elevation: 650,
        mapUrl: 'https://www.komoot.com/tour/999',
        photoUrl: 'https://images.blanmont.be/trace.jpg',
      };

      const snapshot = {
        exists: () => true,
        val: () => mockTraceData,
      };

      const onceMock = vi.fn().mockResolvedValue(snapshot);
      const refMock = vi.fn().mockReturnValue({ once: onceMock });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as any);

      const trace = await getTrace('trace-85');
      expect(trace).not.toBeNull();
      expect(trace?.id).toBe('trace-85');
      expect(trace?.name).toBe('Boucle Brabant Wallon');
    });

    it('does not scrape Komoot HTTP endpoints during getTrace reads', async () => {
      const mockTraceData = {
        name: 'Komoot Ride',
        distance: 70,
        mapUrl: 'https://www.komoot.com/tour/777',
        photoUrl: '',
      };

      const snapshot = {
        exists: () => true,
        val: () => mockTraceData,
      };

      const onceMock = vi.fn().mockResolvedValue(snapshot);
      const refMock = vi.fn().mockReturnValue({ once: onceMock });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as any);

      global.fetch = vi.fn();
      const trace = await getTrace('trace-komoot');
      expect(trace?.photoUrl).toBe('');
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('returns null when trace snapshot does not exist', async () => {
      const snapshot = { exists: () => false };
      const onceMock = vi.fn().mockResolvedValue(snapshot);
      const refMock = vi.fn().mockReturnValue({ once: onceMock });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as any);

      const trace = await getTrace('non-existent');
      expect(trace).toBeNull();
    });
  });

  describe('getTraces', () => {
    it('fetches all traces without scraping Komoot on the read path', async () => {
      const mockItems = [
        {
          key: 't1',
          val: () => ({ name: 'Trace 1', mapUrl: 'https://www.komoot.com/tour/1', photoUrl: '' }),
        },
        {
          key: 't2',
          val: () => ({ name: 'Trace 2', mapUrl: 'https://strava.com', photoUrl: 'https://my.photo.jpg' }),
        },
      ];

      const snapshot = {
        exists: () => true,
        forEach: (cb: (item: any) => void) => mockItems.forEach(cb),
      };

      const onceMock = vi.fn().mockResolvedValue(snapshot);
      const refMock = vi.fn().mockReturnValue({ once: onceMock });
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: refMock } as any);

      global.fetch = vi.fn();

      const traces = await getTraces();
      expect(traces).toHaveLength(2);
      expect(traces[0].photoUrl).toBe('');
      expect(traces[1].photoUrl).toBe('https://my.photo.jpg');
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('returns empty array when error occurs', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(adminModule, 'getAdminDatabase').mockImplementation(() => {
        throw new Error('Database down');
      });

      const traces = await getTraces();
      expect(traces).toEqual([]);
      expect(consoleSpy).toHaveBeenCalled();
    });

    it('gives up on a Komoot picture after a timeout', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ text: async () => '' } as any);
      global.fetch = fetchMock;
      await getKomootImage('https://www.komoot.com/tour/slow');
      expect(fetchMock.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
    });
  });

  describe('getTraceSummaries', () => {
    const read = (value: Record<string, unknown>): void => {
      const snapshot = { exists: () => true, forEach: (cb: (item: any) => void) => cb({ key: 't1', val: () => value }) };
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref: () => ({ once: async () => snapshot }) } as any);
    };

    it('draws the year sheet exactly like the full line, whatever its length', async () => {
      expect(SUMMARY_LINE_POINTS).toBe(MAX_PATH_POINTS);
      for (const length of [2, 179, 180, 181, 500, 1234, 4999]) {
        const line = polyline.encode(Array.from({ length }, (_, i) => [50.5 + Math.sin(i / 90) / 10, 4.6 + i / 20000]));
        read({ name: 'T', distance: 80, surface: 'Road', quality: 3, description: '', polyline: line });
        const [summary] = await getTraceSummaries();
        expect(sheetPath(summary.polyline), `${length} points`).toEqual(sheetPath(line));
      }
    });

    it('keeps what matches a ride with its route, and leaves the heavy parts behind', async () => {
      const heavy = { gpxContent: 'x'.repeat(50_000), elevationProfile: Array.from({ length: 200 }, (_, i) => [i, 100]), photoPreviews: ['a'] };
      read({ name: 'Boucle', distance: 80, elevation: 600, surface: 'Road', quality: 3, description: 'd', gpxUrl: 'https://g/1', ...heavy });
      const [summary] = await getTraceSummaries();
      expect(summary).toMatchObject({ id: 't1', name: 'Boucle', distance: 80, elevation: 600, gpxUrl: 'https://g/1' });
      expect(Object.keys(summary)).not.toEqual(expect.arrayContaining(['gpxContent']));
      expect(JSON.stringify(summary).length).toBeLessThan(600);
    });

    it('returns an empty list when the database fails', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(adminModule, 'getAdminDatabase').mockImplementation(() => { throw new Error('down'); });
      expect(await getTraceSummaries()).toEqual([]);
    });
  });

  describe('getTraceCatalogue', () => {
    // The cached reader rejects on a failed read (unstable_cache never stores a rejection),
    // so a database outage is reported as unavailable instead of cached as empty (#318).
    it('tells an unavailable catalogue apart from an empty one', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      vi.spyOn(adminModule, 'getAdminDatabase').mockImplementation(() => {
        throw new Error('Database down');
      });
      expect(await getTraceCatalogue()).toEqual({ traces: [], failed: true });

      const snapshot = { exists: () => true, forEach: () => {} };
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
        ref: vi.fn().mockReturnValue({ once: vi.fn().mockResolvedValue(snapshot) }),
      } as any);
      expect(await getTraceCatalogue()).toEqual({ traces: [], failed: false });
    });

    it('projects heavy trace payloads into slim TraceCatalogueItem records', async () => {
      const mockItems = [
        {
          key: 't1',
          val: () => ({
            name: 'Heavy Route',
            distance: 82,
            gpxContent: '<gpx>HUGE XML</gpx>',
            photoPreviews: ['https://example.org/p1.jpg'],
            elevationProfile: [
              [0, 100],
              [10, 150],
            ],
            polyline: '_p~iF~ps|U_ulLnnqC',
            bounds: [
              [38.5, -120.95],
              [40.7, -120.2],
            ],
            ratingColor: 'pink',
            notionId: 'abc',
          }),
        },
      ];
      const snapshot = {
        exists: () => true,
        forEach: (cb: (item: any) => void) => mockItems.forEach(cb),
      };
      vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({
        ref: vi.fn().mockReturnValue({ once: vi.fn().mockResolvedValue(snapshot) }),
      } as any);

      const { traces, failed } = await getTraceCatalogue();
      expect(failed).toBe(false);
      expect(traces).toHaveLength(1);
      expect(traces[0].hasGpx).toBe(true);
      expect('gpxContent' in traces[0]).toBe(false);
      expect('photoPreviews' in traces[0]).toBe(false);
      expect('elevationProfile' in traces[0]).toBe(false);
      expect('bounds' in traces[0]).toBe(false);
      expect('ratingColor' in traces[0]).toBe(false);
      expect('notionId' in traces[0]).toBe(false);
      expect(traces[0].startCoords).toEqual([38.5, -120.2]);
    });
  });

  describe('getTracesSchema', () => {
    it('returns predefined filter options for directions, surfaces, and ratings', async () => {
      const schema = await getTracesSchema();
      expect(schema.direction).toContain('Nord');
      expect(schema.surface).toContain('Road');
      expect(schema.rating).toContain('⭐⭐⭐⭐⭐');
    });
  });

  /**
   * Writes go through the Admin SDK (the RTDB rules deny every Web SDK write, #254):
   * `db.ref(path).set/update/remove`, never the Web SDK helpers.
   */
  function mockAdminWrites() {
    const set = vi.fn().mockResolvedValue(undefined);
    const update = vi.fn().mockResolvedValue(undefined);
    const remove = vi.fn().mockResolvedValue(undefined);
    const once = vi.fn().mockResolvedValue({ exists: () => false });
    const orderByChild = vi.fn().mockReturnValue({
      equalTo: vi.fn().mockReturnValue({ once }),
    });
    const ref = vi.fn().mockReturnValue({ set, update, remove, orderByChild, once });
    vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue({ ref } as any);
    const web = {
      set: vi.spyOn(clientModule, 'set'),
      update: vi.spyOn(clientModule, 'update'),
      remove: vi.spyOn(clientModule, 'remove'),
    };
    return { ref, set, update, remove, web };
  }

  describe('createTrace', () => {
    it('validates and creates a new trace through the Admin SDK', async () => {
      const db = mockAdminWrites();

      const result = await createTrace({
        name: 'Sortie des Abbayes',
        distance: 92,
        elevation: 810,
        surface: 'Road',
        rating: '⭐⭐⭐⭐',
        polyline: '_p~iF~ps|U_ulLnnqC',
      });

      expect(result.success).toBe(true);
      expect(result.id).toMatch(/^trace_/);
      expect(db.ref).toHaveBeenCalledWith(`traces/${result.id}`);
      expect(db.set).toHaveBeenCalledTimes(1);
      const saved = db.set.mock.calls[0][0];
      expect(saved.name).toBe('Sortie des Abbayes');
      expect(saved.quality).toBe(4);
      expect(saved.polyline).toBe('_p~iF~ps|U_ulLnnqC');
      expect(saved.direction).toBe('Nord');
      expect(db.web.set).not.toHaveBeenCalled();
    });

    it('persists auto-generated map photoUrl on createTrace when available', async () => {
      const db = mockAdminWrites();
      const mapSpy = vi
        .spyOn(mapImageModule, 'ensureTraceMapPhoto')
        .mockResolvedValue('https://res.cloudinary.com/demo/image/upload/v1/traces/maps/auto.webp');

      const result = await createTrace({
        name: 'Trace Auto Map',
        distance: 65,
        polyline: '_p~iF~ps|U_ulLnnqC',
      });

      expect(result.success).toBe(true);
      expect(mapSpy).toHaveBeenCalledWith(result.id, '_p~iF~ps|U_ulLnnqC', '');
      expect(db.set.mock.calls[0][0].photoUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/traces/maps/auto.webp'
      );
    });

    it('fails validation when required fields are missing or invalid', async () => {
      const db = mockAdminWrites();
      const result = await createTrace({
        name: '', // Empty name
      });
      expect(result.success).toBe(false);
      expect(result.error).toContain('Validation failed');
      expect(db.set).not.toHaveBeenCalled();
    });

    it('reports a failed write instead of claiming success', async () => {
      const db = mockAdminWrites();
      db.set.mockRejectedValue(new Error('PERMISSION_DENIED'));
      vi.spyOn(console, 'error').mockImplementation(() => {});

      const result = await createTrace({ name: 'Boucle', distance: 50 });
      expect(result.success).toBe(false);
      expect(result.error).toContain('PERMISSION_DENIED');
    });
  });

  describe('updateTrace & deleteTrace', () => {
    it('updates trace attributes and recalculates quality from rating', async () => {
      const db = mockAdminWrites();

      const result = await updateTrace('trace-10', {
        name: 'Updated Name',
        rating: '⭐⭐⭐⭐⭐',
      });

      expect(result.success).toBe(true);
      expect(db.ref).toHaveBeenCalledWith('traces/trace-10');
      const payload = db.update.mock.calls[0][0];
      expect(payload.quality).toBe(5);
      expect(payload.name).toBe('Updated Name');
      expect(db.web.update).not.toHaveBeenCalled();
    });

    it('generates and persists map photoUrl when updateTrace uploads GPX content', async () => {
      const db = mockAdminWrites();
      const mapSpy = vi
        .spyOn(mapImageModule, 'ensureTraceMapPhoto')
        .mockResolvedValue('https://res.cloudinary.com/demo/image/upload/v2/traces/maps/trace-gpx.webp');

      const sampleGpx =
        '<gpx><trk><trkseg><trkpt lat="50.6" lon="4.6"><ele>120</ele></trkpt><trkpt lat="50.65" lon="4.65"><ele>150</ele></trkpt></trkseg></trk></gpx>';

      const result = await updateTrace('trace-gpx', {
        gpxContent: sampleGpx,
        photoUrl: '',
      });

      expect(result.success).toBe(true);
      expect(mapSpy).toHaveBeenCalledTimes(1);
      const payload = db.update.mock.calls[0][0];
      expect(payload.polyline).toBeTruthy();
      expect(payload.photoUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/v2/traces/maps/trace-gpx.webp'
      );
    });

    describe('a line edited in the route planner', () => {
      const stored = { polyline: '_p~iF~ps|U_ulLnnqC', lineEditedAt: '2026-12-22T10:00:00.000Z', elevationProfile: [[0, 1], [1, 2]], photoUrl: 'https://res.cloudinary.com/demo/p.webp' };
      const withStored = (): ReturnType<typeof mockAdminWrites> => {
        const db = mockAdminWrites();
        db.ref.mockReturnValue({ ...db.ref(), once: vi.fn().mockResolvedValue({ exists: () => true, val: () => stored }) } as never);
        return db;
      };

      it('survives saving the trace form again: nothing is fetched from its Garmin course', async () => {
        const db = withStored();
        global.fetch = vi.fn();
        const result = await updateTrace('trace-1', { name: 'Nouveau nom', polyline: stored.polyline, mapUrl: 'https://connect.garmin.com/modern/course/1' });
        expect(result.success).toBe(true);
        expect(global.fetch).not.toHaveBeenCalled();
        const payload = db.update.mock.calls[0][0];
        expect(payload).not.toHaveProperty('elevationProfile');
        expect(payload).not.toHaveProperty('lineEditedAt');
      });

      it('gives way to a new GPX file', async () => {
        const db = withStored();
        vi.spyOn(mapImageModule, 'ensureTraceMapPhoto').mockResolvedValue(undefined);
        await updateTrace('trace-1', {
          gpxContent: '<gpx><trk><trkseg><trkpt lat="50.6" lon="4.6"><ele>1</ele></trkpt><trkpt lat="50.7" lon="4.7"><ele>2</ele></trkpt></trkseg></trk></gpx>',
        });
        expect(db.update.mock.calls[0][0].lineEditedAt).toBeNull();
      });
    });

    it('removes trace and revalidates cache', async () => {
      const db = mockAdminWrites();

      const result = await deleteTrace('trace-delete-me');
      expect(result.success).toBe(true);
      expect(db.ref).toHaveBeenCalledWith('traces/trace-delete-me');
      expect(db.remove).toHaveBeenCalledTimes(1);
      expect(db.web.remove).not.toHaveBeenCalled();
      expect(cacheModule.revalidatePath).toHaveBeenCalledWith('/traces/trace-delete-me');
    });
  });

  describe('updateTraceMapPreview & submitMapPreview', () => {
    it('updates photoUrl for a trace', async () => {
      const db = mockAdminWrites();

      const result = await updateTraceMapPreview('t-preview', 'https://res.cloudinary.com/preview.png');
      expect(result.success).toBe(true);
      expect(db.ref).toHaveBeenCalledWith('traces/t-preview');
      expect(db.update.mock.calls[0][0].photoUrl).toBe('https://res.cloudinary.com/preview.png');
    });

    it('submitMapPreview succeeds or throws on error', async () => {
      const db = mockAdminWrites();
      await expect(submitMapPreview('t-1', 'https://pic.png')).resolves.not.toThrow();

      db.update.mockRejectedValue(new Error('Update error'));
      vi.spyOn(console, 'error').mockImplementation(() => {});
      await expect(submitMapPreview('t-1', 'https://pic.png')).rejects.toThrow();
    });
  });

  describe('new trace push notification', () => {
    beforeEach(() => vi.mocked(notifyInBackground).mockClear());

    it.each([
      ['createTrace', () => createTrace({ name: 'Sortie des Abbayes', distance: 92, elevation: 810 })],
      ['createTraceFromAdmin', () => createTraceFromAdmin({ name: 'Sortie des Abbayes', date: '2026-06-15', distance: 92, elevation: 810 })],
      ['createTraceWithGPX', () => createTraceWithGPX({ name: 'Sortie des Abbayes', date: '2026-06-15', distance: 92, elevation: 810 })],
    ])('%s notifies the opted-in members once the trace is saved', async (_name, create) => {
      mockAdminWrites();
      const result = await create();
      expect(result.success).toBe(true);
      expect(notifyInBackground).toHaveBeenCalledWith('trace', {
        title: 'Nouvelle trace',
        body: 'Sortie des Abbayes · 92 km · 810 m D+',
        url: `/traces/${result.id}`,
      });
    });

    it('does not notify when the write fails', async () => {
      const db = mockAdminWrites();
      db.set.mockRejectedValue(new Error('denied'));
      const result = await createTraceFromAdmin({ name: 'X', date: '2026-06-15' });
      expect(result.success).toBe(false);
      expect(notifyInBackground).not.toHaveBeenCalled();
    });
  });

  describe('createTraceFromAdmin & createTraceWithGPX', () => {
    it('creates trace with admin fields', async () => {
      const db = mockAdminWrites();

      const result = await createTraceFromAdmin({
        name: 'Admin Trace',
        date: '2026-06-15',
        distance: 105,
        elevation: 1100,
        rating: '⭐⭐⭐',
      });

      expect(result.success).toBe(true);
      expect(db.ref).toHaveBeenCalledWith(`traces/${result.id}`);
      expect(db.set.mock.calls[0][0].quality).toBe(3);
    });

    it('creates trace with complete GPX content and metadata', async () => {
      const db = mockAdminWrites();

      const result = await createTraceWithGPX(
        {
          name: 'GPX Full Trace',
          date: '2026-07-04',
          distance: 68,
          elevation: 450,
        },
        '<gpx>sample</gpx>'
      );

      expect(result.success).toBe(true);
      const saved = db.set.mock.calls[0][0];
      expect(saved.gpxContent).toBe('<gpx>sample</gpx>');
      expect(saved.distance).toBe(68);
      expect(db.web.set).not.toHaveBeenCalled();
    });

    it('persists auto-generated map photoUrl on createTraceWithGPX when GPX yields a polyline', async () => {
      const db = mockAdminWrites();
      const mapSpy = vi
        .spyOn(mapImageModule, 'ensureTraceMapPhoto')
        .mockResolvedValue('https://res.cloudinary.com/demo/image/upload/v1/traces/maps/gpx-new.webp');

      const sampleGpx =
        '<gpx><trk><trkseg><trkpt lat="50.6" lon="4.6"><ele>110</ele></trkpt><trkpt lat="50.63" lon="4.68"><ele>140</ele></trkpt></trkseg></trk></gpx>';

      const result = await createTraceWithGPX(
        {
          name: 'GPX Auto Photo',
          date: '2026-07-04',
        },
        sampleGpx
      );

      expect(result.success).toBe(true);
      expect(mapSpy).toHaveBeenCalledTimes(1);
      const saved = db.set.mock.calls[0][0];
      expect(saved.polyline).toBeTruthy();
      expect(saved.direction).toBe('Nord-Est');
      expect(saved.photoUrl).toBe(
        'https://res.cloudinary.com/demo/image/upload/v1/traces/maps/gpx-new.webp'
      );
    });
  });

  describe('Cache Revalidation', () => {
    it('revalidates traces cache tag and paths', async () => {
      await revalidateTracesCache();
      expect(cacheModule.revalidateTag).toHaveBeenCalledWith('traces', { expire: 0 });
      expect(cacheModule.revalidatePath).toHaveBeenCalledWith('/traces');

      await revalidateTraceCache('trace-id-123');
      expect(cacheModule.revalidatePath).toHaveBeenCalledWith('/traces/trace-id-123');
    });
  });
});
