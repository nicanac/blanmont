import type { Metadata } from 'next';
import { getTraceCatalogue } from '../lib/firebase';
import { getRideWeather } from '../lib/weather';
import TraceList, { type CatalogueWind } from '../features/traces/components/TraceList';
import { OG_IMAGE, SITE_URL } from '@/app/constants/site';

export const revalidate = 900;

export const metadata: Metadata = {
  title: 'Les parcours du peloton',
  description:
    'Catalogue des parcours du CC Saint-Martin Blanmont : distance, dénivelé, départ et direction, avec la carte et le GPX de chaque trace.',
  openGraph: {
    title: 'Les parcours du peloton | CC Saint-Martin Blanmont',
    description:
      'Explorez le catalogue des traces GPX du club cycliste de Blanmont (distance, dénivelé, carte et téléchargement GPX).',
    type: 'website',
    locale: 'fr_BE',
    url: `${SITE_URL}/traces`,
    images: [OG_IMAGE],
  },
};

function todayBrusselsIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Traces Listing Page.
 * Reads the slim route catalogue and live wind telemetry for Blanmont in parallel,
 * handing both to the client catalogue.
 */
export default async function TracesPage(): Promise<React.ReactElement> {
  const [catalogueResult, weatherResult] = await Promise.allSettled([
    getTraceCatalogue(),
    getRideWeather(todayBrusselsIso(), '09:00'),
  ]);

  const { traces, failed } =
    catalogueResult.status === 'fulfilled'
      ? catalogueResult.value
      : { traces: [], failed: true };

  const weather = weatherResult.status === 'fulfilled' ? weatherResult.value : null;
  const wind: CatalogueWind | null =
    weather && weather.isAvailable
      ? {
          speed: Math.round(weather.windSpeed),
          direction: Math.round(weather.windDirection),
          cardinal: weather.windCardinal,
        }
      : null;

  return <TraceList initialTraces={traces} loadFailed={failed} wind={wind} />;
}
