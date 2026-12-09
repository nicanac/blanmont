import { describe, it, expect } from 'vitest';
import {
  classifyTraceLink,
  formatTraceRouteSummary,
  isBlockingTraceLink,
} from '@/app/lib/trace-link-validation';

describe('classifyTraceLink', () => {
  it('returns null for empty or whitespace input', () => {
    expect(classifyTraceLink('')).toBeNull();
    expect(classifyTraceLink('   ')).toBeNull();
  });

  it('blocks malformed URLs and non-HTTPS links', () => {
    expect(classifyTraceLink('not a url')).toMatchObject({
      severity: 'error',
      code: 'invalid-url',
    });
    expect(classifyTraceLink('javascript:alert(1)')).toMatchObject({
      severity: 'error',
      code: 'invalid-url',
    });
    expect(classifyTraceLink('http://example.org/route.gpx')).toMatchObject({
      severity: 'error',
      code: 'non-https',
    });
  });

  describe('Garmin Connect', () => {
    it('accepts course links for live probing', () => {
      for (const url of [
        'https://connect.garmin.com/modern/course/532374522',
        'https://connect.garmin.com/app/course/532374522',
        'https://connect.garmin.com/embed/course/532374522',
      ]) {
        expect(classifyTraceLink(url)).toMatchObject({
          severity: 'ok',
          code: 'verified-garmin',
          needsLiveProbe: true,
        });
      }
    });

    it('blocks Garmin activity links and other non-course Garmin URLs', () => {
      expect(
        classifyTraceLink('https://connect.garmin.com/modern/activity/123456789')
      ).toMatchObject({
        severity: 'error',
        code: 'garmin-activity',
      });
      expect(classifyTraceLink('https://connect.garmin.com/app/activity/999')).toMatchObject({
        severity: 'error',
        code: 'garmin-activity',
      });
      expect(classifyTraceLink('https://connect.garmin.com/modern/profile/abc')).toMatchObject({
        severity: 'error',
        code: 'garmin-non-course',
      });
    });
  });

  describe('Strava', () => {
    it('blocks Strava activity links in event and gpx contexts', () => {
      const activityUrl = 'https://www.strava.com/activities/987654321';
      expect(classifyTraceLink(activityUrl, { context: 'event' })).toMatchObject({
        severity: 'error',
        code: 'strava-activity',
      });
      expect(classifyTraceLink(activityUrl, { context: 'gpx' })).toMatchObject({
        severity: 'error',
        code: 'strava-activity',
      });
      expect(classifyTraceLink(activityUrl, { context: 'map', hasTrackData: false })).toMatchObject({
        severity: 'error',
        code: 'strava-activity',
      });
    });

    it('downgrades Strava activity links to warning in map context when track data is already present', () => {
      expect(
        classifyTraceLink('https://www.strava.com/activities/987654321', {
          context: 'map',
          hasTrackData: true,
        })
      ).toMatchObject({
        severity: 'warning',
        code: 'strava-activity',
      });
    });

    it('warns (non-blocking) on Strava route links and blocks non-route Strava pages', () => {
      expect(classifyTraceLink('https://www.strava.com/routes/3124567890')).toMatchObject({
        severity: 'warning',
        code: 'strava-route',
      });
      expect(classifyTraceLink('https://www.strava.com/athletes/12345')).toMatchObject({
        severity: 'error',
        code: 'strava-non-route',
      });
    });

    it('marks strava.app.link short links for live server resolution', () => {
      expect(classifyTraceLink('https://strava.app.link/abc123XYZ')).toMatchObject({
        severity: 'warning',
        code: 'short-link',
        needsLiveProbe: true,
      });
    });
  });

  describe('Komoot', () => {
    it('marks public tour links with share_token as ok + live probe', () => {
      expect(
        classifyTraceLink('https://www.komoot.fr/fr-fr/tour/754063149?share_token=tok123')
      ).toMatchObject({
        severity: 'ok',
        code: 'verified-komoot',
        needsLiveProbe: true,
      });
      expect(classifyTraceLink('https://www.komoot.com/tour/754063149/download?share_token=tok')).toMatchObject({
        severity: 'ok',
        code: 'verified-komoot',
        needsLiveProbe: true,
      });
    });

    it('warns on Komoot tour without share_token and blocks non-tour Komoot links', () => {
      expect(classifyTraceLink('https://www.komoot.com/tour/754063149')).toMatchObject({
        severity: 'warning',
        code: 'komoot-no-share-token',
        needsLiveProbe: true,
      });
      expect(classifyTraceLink('https://www.komoot.com/user/12345')).toMatchObject({
        severity: 'error',
        code: 'komoot-non-tour',
      });
    });
  });

  describe('RideWithGPS, Google Drive, and other web planners', () => {
    it('blocks RideWithGPS /trips/ and warns on /routes/', () => {
      expect(classifyTraceLink('https://ridewithgps.com/trips/12345')).toMatchObject({
        severity: 'error',
        code: 'ridewithgps-trip',
      });
      expect(classifyTraceLink('https://ridewithgps.com/routes/54321')).toMatchObject({
        severity: 'warning',
        code: 'web-page-no-gpx',
      });
      expect(classifyTraceLink('https://ridewithgps.com/routes/54321.gpx')).toMatchObject({
        severity: 'ok',
        code: 'verified-gpx',
        needsLiveProbe: true,
      });
    });

    it('blocks Google Drive /view and Docs pages while allowing direct uc download links', () => {
      expect(
        classifyTraceLink('https://drive.google.com/file/d/1abcDEF/view?usp=sharing')
      ).toMatchObject({
        severity: 'error',
        code: 'google-drive-view',
      });
      expect(classifyTraceLink('https://docs.google.com/document/d/123/edit')).toMatchObject({
        severity: 'error',
        code: 'google-drive-view',
      });
      expect(
        classifyTraceLink('https://drive.google.com/uc?export=download&id=1abcDEF')
      ).toMatchObject({
        severity: 'ok',
        code: 'verified-gpx',
        needsLiveProbe: true,
      });
    });

    it('warns on OpenRunner / AllTrails HTML pages unless ending with .gpx', () => {
      expect(classifyTraceLink('https://www.openrunner.com/route-details/12345')).toMatchObject({
        severity: 'warning',
        code: 'web-page-no-gpx',
      });
      expect(classifyTraceLink('https://www.alltrails.com/trail/belgium/test')).toMatchObject({
        severity: 'warning',
        code: 'web-page-no-gpx',
      });
      expect(classifyTraceLink('https://cdn.example.org/trace.gpx')).toMatchObject({
        severity: 'ok',
        code: 'verified-gpx',
        needsLiveProbe: true,
      });
    });
  });

  it('isBlockingTraceLink and formatTraceRouteSummary behave as expected', () => {
    expect(isBlockingTraceLink(null)).toBe(false);
    expect(isBlockingTraceLink({ severity: 'warning', code: 'strava-route', message: 'warn' })).toBe(false);
    expect(isBlockingTraceLink({ severity: 'error', code: 'strava-activity', message: 'err' })).toBe(true);

    expect(formatTraceRouteSummary({ distanceKm: 104.7, elevationM: 523 })).toBe('104,7 km · 523 m D+');
    expect(formatTraceRouteSummary({ distanceKm: 60 })).toBe('60,0 km');
    expect(formatTraceRouteSummary(undefined)).toBe('');
  });
});
