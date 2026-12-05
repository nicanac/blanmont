'use server';

import { requireAdminSession } from '@/app/lib/auth/session';
import {
  clearAdminDashboardLayout,
  saveAdminDashboardLayout,
} from '@/app/lib/firebase/admin-dashboard-layout';
import { DashboardLayoutSchema, normalizeDashboardLayout } from './lib/dashboard-layout';

type Result = { success: true } | { success: false; error: string };

/**
 * Saves the session admin's own Quartier Général layout. Only full admins see the customisable
 * dashboard (delegated roles get DelegatedDashboard), so the guard is the admin session; a member
 * only ever writes their own layout (the id comes from the session, never from the client).
 */
export async function saveDashboardLayoutAction(layout: unknown): Promise<Result> {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return { success: false, error: 'Accès refusé.' };
  }
  const parsed = DashboardLayoutSchema.safeParse(layout);
  if (!parsed.success) return { success: false, error: 'Disposition invalide.' };
  const ok = await saveAdminDashboardLayout(session.id, normalizeDashboardLayout(parsed.data));
  return ok ? { success: true } : { success: false, error: 'Disposition gardée sur cet appareil seulement.' };
}

/** Back to the default layout for the session admin. */
export async function resetDashboardLayoutAction(): Promise<Result> {
  let session;
  try {
    session = await requireAdminSession();
  } catch {
    return { success: false, error: 'Accès refusé.' };
  }
  const ok = await clearAdminDashboardLayout(session.id);
  return ok ? { success: true } : { success: false, error: 'Disposition gardée sur cet appareil seulement.' };
}
