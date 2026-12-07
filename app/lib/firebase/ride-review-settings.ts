import {
  DEFAULT_RIDE_REVIEW_SETTINGS,
  normalizeRideReviewSettings,
  type RideReviewSettings,
} from '../ride-review-settings';
import { isMockMode } from './client';

const NODE = 'ride-review-settings';

/** Reads the post-ride review settings (server only). Falls back to the defaults on any error. */
export async function getRideReviewSettings(): Promise<RideReviewSettings> {
  if (isMockMode) return { ...DEFAULT_RIDE_REVIEW_SETTINGS };
  try {
    const { getAdminDatabase } = await import('./admin');
    const snapshot = await getAdminDatabase().ref(NODE).once('value');
    return normalizeRideReviewSettings(snapshot.val());
  } catch (error) {
    console.error('Error reading ride review settings:', error);
    return { ...DEFAULT_RIDE_REVIEW_SETTINGS };
  }
}

/** Persists the post-ride review settings (server only, admin routes). */
export async function updateRideReviewSettings(
  patch: Pick<RideReviewSettings, 'closeWeekday'>,
  updatedBy: string
): Promise<RideReviewSettings> {
  const next = normalizeRideReviewSettings({
    ...patch,
    updatedAt: new Date().toISOString(),
    updatedBy,
  });
  if (isMockMode) return next;
  const { getAdminDatabase } = await import('./admin');
  // RTDB rejects undefined values.
  await getAdminDatabase()
    .ref(NODE)
    .set(JSON.parse(JSON.stringify(next)));
  return next;
}
