/** The answer to a pasted route link during a practice: always the same route, on the club's real roads. */
import { LOOPS } from '@/app/lib/brevet/loops';
import type { TraceLinkPrefill } from '@/app/features/admin/trace-link';

export const practicePrefill = (url: string): TraceLinkPrefill => ({
  source: 'garmin',
  url,
  name: 'Mellery par les villages',
  distanceKm: LOOPS.mellery.km,
  elevationM: LOOPS.mellery.climb,
  direction: 'South-West',
  start: 'Blanmont',
  end: 'Blanmont',
  surfaceType: 'route',
  polyline: LOOPS.mellery.polyline,
});
