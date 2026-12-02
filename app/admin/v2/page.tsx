import React from 'react';
import { redirect } from 'next/navigation';
import { getSessionUser, isSessionAdmin } from '@/app/lib/auth/session';
import { getAdminDashboardSettings } from '@/app/lib/firebase/dashboard-settings';
import AdminDashboardV2 from '../components/AdminDashboardV2';
import { loadAdminDashboardV2Data } from '../lib/dashboard-data';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardV2Page(): Promise<React.ReactElement> {
  const [session, settings] = await Promise.all([
    getSessionUser(),
    getAdminDashboardSettings(),
  ]);

  if (!isSessionAdmin(session) || settings.version !== 'v2') {
    redirect('/admin');
  }

  const data = await loadAdminDashboardV2Data();
  return <AdminDashboardV2 data={data} />;
}
