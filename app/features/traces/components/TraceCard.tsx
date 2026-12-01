'use client';

import { useMemo } from 'react';
import Link from 'next/link';
import { ArrowDownTrayIcon, StarIcon } from '@heroicons/react/20/solid';
import { buttonVariants } from '@/app/components/ui/Button';
import { formatKm, formatMeters, formatNumber } from '@/app/utils/format';
import { cn } from '@/app/utils/cn';
import {
  buildEntries,
  traceCardPhoto,
  windCompatibility,
  type AnyCatalogueTrace,
  type CatalogueEntry,
} from '../lib/catalogue';
import TraceArtwork from './TraceArtwork';

interface TraceCardProps {
  trace: AnyCatalogueTrace;
  /** Pre-normalised entry (the catalogue builds them once for all cards). */
  entry?: CatalogueEntry;
  /** Live wind telemetry, used to mark routes with a tailwind home. */
  wind?: { speed: number; direction: number; cardinal: string } | null;
  /** True for the first 1-2 above-the-fold cards to boost LCP image fetch priority. */
  priority?: boolean;
  className?: string;
  children?: React.ReactNode;
  /** Replaces the default footer (the GPX download when the route has a file). */
  footer?: React.ReactNode;
  imageOverlay?: React.ReactNode;
}

/** A drawn compass arrow pointing along the route's outbound bearing. */
export function BearingArrow({ bearing, className }: { bearing: number; className?: string }): React.ReactElement {
  return (
    <svg viewBox="0 0 16 16" className={cn('size-3.5 shrink-0', className)} aria-hidden="true" focusable="false">
      <g transform={`rotate(${bearing} 8 8)`}>
        <path d="M8 1.5 12 9.5 8 7.6 4 9.5Z" fill="currentColor" />
        <line x1="8" y1="7.6" x2="8" y2="14.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </g>
    </svg>
  );
}

/** One metric of the card legend; an unknown value prints a dash, read as "non renseigné". */
function Metric({ term, value, unit, tone }: { term: string; value: string | null; unit: string; tone?: string }): React.ReactElement {
  return (
    <div className="min-w-0">
      <dt className="font-narrow text-[11px] font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">{term}</dt>
      <dd className={cn('mt-0.5 font-narrow text-xl font-extrabold leading-none tabular-nums', tone ?? 'text-ink dark:text-snow')}>
        {value ?? (
          <>
            <span aria-hidden="true" className="text-ink-3 dark:text-snow-3">—</span>
            <span className="sr-only">non renseigné</span>
          </>
        )}
        {value && <span className="ml-1 text-xs font-semibold text-ink-3 dark:text-snow-3">{unit}</span>}
      </dd>
    </div>
  );
}

/**
 * A route of the catalogue: picture (photo or drawn track), name, where it starts,
 * distance and climb. The whole card opens the route sheet.
 */
export default function TraceCard({
  trace,
  entry: given,
  wind,
  priority = false,
  className,
  children,
  footer,
  imageOverlay,
}: TraceCardProps): React.ReactElement {
  const entry = useMemo(() => given ?? buildEntries([trace])[0], [given, trace]);
  const cardPhoto = useMemo(() => traceCardPhoto(entry.photo), [entry.photo]);
  const generatedMapPhoto = trace.polyline ? `/api/traces/${trace.id}/map-image` : null;
  const primaryPhoto = cardPhoto ?? generatedMapPhoto;
  const fallbackPhoto = cardPhoto && generatedMapPhoto ? generatedMapPhoto : null;
  const { direction, surface, rating } = entry;
  const showSurface = surface && !(surface.score === null && surface.key === 'route');
  const tailwindHome =
    Boolean(wind && wind.speed >= 8) &&
    windCompatibility(direction?.bearing, wind?.direction) === 'favorable';

  return (
    <article
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-md border border-line bg-white transition-colors duration-150 hover:border-ink focus-within:border-ink dark:border-night-line dark:bg-night-2 dark:hover:border-snow-3 dark:focus-within:border-snow-3',
        className
      )}
    >
      <div className="relative border-b border-line dark:border-night-line">
        <TraceArtwork
          name={entry.name}
          photo={primaryPhoto}
          fallbackPhoto={fallbackPhoto}
          polyline={trace.polyline}
          priority={priority}
          sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
          className="aspect-[3/2]"
        />
        {direction && (
          <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-sm bg-ink/85 px-2 py-1 font-narrow text-[11px] font-bold uppercase tracking-[0.08em] text-white">
            <BearingArrow bearing={direction.bearing} />
            <span className="sr-only">Direction </span>
            {direction.label}
          </span>
        )}
        {tailwindHome && (
          <span className="absolute bottom-2.5 left-2.5 inline-flex items-center rounded-full bg-hydro/90 px-2.5 py-0.5 font-narrow text-[10px] font-bold uppercase tracking-[0.08em] text-white">
            Vent retour
          </span>
        )}
        {rating !== null && (
          <span className="absolute bottom-2.5 right-2.5 inline-flex items-center gap-1 rounded-sm bg-ink/85 px-2 py-1 font-narrow text-xs font-bold tabular-nums text-white">
            <StarIcon className="size-3.5 text-jaune" aria-hidden="true" />
            {entry.reviewCount > 0 ? formatNumber(rating, 1) : rating}
            {entry.reviewCount > 0 && (
              <span className="opacity-75">({entry.reviewCount})</span>
            )}
            <span className="sr-only"> sur 5</span>
          </span>
        )}
        {imageOverlay}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <h3 className="font-semiwide text-base font-extrabold leading-snug text-ink transition-colors duration-150 group-hover:text-brand dark:text-snow dark:group-hover:text-brand-soft">
          <Link
            href={`/traces/${trace.id}`}
            prefetch={false}
            className="focus-visible:outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-brand"
          >
            <span className="line-clamp-2">{entry.name}</span>
          </Link>
        </h3>
        {entry.endpoints && <p className="mt-1 truncate text-sm text-ink-3 dark:text-snow-3">{entry.endpoints}</p>}

        <div className="min-h-4 flex-1" aria-hidden="true" />
        <dl className="grid grid-cols-2 gap-3 border-t border-ink pt-3 dark:border-snow-3">
          <Metric term="Distance" value={formatKm(entry.distance)} unit="km" />
          <Metric
            term="Dénivelé"
            value={formatMeters(entry.elevation)}
            unit="m D+"
            tone="text-bistre-ink dark:text-bistre-soft"
          />
        </dl>
        {showSurface && (
          <p className="mt-3 text-xs text-ink-3 dark:text-snow-3">
            {surface.score !== null ? 'Revêtement ' : 'Terrain '}
            <span className="font-semibold text-ink-2 dark:text-snow-2">
              {/* "bon à très bon", "gravier", but acronyms such as "VTT" keep their capitals */}
              {surface.label === surface.label.toLocaleUpperCase('fr-BE')
                ? surface.label
                : surface.label.toLocaleLowerCase('fr-BE')}
            </span>
          </p>
        )}
      </div>

      {children}

      {footer ??
        (entry.hasGpx && (
          <div className="relative z-10 border-t border-line px-4 py-3 dark:border-night-line">
            <a
              href={`/api/traces/${trace.id}/gpx`}
              download
              data-track="gpx-download"
              data-track-title={trace.name}
              className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-full')}
            >
              <ArrowDownTrayIcon className="size-4" aria-hidden="true" />
              Télécharger le GPX
            </a>
          </div>
        ))}
    </article>
  );
}
