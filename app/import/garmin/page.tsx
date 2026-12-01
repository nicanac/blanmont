import { redirect } from 'next/navigation';

/** The import moved into the back office (Traces & Parcours); old links and bookmarks land there. */
export default function GarminImportRedirect(): never {
    redirect('/admin/traces/import');
}
