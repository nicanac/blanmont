/**
 * Post-ride review request: admin settings contract (safe for client and server).
 * Stored in RTDB node `ride-review-settings`, changed in /admin/settings.
 */
import { DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY, normalizeCloseWeekday } from './ride-review';

export interface RideReviewSettings {
  /** Weekday (0 = Sunday) a ride's review request closes on, evening included. */
  closeWeekday: number;
  updatedAt: string;
  updatedBy?: string;
}

export const DEFAULT_RIDE_REVIEW_SETTINGS: RideReviewSettings = {
  closeWeekday: DEFAULT_RIDE_REVIEW_CLOSE_WEEKDAY,
  updatedAt: '',
};

/** Coerces untrusted RTDB data into valid settings (anything wrong falls back to Thursday). */
export function normalizeRideReviewSettings(input: unknown): RideReviewSettings {
  if (!input || typeof input !== 'object') return { ...DEFAULT_RIDE_REVIEW_SETTINGS };
  const data = input as Record<string, unknown>;
  return {
    closeWeekday: normalizeCloseWeekday(data.closeWeekday),
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
    updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : undefined,
  };
}
