'use client';

import React from 'react';
import Link from 'next/link';
import { ClockIcon, ChatBubbleLeftRightIcon, ArrowRightIcon } from '@heroicons/react/24/outline';
import type { CalendarEvent, EventReview } from '../types';
import RideTraceReviews from './RideTraceReviews';
import RideKudos from './RideKudos';
import ReviewCard from './ReviewCard';

/**
 * « Avis du parcours » tab of the ride sheet: once the ride is over, the route-sheet review
 * of each of its traces (stars + comment, saved on /traces/[id], same form everywhere) and the
 * « Coureur du jour » vote.
 * Débriefs written before the trace reviews replaced them stay readable below.
 */
export default function DrawerDebrief({
  event,
  reviews,
  userId,
  userName,
  canDebrief,
  isAuthenticated,
  isAdmin,
  onDeleteReview,
}: {
  event: CalendarEvent;
  /** Old event débriefs, read-only. */
  reviews: EventReview[];
  userId?: string;
  userName?: string;
  canDebrief: boolean;
  isAuthenticated: boolean;
  /** Admin and mounted: may delete any débrief, and gets the WhatsApp text. */
  isAdmin: boolean;
  onDeleteReview: (memberId: string) => void;
}): React.ReactElement {
  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Before the ride: nothing to review yet. */}
      {!canDebrief && (
        <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-6 text-center space-y-2">
          <ClockIcon className="mx-auto h-8 w-8 text-ink-3 dark:text-snow-3" aria-hidden="true" />
          <h4 className="text-sm font-bold text-ink dark:text-white">
            Sortie non encore effectuée
          </h4>
          <p className="text-xs text-ink-3 dark:text-snow-3 max-w-sm mx-auto leading-relaxed">
            Vous pourrez noter le parcours dès la fin de la sortie.
          </p>
        </div>
      )}

      {canDebrief && !isAuthenticated && (
        <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-6 text-center space-y-3">
          <ChatBubbleLeftRightIcon className="mx-auto h-8 w-8 text-brand" aria-hidden="true" />
          <h4 className="text-sm font-bold text-ink dark:text-white">
            Vous avez roulé dans le peloton ?
          </h4>
          <p className="text-xs text-ink-3 dark:text-snow-3 max-w-sm mx-auto leading-relaxed">
            Les avis sur les parcours sont réservés aux membres du club.
          </p>
          <Link
            href={`/login?redirect=${encodeURIComponent('/calendrier')}`}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-brand hover:bg-brand-strong text-white px-6 py-2.5 text-xs font-bold uppercase tracking-[0.06em] transition-colors"
          >
            <span>Se connecter pour donner son avis</span>
            <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* The route-sheet review of each trace of the ride (same form as /traces/[id]). */}
      {canDebrief && isAuthenticated && userId && (
        <RideTraceReviews event={event} memberId={userId} memberName={userName} isAdmin={isAdmin} />
      )}

      {/* « Coureur du jour »: the vote of the riders, then its count. */}
      {canDebrief && isAuthenticated && userId && <RideKudos eventId={event.id} />}

      {/* Débriefs written before the route-sheet reviews replaced them: read-only. */}
      {reviews.length > 0 && (
        <div className="space-y-4">
          <h3 className="border-b border-line dark:border-night-line pb-2 text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
            Anciens débriefings ({reviews.length})
          </h3>
          <div className="space-y-4">
            {reviews.map((rev) => (
              <ReviewCard
                key={rev.id}
                review={rev}
                canDelete={isAdmin || userId === rev.memberId}
                onDelete={onDeleteReview}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
