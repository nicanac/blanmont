import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTrace, getTraces } from '../../lib/firebase';
import { formatKm, formatMeters } from '../../utils/format';
import { traceDisplayName, traceEndpoints, tracePhoto } from '../../features/traces/lib/catalogue';
import { placeAlong } from '../../features/planner/lib/key-points';
import { decodeRoute, loadRouteWind, loadTraceLinks, loadTraceReviews, todayBrusselsIso } from './sheet-data';
import TraceSheet from './TraceSheet';
import { OG_IMAGE } from '@/app/constants/site';

// Revalidate hourly (mutating actions bust via revalidateTag('traces', { expire: 0 }))
export const revalidate = 3600;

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

  const todayIso = todayBrusselsIso();
  // Started now, read by the parts below: none of them holds the sheet.
  const line = decodeRoute(trace.polyline);
  const windReading = loadRouteWind(line, todayIso);
  const keyPoints = placeAlong(line, trace.keyPoints ?? []);
  const links = loadTraceLinks(trace, todayIso);
  const reviews = loadTraceReviews(trace.id);

  return (
    <TraceSheet
      trace={trace}
      todayIso={todayIso}
      windReading={windReading}
      keyPoints={keyPoints}
      links={links}
      reviews={reviews}
    />
  );
}
