import React from 'react';
import { getTraces, toCatalogueItem } from '@/app/lib/firebase/traces';
import TracesAdminHub from './components/TracesAdminHub';
import TracesLibraryTable from './components/TracesLibraryTable';
import { toTraceLibraryRow, withRoutePreview } from './components/trace-library';

export const metadata = { title: 'Traces & Parcours · Admin' };

export const dynamic = 'force-dynamic';

/** /admin/traces: the command bar and its tools, then every trace of the catalogue with its edit link. */
export default async function AdminTracesPage(): Promise<React.ReactElement> {
  const traces = await getTraces();
  const rows = traces
    // The traces are already loaded in full: the slim catalogue projection adds a thumbnail and a profile.
    .map((trace) => withRoutePreview(toTraceLibraryRow(trace), toCatalogueItem(trace)))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  const validated = rows.filter((r) => r.status === 'done').length;
  const toReview = rows.length - validated;
  return (
    <TracesAdminHub
      legend={[
        {
          term: 'Catalogue',
          value: `${rows.length} parcours`,
          hint: `${validated} validé${validated > 1 ? 's' : ''}`,
        },
        ...(toReview > 0
          ? [{ term: 'À revoir', value: `${toReview} fiche${toReview > 1 ? 's' : ''}` }]
          : []),
      ]}
      library={<TracesLibraryTable rows={rows} />}
    />
  );
}
