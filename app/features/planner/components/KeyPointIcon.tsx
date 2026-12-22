import { cn } from '@/app/utils/cn';
import type { KeyPointKind } from '../lib/key-points';

/** Pictograms of the key points, drawn like the route sheet's marks: 24 px, one 2 px stroke. */
const PATHS: Record<KeyPointKind, string> = {
  eau: 'M12 3.5s5.5 6.3 5.5 10.5a5.5 5.5 0 0 1-11 0C6.5 9.8 12 3.5 12 3.5Z',
  ravito: 'M7 3v18M4 3v4.5a3 3 0 0 0 6 0V3M17 21V3c-2.2 1.2-3.5 4.4-3.5 8.5H17',
  cafe: 'M4.5 9h11v5.5a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4ZM15.5 10.5H17a2.5 2.5 0 0 1 0 5h-1.5M8 3.5v2.5M12 3.5v2.5',
  autre: 'M6.5 21V4h11l-3 4 3 4h-11',
};

/** Ink of each kind: solid for a point of the route, outlined for a proposal. */
const SOLID: Record<KeyPointKind, string> = {
  eau: 'border-paper bg-hydro text-white dark:border-night',
  ravito: 'border-paper bg-vert text-white dark:border-night',
  cafe: 'border-paper bg-bistre text-white dark:border-night',
  autre: 'border-paper bg-ink text-white dark:border-night dark:bg-snow dark:text-night',
};
const OUTLINE: Record<KeyPointKind, string> = {
  eau: 'border-hydro bg-paper text-hydro',
  ravito: 'border-vert bg-paper text-vert',
  cafe: 'border-bistre bg-paper text-bistre',
  autre: 'border-ink bg-paper text-ink',
};

const markClass = (kind: KeyPointKind, proposed: boolean): string =>
  cn('grid shrink-0 place-items-center rounded-md border-2', proposed ? `size-6 border-dashed ${OUTLINE[kind]}` : `size-7 ${SOLID[kind]}`);

/** The mark of a key point in a list. */
export function KeyPointIcon({ kind, proposed = false }: { kind: KeyPointKind; proposed?: boolean }): React.ReactElement {
  return (
    <span className={markClass(kind, proposed)} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={PATHS[kind]} />
      </svg>
    </span>
  );
}

/** The same mark as HTML, for a Leaflet `divIcon` (static strings only, never a name). */
export function keyPointIconHtml(kind: KeyPointKind, proposed = false): { html: string; size: number } {
  return {
    size: proposed ? 24 : 28,
    html:
      `<span class="${markClass(kind, proposed)}">` +
      `<svg viewBox="0 0 24 24" class="size-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${PATHS[kind]}"/></svg></span>`,
  };
}
