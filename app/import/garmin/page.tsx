import { redirect } from 'next/navigation';

/** The import lives in the back office (« Ajouter une trace »); old links and bookmarks land there. */
export default function GarminImportRedirect(): never {
    redirect('/admin/add-trace');
}
