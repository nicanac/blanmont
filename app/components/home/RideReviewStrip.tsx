'use client';

import React, { useState, useTransition } from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/20/solid';
import { TraceReviewForm } from '@/app/components/traces/TraceReviewForm';
import { skipRideReviewAction } from '@/app/actions/ride-review';
import { rideDayLabel, type RideReviewRequest } from '@/app/lib/ride-review';

const label =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

/** "96 km · 1 240 m D+" with tabular figures; null when the trace has no figures. */
function traceFigures(distanceKm?: number, elevationM?: number): string | null {
  const parts: string[] = [];
  if (distanceKm) parts.push(`${Math.round(distanceKm)} km`);
  if (elevationM) parts.push(`${Math.round(elevationM).toLocaleString('fr-BE')} m D+`);
  return parts.length ? parts.join(' · ') : null;
}

/**
 * Foot of the home cover for a signed-in member who rode last weekend: "how was the route?"
 * with the route-sheet stars right there. One tap on a star opens the comment in place; the
 * review is the same as on /traces/[id]. Several traces (or rides) come one after the other.
 * "Pas cette fois" hides the ride for good (cookie read by the home page).
 */
export default function RideReviewStrip({
  requests,
}: {
  requests: RideReviewRequest[];
}): React.ReactElement | null {
  // Flatten to one step per trace, newest ride first (the loader's order).
  const steps = requests.flatMap((ride) => ride.traces.map((trace) => ({ ride, trace })));
  const [done, setDone] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [thanked, setThanked] = useState(false);
  const [, startTransition] = useTransition();

  const remaining = steps.filter(
    (s) => !done.includes(s.trace.traceId) && !skipped.includes(s.ride.eventId)
  );
  const current = remaining[0];
  const position = steps.length - remaining.length + 1;

  if (!current) {
    if (!thanked) return null;
    return (
      <p role="status" className="text-sm text-ink-2 dark:text-snow-2">
        <strong className="block font-semibold text-ink dark:text-snow">Merci, c’est noté.</strong>
        Votre avis est publié sur la fiche du parcours.
      </p>
    );
  }

  const { ride, trace } = current;
  const figures = traceFigures(trace.distanceKm, trace.elevationM);

  const skip = (): void => {
    setSkipped((s) => [...s, ride.eventId]);
    startTransition(() => skipRideReviewAction(ride.eventId));
  };

  return (
    <section aria-labelledby="avis-sortie-titre" className="text-sm">
      <div className="flex items-baseline justify-between gap-3">
        <p className={label}>Votre avis · sortie du {rideDayLabel(ride.isoDate)}</p>
        {steps.length > 1 && (
          <p
            className={`${label} shrink-0 tabular-nums`}
            aria-label={`Parcours ${position} sur ${steps.length}`}
          >
            {position}/{steps.length}
          </p>
        )}
      </div>

      <h2
        id="avis-sortie-titre"
        className="mt-1.5 text-pretty font-semiwide text-base font-extrabold leading-tight text-ink dark:text-snow"
      >
        Comment était{' '}
        <Link
          href={`/traces/${trace.traceId}`}
          className="underline decoration-line-strong decoration-1 underline-offset-4 transition-colors hover:decoration-brand dark:decoration-night-line-strong"
        >
          {trace.name}
        </Link>{' '}
        ?
      </h2>
      {(trace.label || figures) && (
        <p className="mt-1 text-[13px] text-ink-3 tabular-nums dark:text-snow-3">
          {[trace.label, figures].filter(Boolean).join(' · ')}
        </p>
      )}

      <div className="mt-3">
        <TraceReviewForm
          // A new trace starts a fresh form.
          key={trace.traceId}
          traceId={trace.traceId}
          existing={null}
          compact
          revealOnRate
          ratingLabel="Votre note"
          onSaved={() => {
            setDone((d) => [...d, trace.traceId]);
            setThanked(true);
          }}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <button
          type="button"
          onClick={skip}
          className="-ml-1 min-h-11 px-1 text-[13px] font-semibold text-ink-3 underline-offset-4 transition-colors hover:text-ink hover:underline dark:text-snow-3 dark:hover:text-snow"
        >
          Pas cette fois
        </button>
        <Link
          href={`/traces/${trace.traceId}`}
          className="group inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-brand-strong transition-colors hover:text-brand dark:text-brand-soft"
        >
          Voir la fiche du parcours
          <ArrowRightIcon
            className="size-4 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-1 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
}
