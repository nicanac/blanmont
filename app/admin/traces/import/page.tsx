import { redirect } from 'next/navigation';

/**
 * Folded into « Ajouter une trace » (`/admin/add-trace`), which takes a Strava, Komoot or Garmin Connect
 * link or a GPX file in one flow. Old links, bookmarks and the manual land there.
 */
export default function AdminTraceImportRedirect(): never {
    redirect('/admin/add-trace');
}
