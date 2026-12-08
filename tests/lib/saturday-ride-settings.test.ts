import { describe, it, expect } from 'vitest';
import {
  DEFAULT_SATURDAY_RIDE_SETTINGS,
  normalizeSaturdayRideSettings,
} from '@/app/lib/saturday-ride-settings';

describe('normalizeSaturdayRideSettings', () => {
  it('defaults to enabled when missing or malformed', () => {
    expect(normalizeSaturdayRideSettings(null)).toEqual(DEFAULT_SATURDAY_RIDE_SETTINGS);
    expect(normalizeSaturdayRideSettings('bad')).toEqual(DEFAULT_SATURDAY_RIDE_SETTINGS);
    expect(normalizeSaturdayRideSettings({ enabled: 'yes' }).enabled).toBe(true);
  });

  it('preserves explicit boolean and audit metadata', () => {
    expect(
      normalizeSaturdayRideSettings({
        enabled: false,
        updatedAt: '2026-12-08T10:00:00.000Z',
        updatedBy: 'owner-1',
      })
    ).toEqual({
      enabled: false,
      updatedAt: '2026-12-08T10:00:00.000Z',
      updatedBy: 'owner-1',
    });
  });
});
