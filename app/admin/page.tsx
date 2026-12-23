import React from 'react';
import { getSessionUser, isSessionAdmin } from '../lib/auth/session';
import { allowedAdminSections } from '../lib/auth/admin-access';
import DelegatedDashboard from './components/DelegatedDashboard';
import AdminDashboard from './components/AdminDashboard';
import { loadAdminDashboardData } from './lib/dashboard-data';
import { loadDelegatedDashboardData } from './lib/delegated-dashboard-data';
import { getAdminDashboardLayout } from '../lib/firebase/admin-dashboard-layout';

export const metadata = { title: 'Tableau de bord · Admin' };

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ acces?: string }>;
}): Promise<React.ReactElement> {
  // Delegated roles (proxy.ts let them in with ≥ 1 section) never load the club-wide widgets below.
  const session = await getSessionUser();
  if (!isSessionAdmin(session)) {
    const [{ acces }, sections] = await Promise.all([searchParams, allowedAdminSections(session)]);
    // Each panel is read for the role's own sections only (the bank for commandes, the stock for equipements…).
    const data = await loadDelegatedDashboardData(sections);
    return <DelegatedDashboard sections={sections} denied={acces === 'refuse'} data={data} />;
  }

  const [data, layout] = await Promise.all([
    loadAdminDashboardData(),
    session ? getAdminDashboardLayout(session.id) : Promise.resolve(null),
  ]);
  return <AdminDashboard data={data} layout={layout} />;
}
