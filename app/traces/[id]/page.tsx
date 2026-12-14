import type { Metadata } from 'next';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import polylineCodec from '@mapbox/polyline';
import { ArrowTopRightOnSquareIcon, StarIcon } from '@heroicons/react/20/solid';
import {
  getTrace,
  getTraces,
  getMembers,
  getFeedbackForTrace,
  getCalendarEvents,
  getPhotoAlbums,
} from '../../lib/firebase';
import { albumsForSheet, albumsForTrace, ridesForTrace } from '../../lib/trace-links';
import { fetchWindAlong, getRideWeather } from '../../lib/weather';
import { decimate } from '../../lib/polyline';
import { withLivePhotos } from '../../lib/avatar';
import { SheetHeader, type SheetLegendRow } from '../../components/carte/SheetHeader';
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
import { arrivalHour, windArrows, windMarks, windShares } from '../../features/traces/lib/wind-along';
import TraceActions from '../../features/traces/components/TraceActions';
import TraceInteractiveRoute from '../../features/traces/components/TraceInteractiveRoute';
import BackToCatalogue from '../../features/traces/components/BackToCatalogue';
import RatingDistribution from '../../features/traces/components/RatingDistribution';
import TraceRides from '../../features/traces/components/TraceRides';
import TraceAlbums from '../../features/traces/components/TraceAlbums';
import FeedbackForm from './FeedbackForm';
import FeedbackList, { type ReviewAuthor } from './FeedbackList';
import AdminTraceTools from './AdminTraceTools';
import { OG_IMAGE } from '@/app/constants/site';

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

const sectionTitle = 'font-semiwide text-lg font-extrabold text-ink dark:text-snow';

function todayBrusselsIso(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Brussels',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/** Today's wind at Blanmont for the 9:00 departure, or null when the forecast is unavailable. */
async function routeWind(): Promise<{ speed: number; direction: number; cardinal: string } | null> {
  try {
    const weather = await getRideWeather(todayBrusselsIso(), '09:00');
    return weather && weather.isAvailable
      ? {
          speed: Math.round(weather.windSpeed),
          direction: Math.round(weather.windDirection),
          cardinal: weather.windCardinal,
        }
      : null;
  } catch {
    return null;
  }
}

function decodeRoute(encoded?: string): [number, number][] {
  if (!encoded) return [];
  try {
    return (polylineCodec.decode(encoded) as [number, number][]).filter(
      ([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon)
    );
  } catch {
    return [];
  }
}

/**
 * Route sheet (/traces/[id]): the cartouche carries the facts and the two actions
 * (GPX, online map), the body shows the route, the calendar rides that follow it, its photos and
 * gallery albums (linked to the trace or its rides, then suggested) and the members' reviews.
 * Static (ISR); everything that depends on the visitor (review form, own-review edit,
 * admin tools) is decided client-side from the session and re-checked by the server actions.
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
  // Today's wind along the route: a mark every 10 km, read against the forecast at that place and
  // at the hour the riders get there (9:00 start, club pace); the day's wind at Blanmont stands
  // in where the along-route forecast is missing.
  const routePoints = decodeRoute(trace.polyline);
  const marks = windMarks(routePoints);
  const [feedbackList, wind, events, galleryAlbums, perMarkWind] = await Promise.all([
    getFeedbackForTrace(trace.id),
    routeWind(),
    getCalendarEvents(),
    getPhotoAlbums(),
    marks.length
      ? fetchWindAlong(marks.map((m) => ({ lat: m.lat, lon: m.lon, hour: arrivalHour(m.km) })), todayIso)
      : Promise.resolve(null),
  ]);
  const arrows = windArrows(
    marks,
    perMarkWind,
    wind ? { fromDeg: wind.direction, speedKmh: wind.speed } : null
  );
  const shares = arrows.length ? windShares(routePoints, arrows) : null;
  // Rides that follow this trace and the albums of those rides (linked, then suggested).
  const rides = ridesForTrace(trace.id, events, todayIso);
  const albums = albumsForSheet(albumsForTrace({ trace, rides, albums: galleryAlbums }));
  // Overlay the member record's current photo on every review: the copy saved on a review
  // comes from the login cookie at write time and goes stale after a portrait update (#528).
  const members = feedbackList.length > 0 ? await getMembers() : [];
  const liveFeedback = withLivePhotos(feedbackList, members);
  const membersById = new Map(members.map((m) => [m.id, m]));
  const authors: Record<string, ReviewAuthor> = {};
  for (const fb of liveFeedback) {
    if (!fb.memberId) continue;
    const member = membersById.get(fb.memberId);
    const authorName = member?.name || fb.memberName;
    if (!authorName) continue;
    authors[fb.memberId] = fb.memberPhotoUrl
      ? { name: authorName, photoUrl: fb.memberPhotoUrl }
      : { name: authorName };
  }
  const average = feedbackList.length
    ? feedbackList.reduce((sum, f) => sum + (Number(f.rating) || 0), 0) / feedbackList.length
    : null;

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
              wind={wind}
              windArrows={arrows}
              windShares={shares}
            />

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

            <TraceRides rides={rides} todayIso={todayIso} />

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
                          unoptimized
                          sizes="(max-width: 640px) 50vw, 25vw"
                          className="object-cover"
                        />
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <TraceAlbums albums={albums} />

            <section aria-labelledby="trace-avis" className="space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 id="trace-avis" className={sectionTitle}>
                  Avis du peloton
                </h2>
                {average !== null && (
                  <p className="inline-flex items-center gap-1.5 font-narrow text-sm font-bold tabular-nums text-ink-2 dark:text-snow-2">
                    <StarIcon className="size-4 text-ambre" aria-hidden="true" />
                    {formatNumber(average, 1)}
                    <span className="sr-only"> sur 5</span>
                    <span className="font-normal text-ink-3 dark:text-snow-3">
                      · {feedbackList.length} avis
                    </span>
                  </p>
                )}
              </div>
              <RatingDistribution ratings={liveFeedback.map((f) => f.rating)} />
              <FeedbackList feedbackList={liveFeedback} authors={authors} />
            </section>
          </div>

          <aside className="space-y-6 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
            <section aria-labelledby="trace-donner-avis" className="rounded-md border border-line bg-white p-5 dark:border-night-line dark:bg-night-2">
              <h2 id="trace-donner-avis" className={`${sectionTitle} mb-1`}>
                Donner votre avis
              </h2>
              <p className="mb-4 text-sm text-ink-3 dark:text-snow-3">Vous avez roulé ce parcours ? Le peloton vous lit.</p>
              <FeedbackForm traceId={trace.id} feedbackList={liveFeedback} />
            </section>

            <AdminTraceTools traceId={trace.id} />
          </aside>
        </div>
      </div>
    </div>
  );
}
