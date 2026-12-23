import React from 'react';
import territory from '@/app/data/territory.json';
import { getTraces } from '@/app/lib/firebase/traces';
import type { LatLon } from '@/app/features/planner/lib/geo';
import RoutePlanner, { type PlannerTraceOption } from './components/RoutePlanner';

export const metadata = { title: 'Planificateur de parcours · Admin' };

export const dynamic = 'force-dynamic';

/**
 * /admin/traces/planificateur: the route planner (Traces section). The catalogue traces that have
 * a line can be loaded into it; `?trace=<id>` opens one directly.
 */
export default async function RoutePlannerPage({
  searchParams,
}: {
  searchParams: Promise<{ trace?: string | string[] }>;
}): Promise<React.ReactElement> {
  const [traces, params] = await Promise.all([getTraces(), searchParams]);
  const options: PlannerTraceOption[] = traces
    .filter((t) => Boolean(t.polyline))
    .map((t) => ({ id: t.id, name: t.name, distanceKm: Number(t.distance) || 0 }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
  const asked = typeof params.trace === 'string' ? params.trace : undefined;
  const known = asked !== undefined && options.some((t) => t.id === asked);
  const home: LatLon = [territory.center.lat, territory.center.lon];
  return (
    <RoutePlanner
      home={home}
      traces={options}
      initialTraceId={known ? asked : undefined}
      unknownTrace={Boolean(asked) && !known}
    />
  );
}
