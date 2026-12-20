import { redirect } from 'next/navigation';

/**
 * The Strava-only import shell is gone: « Ajouter une trace » reads a Strava link like any other link
 * and asks for the Strava connection itself when it is needed.
 */
export default function StravaImportRedirect(): never {
    redirect('/admin/add-trace');
}
