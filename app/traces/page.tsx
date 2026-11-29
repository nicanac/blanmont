import type { Metadata } from 'next';
import { getTraceCatalogue } from '../lib/firebase';
import TraceList from '../features/traces/components/TraceList';

export const revalidate = 60;

export const metadata: Metadata = {
  title: 'Les parcours du peloton',
  description:
    'Catalogue des parcours du CC Saint-Martin Blanmont : distance, dénivelé, départ et direction, avec la carte et le GPX de chaque trace.',
};

/**
 * Traces Listing Page.
 * Reads the route catalogue (cached 5 minutes, a failed read is not cached) and hands it
 * to the client catalogue, which filters, sorts and keeps its state in the URL.
 */
export default async function TracesPage(): Promise<React.ReactElement> {
  const { traces, failed } = await getTraceCatalogue();

  return <TraceList initialTraces={traces} loadFailed={failed} />;
}
