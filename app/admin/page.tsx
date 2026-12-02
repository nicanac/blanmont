import React from 'react';
import { getSessionUser, isSessionAdmin } from '../lib/auth/session';
import { allowedAdminSections } from '../lib/auth/admin-access';
import DelegatedDashboard from './components/DelegatedDashboard';
import AdminDashboard from './components/AdminDashboard';
import { loadAdminDashboardData } from './lib/dashboard-data';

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

  return <AdminDashboard data={await loadAdminDashboardData()} />;
}
