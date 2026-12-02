/**
 * Admin dashboard version switch — shared settings contract (safe for client and server).
 * Stored in RTDB node `admin-dashboard-settings`; toggled by the site owner in /admin/settings.
 */
export type AdminDashboardVersion = 'v1' | 'v2';

export interface AdminDashboardSettings {
  version: AdminDashboardVersion;
  updatedAt: string;
  updatedBy?: string;
}

export const ADMIN_DASHBOARD_VERSIONS = ['v1', 'v2'] as const;

export const DEFAULT_ADMIN_DASHBOARD_SETTINGS: AdminDashboardSettings = {
  version: 'v1',
  updatedAt: '',
};

/** Coerces untrusted RTDB data into a valid settings object (fails closed to `'v1'`). */
export function normalizeAdminDashboardSettings(input: unknown): AdminDashboardSettings {
  if (!input || typeof input !== 'object') {
    return { ...DEFAULT_ADMIN_DASHBOARD_SETTINGS };
  }
  const data = input as Record<string, unknown>;
  const version: AdminDashboardVersion =
    data.version === 'v2' || data.version === 'v1' ? data.version : 'v1';
  const result: AdminDashboardSettings = {
    version,
    updatedAt: typeof data.updatedAt === 'string' ? data.updatedAt : '',
  };
  if (typeof data.updatedBy === 'string') {
    result.updatedBy = data.updatedBy;
  }
  return result;
}
