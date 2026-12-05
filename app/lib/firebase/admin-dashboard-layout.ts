import { getAdminDatabase } from './admin';
import { isMockMode } from './client';
import { normalizeDashboardLayout, type DashboardLayout } from '@/app/admin/lib/dashboard-layout';

/**
 * Each admin's own Quartier Général layout (buttons, section order, hidden sections), at
 * `admin-dashboard-layouts/{memberId}`. Admin SDK only: the client never reads or writes this path.
 */
const ROOT = 'admin-dashboard-layouts';

/** RTDB keys may not contain . # $ [ ] or /: a member id with one of them is never stored. */
const SAFE_KEY = /^[^.#$[\]/]{1,128}$/;

/** The stored layout, normalised; null when nothing is stored (or in mock mode / on a read error). */
export async function getAdminDashboardLayout(memberId: string): Promise<DashboardLayout | null> {
  if (isMockMode || !SAFE_KEY.test(memberId)) return null;
  try {
    const snapshot = await getAdminDatabase().ref(`${ROOT}/${memberId}`).get();
    return snapshot.exists() ? normalizeDashboardLayout(snapshot.val()) : null;
  } catch (error) {
    console.error('getAdminDashboardLayout failed:', error);
    return null;
  }
}

/** Stores the layout (already normalised by the caller). False in mock mode or on a write error. */
export async function saveAdminDashboardLayout(memberId: string, layout: DashboardLayout): Promise<boolean> {
  if (isMockMode || !SAFE_KEY.test(memberId)) return false;
  try {
    await getAdminDatabase()
      .ref(`${ROOT}/${memberId}`)
      .set({ ...layout, updatedAt: new Date().toISOString() });
    return true;
  } catch (error) {
    console.error('saveAdminDashboardLayout failed:', error);
    return false;
  }
}

/** Drops the stored layout: the admin is back on the default one. */
export async function clearAdminDashboardLayout(memberId: string): Promise<boolean> {
  if (isMockMode || !SAFE_KEY.test(memberId)) return false;
  try {
    await getAdminDatabase().ref(`${ROOT}/${memberId}`).remove();
    return true;
  } catch (error) {
    console.error('clearAdminDashboardLayout failed:', error);
    return false;
  }
}
