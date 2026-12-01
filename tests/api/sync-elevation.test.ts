import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const updateMock = vi.fn().mockResolvedValue(undefined);
let tracesData: Record<string, unknown> = {};

vi.mock('@/app/lib/firebase/admin', () => ({
  isAdminConfigured: () => true,
  getAdminDatabase: () => ({
    ref: (path: string) => ({
      once: async () => ({ val: () => (path === 'traces' ? tracesData : null) }),
      update: (data: unknown) => updateMock(path, data),
    }),
  }),
}));

vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }));

import {
  GET,
  extractElevation,
  extractKomootOgImage,
  isKomootUrl,
  needsElevation,
  needsPhoto,
  ELEVATION_BATCH_SIZE,
} from '@/app/api/cron/sync-elevation/route';

const KOMOOT = 'https://www.komoot.com/tour/123';

describe('sync-elevation helpers', () => {
  it('recognises Komoot URLs only', () => {
    expect(isKomootUrl(KOMOOT)).toBe(true);
    expect(isKomootUrl('https://www.komoot.fr/tour/968833009')).toBe(true);
    expect(isKomootUrl('https://evilkomoot.com/tour/1')).toBe(false);
    expect(isKomootUrl('http://www.komoot.com/tour/1')).toBe(false);
    expect(isKomootUrl(undefined)).toBe(false);
  });

  it('flags missing, zero or invalid elevation', () => {
    expect(needsElevation(undefined)).toBe(true);
    expect(needsElevation(null)).toBe(true);
    expect(needsElevation(0)).toBe(true);
    expect(needsElevation('abc')).toBe(true);
    expect(needsElevation(476)).toBe(false);
    expect(needsElevation('476')).toBe(false);
  });

  it('extracts elevation_up from plain and escaped JSON', () => {
    expect(extractElevation('{"elevation_up":475.6}')).toBe(476);
    expect(extractElevation('kmtBoot("{\\"elevation_up\\":812.2}")')).toBe(812);
    expect(extractElevation('<html>no data</html>')).toBeNull();
  });

  it('flags missing or web-page photoUrl and extracts valid og:image URLs', () => {
    expect(needsPhoto(undefined)).toBe(true);
    expect(needsPhoto('https://www.komoot.com/tour/123')).toBe(true);
    expect(needsPhoto('https://tourpic-vector.maps.komoot.net/x.jpg')).toBe(false);

    expect(
      extractKomootOgImage('<meta property="og:image" content="https://tourpic.maps.komoot.net/r.jpg" />')
    ).toBe('https://tourpic.maps.komoot.net/r.jpg');
    expect(
      extractKomootOgImage('<meta property="og:image" content="https://www.komoot.com/tour/99" />')
    ).toBeNull();
  });
});

describe('GET /api/cron/sync-elevation', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    updateMock.mockClear();
    vi.stubEnv('CRON_SECRET', '');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  async function run(request = new Request('http://localhost/api/cron/sync-elevation')) {
    const pending = GET(request);
    await vi.runAllTimersAsync();
    return pending;
  }

  it('updates Komoot/Garmin traces missing geometry, elevation or photoUrl, in Firebase', async () => {
    tracesData = {
      a: { mapUrl: KOMOOT, elevation: 0, photoUrl: 'https://tourpic.maps.komoot.net/ok.jpg' },
      b: {
        mapUrl: KOMOOT,
        elevation: 600,
        polyline: '_p~iF~ps|U_ulLnnqC',
        elevationProfile: [
          [0, 100],
          [10, 200],
        ],
        startCoords: [38.5, -120.2],
        bounds: [
          [38.5, -120.2],
          [40.7, -120.95],
        ],
        photoUrl: 'https://tourpic.maps.komoot.net/b.jpg',
        direction: 'Nord',
      },
      c: { mapUrl: 'https://maps.google.com/x', elevation: 0 },
      d: { mapUrl: KOMOOT, elevation: 420, photoUrl: KOMOOT },
    };
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      text: async () =>
        '"elevation_up":321.4 <meta property="og:image" content="https://tourpic.maps.komoot.net/new.jpg">',
    } as Response);

    const res = await run();
    const data = await res.json();

    expect(res.status).toBe(200);
    expect(data).toMatchObject({ total: 4, missing: 2, updated: 2, failed: 0, remaining: 0 });
    expect(updateMock).toHaveBeenCalledTimes(2);
    expect(updateMock).toHaveBeenCalledWith('traces/a', expect.objectContaining({ elevation: 321 }));
    expect(updateMock).toHaveBeenCalledWith(
      'traces/d',
      expect.objectContaining({ photoUrl: 'https://tourpic.maps.komoot.net/new.jpg' })
    );
  });

  it('counts failures when Komoot has no elevation and limits the batch size', async () => {
    tracesData = Object.fromEntries(
      Array.from({ length: ELEVATION_BATCH_SIZE + 5 }, (_, i) => [`t${i}`, { mapUrl: KOMOOT }])
    );
    global.fetch = vi.fn().mockResolvedValue({ ok: true, text: async () => 'nothing' } as Response);

    const data = await (await run()).json();
    expect(data.processed).toBe(ELEVATION_BATCH_SIZE);
    expect(data.failed).toBe(ELEVATION_BATCH_SIZE);
    expect(updateMock).not.toHaveBeenCalled();
  });

  it('requires the cron bearer token when CRON_SECRET is set', async () => {
    vi.stubEnv('CRON_SECRET', 'example_cron_secret_for_tests_only');
    global.fetch = vi.fn();
    const res = await GET(new Request('http://localhost/api/cron/sync-elevation'));
    expect(res.status).toBe(401);
    expect(global.fetch).not.toHaveBeenCalled();
  });
});
