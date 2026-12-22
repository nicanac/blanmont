import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import polylineCodec from '@mapbox/polyline';
import { ArrowTopRightOnSquareIcon, StarIcon } from '@heroicons/react/20/solid';
import { getTrace, getTraces } from '../../lib/firebase';
import { decimate } from '../../lib/polyline';
import { SheetHeader, type SheetLegendRow } from '../../components/carte/SheetHeader';
import { StreamedValue } from '../../components/carte/Streamed';
import { parseDirection } from '../../utils/direction';
import { formatKm, formatMeters, formatNumber } from '../../utils/format';
import { formatShortDate } from '../../utils/date';
import {
  estimateGroupDurations,
  mapLink,
  parseSurface,
  traceDisplayName,
  traceEndpoints,
  tracePhoto,
} from '../../features/traces/lib/catalogue';
import TraceActions from '../../features/traces/components/TraceActions';
import TraceInteractiveRoute from '../../features/traces/components/TraceInteractiveRoute';
import TraceKeyPoints from '../../features/traces/components/TraceKeyPoints';
import { placeAlong } from '../../features/planner/lib/key-points';
import BackToCatalogue from '../../features/traces/components/BackToCatalogue';
import RatingDistribution from '../../features/traces/components/RatingDistribution';
import TraceRides from '../../features/traces/components/TraceRides';
import TraceAlbums from '../../features/traces/components/TraceAlbums';
import FeedbackForm from './FeedbackForm';
import FeedbackList from './FeedbackList';
import AdminTraceTools from './AdminTraceTools';
import { decodeRoute, loadRouteWind, loadTraceLinks, loadTraceReviews, todayBrusselsIso } from './sheet-data';
import {
  FeedbackFormSkeleton,
  ReviewsAverageSkeleton,
  ReviewsSkeleton,
  TraceRidesSkeleton,
  sectionTitle,
} from './sheet-skeletons';
import { OG_IMAGE } from '@/app/constants/site';
import { canOptimizeImage } from '@/app/lib/image-optimizable';

// Revalidate hourly (mutating actions bust via revalidateTag('traces', { expire: 0 }))
export const revalidate = 3600;

function decimateRoutePolyline(encoded?: string, maxPoints = 450): string | undefined {
  if (!encoded) return undefined;
  try {
    const coords = polylineCodec.decode(encoded) as [number, number][];
    if (coords.length <= maxPoints) return encoded;
    return polylineCodec.encode(decimate(coords, maxPoints));
  } catch {
    return encoded;
  }
}

// Enable static generation for known paths (optional, but good for performance)
export async function generateStaticParams(): Promise<{ id: string }[]> {
  const traces = await getTraces();
  return traces.map((trace) => ({
    id: trace.id,
  }));
}

export async function generateMetadata(props: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await props.params;
  const trace = await getTrace(id);
  if (!trace) return { title: 'Parcours introuvable' };
  const name = traceDisplayName(trace.name);
  const km = formatKm(trace.distance);
  const dplus = formatMeters(trace.elevation);
  const facts = [km && `${km} km`, dplus && `${dplus} m D+`, traceEndpoints(trace.start, trace.end)]
    .filter(Boolean)
    .join(' · ');
  const ogPhoto =
    tracePhoto(trace.photoUrl) ??
    (trace.polyline?.trim() ? `/api/traces/${trace.id}/map-image` : null);
  const descText = facts
    ? `${name}\u00a0: ${facts}. Parcours du CC Saint-Martin Blanmont.`
    : `${name}, parcours du CC Saint-Martin Blanmont.`;
  return {
    title: name,
    description: descText,
    openGraph: {
      title: name,
      description: descText,
      images: ogPhoto ? [{ url: ogPhoto, alt: `Aperçu du parcours ${name}` }] : [OG_IMAGE],
    },
  };
}

/**
 * Route sheet (/traces/[id]): the cartouche carries the facts and the two actions
 * (GPX, online map), the body shows the route, the calendar rides that follow it, its photos and
 * gallery albums (linked to the trace or its rides, then suggested) and the members' reviews.
 * Static (ISR); everything that depends on the visitor (review form, own-review edit,
 * admin tools) is decided client-side from the session and re-checked by the server actions.
 *
 * Only the trace (cached) is awaited: the cartouche, the map and the profile render at once.
 * Today's wind (Open-Meteo), the calendar rides and albums, and the reviews are started here and
 * stream into their own `<Suspense>` part behind a skeleton of the same shape, which also lets
 * React hydrate each part on its own instead of the whole sheet in one long task.
 *
 * @param props.params - Route parameters containing the trace `id`.
 */
