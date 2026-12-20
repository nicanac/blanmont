import { beforeEach, describe, expect, it, vi } from 'vitest';

const redirectSpy = vi.hoisted(() =>
  vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  })
);
vi.mock('next/navigation', () => ({ redirect: redirectSpy }));

import AdminTraceImportRedirect from '@/app/admin/traces/import/page';
import GarminImportRedirect from '@/app/import/garmin/page';
import StravaImportRedirect from '@/app/import/strava/page';

/**
 * « Ajouter une trace » (/admin/add-trace) is the one place that reads a Strava, Komoot or Garmin
 * Connect link or a GPX file. The three older import addresses only forward to it.
 */
describe('the old trace import addresses fold into « Ajouter une trace »', () => {
  beforeEach(() => {
    redirectSpy.mockClear();
  });

  it.each([
    ['/admin/traces/import', AdminTraceImportRedirect],
    ['/import/garmin', GarminImportRedirect],
    ['/import/strava', StravaImportRedirect],
  ])('%s redirects to /admin/add-trace', (_address, page) => {
    expect(() => page()).toThrow('NEXT_REDIRECT /admin/add-trace');
    expect(redirectSpy).toHaveBeenCalledTimes(1);
    expect(redirectSpy).toHaveBeenCalledWith('/admin/add-trace');
  });
});
