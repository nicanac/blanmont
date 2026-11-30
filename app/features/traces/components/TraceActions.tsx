'use client';

import { ArrowDownTrayIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { mapLink } from '../lib/catalogue';
import TraceSharePanel from './TraceSharePanel';

interface TraceActionsProps {
  traceId: string;
  name: string;
  hasGpx: boolean;
  mapUrl?: string | null;
  distanceKm?: number | null;
  elevationM?: number | null;
}

/** File name for a downloaded route: "boucle_de_l_orne.gpx". */
export function gpxFileName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase();
  return `${base || 'parcours'}.gpx`;
}

/**
 * The actions of a route sheet: unified server GPX download (`/api/traces/[id]/gpx`),
 * online map link (named after its service), and QR/link share dialog.
 */
export default function TraceActions({
  traceId,
  name,
  hasGpx,
  mapUrl,
  distanceKm,
  elevationM,
}: TraceActionsProps): React.ReactElement {
  const map = mapLink(mapUrl);

  return (
    <div className="flex flex-wrap items-center gap-3">
      {hasGpx && (
        <a
          href={`/api/traces/${traceId}/gpx`}
          download={gpxFileName(name)}
          data-track="gpx-download"
          data-track-title={name}
          className={buttonVariants()}
        >
          <ArrowDownTrayIcon className="size-4" aria-hidden="true" />
          Télécharger le GPX
        </a>
      )}
      {map && (
        <a
          href={map.href}
          target="_blank"
          rel="noopener noreferrer"
          data-track="external-map"
          data-track-title={name}
          className={cn(buttonVariants({ variant: hasGpx ? 'outline' : 'default' }))}
        >
          {map.label}
          <ArrowTopRightOnSquareIcon className="size-4" aria-hidden="true" />
          <span className="sr-only"> (nouvel onglet)</span>
        </a>
      )}
      <TraceSharePanel
        traceId={traceId}
        name={name}
        hasGpx={hasGpx}
        distanceKm={distanceKm}
        elevationM={elevationM}
      />
    </div>
  );
}
