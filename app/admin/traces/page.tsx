import React from 'react';
import { getTraces } from '@/app/lib/firebase/traces';
import TracesAdminHub from './components/TracesAdminHub';
import TracesLibraryTable from './components/TracesLibraryTable';
import { toTraceLibraryRow } from './components/trace-library';

export const dynamic = 'force-dynamic';

/** /admin/traces: the tool cards, then every trace of the catalogue with its edit link. */
export default async function AdminTracesPage(): Promise<React.ReactElement> {
  const traces = await getTraces();
  const rows = traces
    .map(toTraceLibraryRow)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  return <TracesAdminHub library={<TracesLibraryTable rows={rows} />} />;
}
