import {
  DEFAULT_ADMIN_DASHBOARD_SETTINGS,
  normalizeAdminDashboardSettings,
  type AdminDashboardSettings,
  type AdminDashboardVersion,
} from '../admin/dashboard-settings';
import { isMockMode } from './client';

const NODE = 'admin-dashboard-settings';

let mockSettings: AdminDashboardSettings = { ...DEFAULT_ADMIN_DASHBOARD_SETTINGS };

/** Resets the in-memory mock store (used by unit tests). */
export function resetMockAdminDashboardSettings(): void {
  mockSettings = { ...DEFAULT_ADMIN_DASHBOARD_SETTINGS };
}

/** Reads the admin dashboard version settings (server only). Fails closed to `'v1'` on any error. */
export async function getAdminDashboardSettings(): Promise<AdminDashboardSettings> {
  if (isMockMode) return { ...mockSettings };
  try {
    const { getAdminDatabase } = await import('./admin');
    const snapshot = await getAdminDatabase().ref(NODE).once('value');
    return normalizeAdminDashboardSettings(snapshot.val());
  } catch (error) {
    console.error('Error reading admin dashboard settings:', error);
    return { ...DEFAULT_ADMIN_DASHBOARD_SETTINGS };
  }
}

/** Persists the admin dashboard version setting (server only, owner-only API). */
export async function updateAdminDashboardSettings(
  version: AdminDashboardVersion,
  updatedBy: string
): Promise<AdminDashboardSettings> {
  const next: AdminDashboardSettings = normalizeAdminDashboardSettings({
    version,
    updatedAt: new Date().toISOString(),
    updatedBy,
  });
  if (isMockMode) {
    mockSettings = { ...next };
    return { ...mockSettings };
  }
  const { getAdminDatabase } = await import('./admin');
  // RTDB rejects undefined values.
  await getAdminDatabase().ref(NODE).set(JSON.parse(JSON.stringify(next)));
  return next;
}
