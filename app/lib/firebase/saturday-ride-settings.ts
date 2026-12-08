import {
  DEFAULT_SATURDAY_RIDE_SETTINGS,
  normalizeSaturdayRideSettings,
  type SaturdayRideSettings,
} from '../saturday-ride-settings';
import { isMockMode } from './client';

const NODE = 'saturday-ride-settings';

/** Reads the Saturday ride vote settings (server only). Falls back to defaults on any error. */
export async function getSaturdayRideSettings(): Promise<SaturdayRideSettings> {
  if (isMockMode) return { ...DEFAULT_SATURDAY_RIDE_SETTINGS };
  try {
    const { getAdminDatabase } = await import('./admin');
    const snapshot = await getAdminDatabase().ref(NODE).once('value');
    return normalizeSaturdayRideSettings(snapshot.val());
  } catch (error) {
    console.error('Error reading saturday ride settings:', error);
    return { ...DEFAULT_SATURDAY_RIDE_SETTINGS };
  }
}

/** Persists the Saturday ride vote settings (server only, admin routes). */
export async function updateSaturdayRideSettings(
  patch: Pick<SaturdayRideSettings, 'enabled'>,
  updatedBy: string
): Promise<SaturdayRideSettings> {
  const next = normalizeSaturdayRideSettings({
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
