'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRightIcon, ShareIcon } from '@heroicons/react/20/solid';
import { TraceReviewForm } from '@/app/components/traces/TraceReviewForm';
import { buttonVariants } from '@/app/components/ui/Button';
import { getRideTraceReviewsAction as serverGetRideTraceReviewsAction } from '@/app/actions/ride-review';
import { buildRideReviewShareMessage, type RideReviewTrace } from '@/app/lib/ride-review';
import { cn } from '@/app/utils/cn';
import type { CalendarEvent, Feedback } from '@/app/types';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const getRideTraceReviewsAction = viaPractice('getRideTraceReviewsAction', () => serverGetRideTraceReviewsAction);

const label =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

interface RideTraceReviewsProps {
  event: Pick<CalendarEvent, 'id' | 'isoDate' | 'location'>;
  /** Signed-in member id: the traces are read per member (the calendar page is cached). */
  memberId: string;
  memberName?: string;
  isAdmin: boolean;
}

/**
 * Calendar drawer, after a ride: the route-sheet review of each of its traces (stars +
 * comment, saved on /traces/[id]), the member's own review prefilled. Admins also get the
 * WhatsApp text that asks the riders for their review.
 */
export default function RideTraceReviews({
  event,
  memberId,
  memberName,
  isAdmin,
}: RideTraceReviewsProps): React.ReactElement {
  const key = `${memberId}:${event.id}`;
  const [loaded, setLoaded] = useState<{ key: string; traces: RideReviewTrace[] } | null>(null);

  useEffect(() => {
    let cancelled = false;
    getRideTraceReviewsAction(event.id)
      .then((traces) => {
        if (!cancelled) setLoaded({ key, traces });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, traces: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [key, event.id]);

  const traces = loaded?.key === key ? loaded.traces : null;

  if (!traces) {
    return (
      <div
        className="h-48 animate-pulse rounded-md bg-paper-2 motion-reduce:animate-none dark:bg-night-3"
        aria-hidden="true"
      />
    );
  }

  if (traces.length === 0) {
    return (
      <p className="rounded-md border border-line bg-paper p-4 text-sm text-ink-2 dark:border-night-line dark:bg-night-3 dark:text-snow-2">
        Cette sortie n’a pas de parcours dans le catalogue du club : pas de parcours à noter.
      </p>
    );
  }

  const markSaved = (
    traceId: string,
    review: { rating: number; comment: string; answers: Record<string, string> }
  ): void => {
    setLoaded(
      (prev) =>
        prev && {
          ...prev,
          traces: prev.traces.map((t) =>
            t.traceId === traceId
              ? {
                  ...t,
                  existing: {
                    ...(t.existing ?? { id: `${traceId}-${memberId}`, traceId, memberId }),
                    rating: review.rating,
                    comment: review.comment,
                    answers: review.answers,
                  } as Feedback,
                }
              : t
          ),
        }
    );
  };

  return (
    <div className="space-y-5">
      {traces.map((trace) => (
        <section
          key={trace.traceId}
          aria-labelledby={`avis-${trace.traceId}`}
          className="rounded-md border border-line bg-white p-4 sm:p-5 dark:border-night-line dark:bg-night-3"
        >
          <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
            <div className="min-w-0">
              {trace.label && <p className={label}>{trace.label}</p>}
              <h3
                id={`avis-${trace.traceId}`}
                className="font-semiwide text-base font-extrabold leading-tight text-ink dark:text-snow"
              >
                {trace.name}
              </h3>
              <p className="mt-0.5 text-xs text-ink-3 dark:text-snow-3">
                {trace.existing
                  ? 'Vous avez noté ce parcours.'
                  : 'Vous avez roulé ce parcours ? Le peloton vous lit.'}
                {memberName ? ` Publié sous le nom de ${memberName}.` : ''}
              </p>
            </div>
            <Link
              href={`/traces/${trace.traceId}`}
              className="group inline-flex min-h-11 shrink-0 items-center gap-1.5 text-xs font-bold text-brand-strong transition-colors hover:text-brand dark:text-brand-soft"
            >
              Fiche du parcours
              <ArrowRightIcon
                className="size-4 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-1 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </Link>
          </div>
          <TraceReviewForm
            traceId={trace.traceId}
            existing={trace.existing}
            compact
            onSaved={(review) => markSaved(trace.traceId, review)}
          />
        </section>
      ))}

      {isAdmin && <ReviewRequestShare event={event} traces={traces} />}
    </div>
  );
}

/** Admins: the ready-made WhatsApp text asking the riders to review the route(s). */
function ReviewRequestShare({
  event,
  traces,
}: {
  event: Pick<CalendarEvent, 'isoDate' | 'location'>;
  traces: readonly RideReviewTrace[];
}): React.ReactElement {
  const message = buildRideReviewShareMessage({
    isoDate: event.isoDate,
    location: event.location,
    traces,
  });
  return (
    <section
      aria-labelledby="avis-partage-titre"
      className="corner-ticks bg-paper-2 p-4 sm:p-5 dark:bg-night-3 dark:[--tick:var(--color-snow-3)]"
    >
      <p id="avis-partage-titre" className={label}>
        Admin · demander les avis au groupe
      </p>
      <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-ink-2 dark:text-snow-2">
        {message.replaceAll('*', '')}
      </p>
      <a
        // api.whatsapp.com, not wa.me: its redirect corrupts 4-byte characters (see ShareGroupCard).
        href={`https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(buttonVariants({ variant: 'outline' }), 'mt-3 w-full gap-2 sm:w-auto')}
      >
        <ShareIcon className="size-4" aria-hidden="true" />
        Partager sur WhatsApp
      </a>
    </section>
  );
}
