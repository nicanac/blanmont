/** The five routes of the practice club: real roads around Blanmont, invented names. */
import loops from '@/app/data/brevet-loops.json';

export type LoopId = keyof typeof loops;
export const LOOPS = loops;
export const TRACE_PREFIX = 'brevet-';

/** The line of a practice route from its trace id (`brevet-orne`), or null for a route of the club. */
export function practicePolyline(traceId: string): string | null {
  const loop = traceId.startsWith(TRACE_PREFIX) ? traceId.slice(TRACE_PREFIX.length) : '';
  return Object.hasOwn(loops, loop) ? loops[loop as LoopId].polyline : null;
}
