import React from 'react';
import { getSessionUser, isSessionAdmin } from '../lib/auth/session';
import { allowedAdminSections } from '../lib/auth/admin-access';
import { getAdminDashboardSettings } from '../lib/firebase/dashboard-settings';
import DelegatedDashboard from './components/DelegatedDashboard';
import AdminDashboardV1 from './components/AdminDashboardV1';
import AdminDashboardV2 from './components/AdminDashboardV2';
import {
  loadAdminDashboardV1Data,
  loadAdminDashboardV2Data,
} from './lib/dashboard-data';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ acces?: string }>;
}): Promise<React.ReactElement> {
  // Delegated roles (proxy.ts let them in with ≥ 1 section) never load the club-wide widgets below.
  const session = await getSessionUser();
  if (!isSessionAdmin(session)) {
    const { acces } = await searchParams;
    return (
      <DelegatedDashboard
        sections={await allowedAdminSections(session)}
        denied={acces === 'refuse'}
      />
    );
  }

  const dashboardSettings = await getAdminDashboardSettings();
  if (dashboardSettings.version === 'v2') {
    const data = await loadAdminDashboardV2Data();
    return <AdminDashboardV2 data={data} />;
  }

  const data = await loadAdminDashboardV1Data();
  return <AdminDashboardV1 data={data} />;
}
