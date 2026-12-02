import { redirect } from 'next/navigation';

/** The V2 preview became the dashboard: old links to /admin/v2 land on /admin. */
export default function AdminDashboardV2Redirect(): never {
  redirect('/admin');
}
