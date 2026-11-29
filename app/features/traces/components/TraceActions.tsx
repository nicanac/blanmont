'use client';

import polyline from '@mapbox/polyline';
import { toast } from 'sonner';
import { ArrowDownTrayIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { buildGpx } from '@/app/lib/gpx-build';
import { cn } from '@/app/utils/cn';
import { mapLink } from '../lib/catalogue';

interface TraceActionsProps {
  name: string;
  polyline?: string | null;
  gpxUrl?: string | null;
  mapUrl?: string | null;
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
 * The actions of a route sheet: « Télécharger le GPX » (built from the stored track, else
 * the stored GPX file) as the primary, and the route's online map, named after its service.
 * Renders nothing when the route has neither.
 */
export default function TraceActions({ name, polyline: encoded, gpxUrl, mapUrl }: TraceActionsProps): React.ReactElement | null {
  const map = mapLink(mapUrl);
  const file = gpxUrl?.trim() || null;
  const hasGpx = Boolean(encoded || file);
  if (!hasGpx && !map) return null;

  const downloadFromTrack = (): void => {
    try {
      const points = polyline.decode(encoded!).map(([lat, lon]) => [lon, lat]);
      const blob = new Blob([buildGpx(name, points)], { type: 'application/gpx+xml' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = gpxFileName(name);
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('GPX téléchargé.');
    } catch (error) {
      console.error('Failed to build the GPX', error);
      toast.error('Le GPX n’a pas pu être créé. Ouvrez la carte pour l’exporter.');
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      {encoded ? (
        <Button type="button" onClick={downloadFromTrack} data-track="gpx-download" data-track-title={name}>
          <ArrowDownTrayIcon className="size-4" aria-hidden="true" />
          Télécharger le GPX
        </Button>
      ) : (
        file && (
          <a
            href={file}
            download
            target="_blank"
            rel="noopener noreferrer"
            data-track="gpx-download"
            data-track-title={name}
            className={buttonVariants()}
          >
            <ArrowDownTrayIcon className="size-4" aria-hidden="true" />
            Télécharger le GPX
          </a>
        )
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
    </div>
  );
}