export default async function TraceDetailPage(props: { params: Promise<{ id: string }> }): Promise<React.ReactElement> {
  const params = await props.params;
  const trace = await getTrace(params.id);

  if (!trace) {
    notFound();
  }

  const name = traceDisplayName(trace.name);
  const km = formatKm(trace.distance);
  const dplus = formatMeters(trace.elevation);
  const surface = parseSurface(trace.surface, {
    surfaceType: trace.surfaceType,
    roadCondition: trace.roadCondition,
  });
  const direction = parseDirection(trace.direction);
  const endpoints = traceEndpoints(trace.start, trace.end);
  const photo = tracePhoto(trace.photoUrl);
  const map = mapLink(trace.mapUrl);
  const hasGpx = Boolean(trace.gpxStorageUrl || trace.gpxContent || trace.gpxUrl || trace.polyline);
  const groupDurations = estimateGroupDurations(trace.distance, trace.elevation);

  const todayIso = todayBrusselsIso();
  // Started now, read by the parts below: none of them holds the sheet.
  const line = decodeRoute(trace.polyline);
  const windReading = loadRouteWind(line, todayIso);
  const keyPoints = placeAlong(line, trace.keyPoints ?? []);
  const links = loadTraceLinks(trace, todayIso);
  const reviews = loadTraceReviews(trace.id);

  const facts = [
    km && `${km} km`,
    dplus && `${dplus} m D+`,
    direction && `cap au ${direction.label}`,
  ].filter(Boolean);
  const ctaSummary = hasGpx && map
    ? 'Ouvrez la carte ou téléchargez le GPX, puis donnez votre avis au peloton.'
    : hasGpx
      ? 'Téléchargez le GPX, puis donnez votre avis au peloton.'
      : map
        ? 'Consultez la carte en ligne, puis donnez votre avis au peloton.'
        : 'Donnez votre avis au peloton.';
  const description =
    trace.description?.trim() ||
    `${endpoints ?? 'Parcours du club'}${facts.length ? `, ${facts.join(', ')}` : ''}. ${ctaSummary}`;

  const legend: SheetLegendRow[] = [
    { term: 'Distance', value: km ? `${km} km` : '—' },
    { term: 'Dénivelé', value: dplus ? `${dplus} m D+` : '—' },
    ...(direction ? [{ term: 'Direction', value: direction.label }] : []),
    ...(endpoints ? [{ term: 'Départ', value: endpoints }] : []),
    ...(surface ? [{ term: surface.score !== null ? 'Revêtement' : 'Terrain', value: surface.label }] : []),
    ...(trace.lastDone ? [{ term: 'Dernière sortie', value: formatShortDate(trace.lastDone) }] : []),
  ];

  const previews = (trace.photoPreviews ?? []).filter(Boolean);

  return (
    <div className="min-h-screen bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      <SheetHeader
        sheet="Parcours & GPX"
        focus={{ x: 50, y: 50 }}
        title={name}
        description={description}
        legend={legend}
        actions={
          <TraceActions
            traceId={trace.id}
            name={name}
            hasGpx={hasGpx}
            mapUrl={trace.mapUrl}
            distanceKm={trace.distance}
            elevationM={trace.elevation}
          />
        }
      />

      <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <BackToCatalogue />

        <div className="mt-4 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-12 lg:col-span-8">
            <TraceInteractiveRoute
              name={name}
              polyline={decimateRoutePolyline(trace.polyline)}
              bounds={trace.bounds}
              elevationProfile={trace.elevationProfile}
              photo={photo}
              distanceKm={trace.distance}
              elevationM={trace.elevation}
              directionLabel={direction?.label}
              endpoints={endpoints}
              routeBearing={direction?.bearing ?? null}
              windReading={windReading}
              keyPoints={keyPoints}
            />

            <TraceKeyPoints points={keyPoints} titleClass={sectionTitle} />

            {groupDurations.length > 0 && (
              <section aria-labelledby="trace-temps-groupes" className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 id="trace-temps-groupes" className={sectionTitle}>
                    Temps estimés par groupe
                  </h2>
                  <p className="text-xs text-ink-3 dark:text-snow-3">
                    Allure moyenne incluant le dénivelé
                  </p>
                </div>
                <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {groupDurations.map((g) => (
                    <div
                      key={g.code}
                      className="rounded-md border border-line bg-white px-3.5 py-3 dark:border-night-line dark:bg-night-2"
                    >
                      <dt className="font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                        {g.label}
                      </dt>
                      <dd className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
                        <span className="font-wide text-lg font-extrabold text-ink dark:text-snow">
                          {g.duration}
                        </span>
                        <span className="font-narrow text-xs text-ink-3 dark:text-snow-3">
                          {formatNumber(g.speedKmh, 1)}&nbsp;km/h
                        </span>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            <StreamedValue value={links} fallback={<TraceRidesSkeleton />}>
              {({ rides }) => (
                <div className="sheet-reveal">
                  <TraceRides rides={rides} todayIso={todayIso} />
                </div>
              )}
            </StreamedValue>

            {(previews.length > 0 || trace.photoAlbumUrl) && (
              <section aria-labelledby="trace-photos" className="space-y-4">
                <div className="flex flex-wrap items-baseline justify-between gap-3">
                  <h2 id="trace-photos" className={sectionTitle}>
                    Photos de la sortie
                  </h2>
                  {trace.photoAlbumUrl && (
                    <a
                      href={trace.photoAlbumUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink underline decoration-line underline-offset-4 hover:decoration-ink dark:text-snow dark:decoration-night-line dark:hover:decoration-snow"
                    >
                      Voir l’album
                      <ArrowTopRightOnSquareIcon className="size-4" aria-hidden="true" />
                      <span className="sr-only"> (nouvel onglet)</span>
                    </a>
                  )}
                </div>
                {previews.length > 0 && (
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {previews.map((url, i) => (
                      <li key={url} className="relative aspect-square overflow-hidden rounded-sm bg-paper-2 dark:bg-night-3">
                        <Image
                          src={url}
                          alt={`Photo ${i + 1} de la sortie`}
                          fill
                          unoptimized={!canOptimizeImage(url)}
                          sizes="(max-width: 640px) 50vw, 25vw"
                          className="object-cover"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {/* No placeholder: most traces have no album, and a block that never comes would
                push the reviews around. Below the fold: rendered when scrolled near. */}
            <StreamedValue value={links}>
              {({ albums }) =>
                (albums.linked.length > 0 || albums.suggested.length > 0) && (
                  <div className="sheet-reveal sheet-deferred">
                    <TraceAlbums albums={albums} />
                  </div>
                )
              }
            </StreamedValue>

            <section aria-labelledby="trace-avis" className="sheet-deferred space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id="trace-avis" className={sectionTitle}>
                  Avis du peloton
                </h2>
                <StreamedValue value={reviews} fallback={<ReviewsAverageSkeleton />}>
                  {({ average, feedback }) =>
                    average !== null && (
                      <p className="sheet-reveal inline-flex items-center gap-1.5 font-narrow text-sm font-bold tabular-nums text-ink-2 dark:text-snow-2">
                        <StarIcon className="size-4 text-ambre" aria-hidden="true" />
                        {formatNumber(average, 1)}
                        <span className="sr-only"> sur 5</span>
                        <span className="font-normal text-ink-3 dark:text-snow-3">
                          · {feedback.length} avis
                        </span>
                      </p>
                    )
                  }
                </StreamedValue>
              </div>
              <StreamedValue value={reviews} fallback={<ReviewsSkeleton />}>
                {({ feedback, authors }) => (
                  <div className="sheet-reveal space-y-4">
                    <RatingDistribution ratings={feedback.map((f) => f.rating)} />
                    <FeedbackList feedbackList={feedback} authors={authors} />
                  </div>
                )}
              </StreamedValue>
            </section>
          </div>

          <aside className="space-y-6 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
            <section aria-labelledby="trace-donner-avis" className="rounded-md border border-line bg-white p-5 dark:border-night-line dark:bg-night-2">
              <h2 id="trace-donner-avis" className={`${sectionTitle} mb-1`}>
                Donner votre avis
              </h2>
              <p className="mb-4 text-sm text-ink-3 dark:text-snow-3">Vous avez roulé ce parcours ? Le peloton vous lit.</p>
              <StreamedValue value={reviews} fallback={<FeedbackFormSkeleton />}>
                {({ feedback }) => <FeedbackForm traceId={trace.id} feedbackList={feedback} />}
              </StreamedValue>
            </section>

            <AdminTraceTools traceId={trace.id} />
          </aside>
        </div>
      </div>
    </div>
  );
}
