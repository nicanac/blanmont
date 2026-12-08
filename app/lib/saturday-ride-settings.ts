/**
 * Saturday ride vote feature toggle: admin settings contract (safe for client and server).
 * Stored in RTDB node `saturday-ride-settings`, changed in /admin/settings.
 */

export interface SaturdayRideSettings {
  /** Whether the Saturday route vote is enabled on /sondage and /saturday-ride. */
  enabled: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export const DEFAULT_SATURDAY_RIDE_SETTINGS: SaturdayRideSettings = {
  enabled: true,
  updatedAt: '',
};

/** Coerces untrusted RTDB data into valid settings (defaults to enabled when missing). */
export function normalizeSaturdayRideSettings(input: unknown): SaturdayRideSettings {
  if (!input || typeof input !== 'object') return { ...DEFAULT_SATURDAY_RIDE_SETTINGS };
  const data = input as Record<string, unknown>;
  return {
    enabled: typeof data.enabled === 'boolean' ? data.enabled : DEFAULT_SATURDAY_RIDE_SETTINGS.enabled,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  };
}
