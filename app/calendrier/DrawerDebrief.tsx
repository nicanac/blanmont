'use client';

import React from 'react';
import Link from 'next/link';
import {
  ClockIcon,
  PencilSquareIcon,
  ChatBubbleLeftRightIcon,
  ArrowRightIcon,
} from '@heroicons/react/24/outline';
import { StarIcon } from '@heroicons/react/20/solid';
import type { CalendarEvent, EventReview } from '../types';
import { formatRating } from '../utils/format';
import EventReviewForm from './EventReviewForm';
import ReviewCard from './ReviewCard';

/**
 * « Débriefs » tab of the ride sheet: the peloton's average, the form (once the ride has
 * started), then every member's debrief.
 */
export default function DrawerDebrief({
  event,
  reviews,
  existingReview,
  userId,
  userName,
  canDebrief,
  isAuthenticated,
  isAdmin,
  showForm,
  onToggleForm,
  onCloseForm,
  onReviewsUpdated,
  onDeleteReview,
}: {
  event: CalendarEvent;
  reviews: EventReview[];
  /** The reader's own debrief of this ride. */
  existingReview: EventReview | null;
  userId?: string;
  userName?: string;
  canDebrief: boolean;
  isAuthenticated: boolean;
  /** Admin and mounted: may delete any debrief. */
  isAdmin: boolean;
  showForm: boolean;
  onToggleForm: () => void;
  onCloseForm: () => void;
  onReviewsUpdated?: (reviews: EventReview[]) => void;
  onDeleteReview: (memberId: string) => void;
}): React.ReactElement {
  const averageValue = reviews.length ? reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length : null;
  const averageRating = averageValue === null ? null : formatRating(averageValue);

  return (
    <div className="space-y-4 sm:space-y-6 animate-in fade-in duration-200">
      {/* Summary Scorecard */}
      <div className="rounded-lg border border-line dark:border-night-line bg-paper dark:bg-night-3 p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">
              Évaluation générale du peloton
            </div>
            <div className="flex items-center gap-3">
              <span className="text-3xl font-extrabold text-ink dark:text-white tabular-nums tracking-tight">
                {averageRating ? `${averageRating}/5` : '—'}
              </span>
              {averageRating && (
                <div className="flex items-center text-ambre">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <StarIcon
                      key={star}
                      className={`h-5 w-5 ${
                        star <= Math.round(averageValue ?? 0)
                          ? 'text-ambre'
                          : 'text-line dark:text-night-line'
                      }`}
                    />
                  ))}
                </div>
              )}
            </div>
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Basé sur {reviews.length} {reviews.length === 1 ? 'débriefing de membre' : 'débriefings de membres'}.
            </p>
          </div>

          {/* Action Button to Open / Close Form */}
          {canDebrief && isAuthenticated && (
            <button
              type="button"
              onClick={onToggleForm}
              className="min-h-[44px] w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-md bg-ink dark:bg-white text-white dark:text-ink hover:bg-night-2 dark:hover:bg-night-3 px-4 py-2 text-xs font-bold uppercase tracking-[0.06em] shadow-xs transition-colors shrink-0 cursor-pointer"
            >
              <PencilSquareIcon className="h-4 w-4" />
              <span>{existingReview ? 'Modifier mon débrief' : 'Partager mon débrief de sortie'}</span>
            </button>
          )}
        </div>
      </div>

      {/* If Not Completed yet */}
      {!canDebrief && (
        <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-6 text-center space-y-2">
          <ClockIcon className="mx-auto h-8 w-8 md:h-8 md:w-8 text-ink-3 dark:text-snow-3" />
          <h4 className="text-sm font-bold text-ink dark:text-white">
            Sortie non encore effectuée
          </h4>
          <p className="text-xs text-ink-3 dark:text-snow-3 max-w-sm mx-auto leading-relaxed">
            Le formulaire d&apos;évaluation et les débriefings du peloton s&apos;ouvriront automatiquement dès le départ de cette sortie.
          </p>
        </div>
      )}

      {/* Login Prompt if not logged in and event is done */}
      {canDebrief && !isAuthenticated && (
        <div className="rounded-lg border border-line dark:border-night-line bg-white dark:bg-night-3 p-6 text-center space-y-3">
          <ChatBubbleLeftRightIcon className="mx-auto h-8 w-8 md:h-8 md:w-8 text-brand" />
          <h4 className="text-sm font-bold text-ink dark:text-white">
            Vous avez roulé dans le peloton ?
          </h4>
          <p className="text-xs text-ink-3 dark:text-snow-3 max-w-sm mx-auto leading-relaxed">
            Connectez-vous avec votre compte membre du club pour raconter votre sortie, noter l&apos;allure et associer votre activité Strava ou Garmin.
          </p>
          <Link
            href="/login"
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-md bg-brand hover:bg-brand-strong text-white px-6 py-2.5 text-xs font-bold uppercase tracking-[0.06em] shadow-xs transition-colors"
          >
            <span>Se connecter pour débriefer</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Evaluation Form Subcomponent */}
      {canDebrief && isAuthenticated && (showForm || (!existingReview && reviews.length === 0)) && (
        <EventReviewForm
          key={`${event.id}-${existingReview?.id ?? 'new'}`}
          eventId={event.id}
          existingReview={existingReview}
          userName={userName}
          onCancel={onCloseForm}
          onSubmitSuccess={(updatedReview) => {
            onCloseForm();
            if (onReviewsUpdated) {
              const updated = existingReview
                ? reviews.map((r) => (r.id === updatedReview.id ? updatedReview : r))
                : [updatedReview, ...reviews.filter((r) => r.id !== updatedReview.id)];
              onReviewsUpdated(updated);
            }
          }}
          onDelete={onDeleteReview}
        />
      )}

      {/* Reviews Stream */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-line dark:border-night-line pb-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink dark:text-white">
            Récits &amp; Débriefings des Coureurs ({reviews.length})
          </h3>
        </div>

        {reviews.length > 0 ? (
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
        ) : (
          <div className="rounded-lg border border-line dark:border-night-line bg-paper dark:bg-night-3 p-8 text-center space-y-2">
            <ChatBubbleLeftRightIcon className="mx-auto h-8 w-8 md:h-8 md:w-8 text-ink-3 dark:text-snow-3" />
            <h4 className="text-xs font-bold text-ink dark:text-white uppercase tracking-wider">
              Aucun débriefing enregistré pour le moment
            </h4>
            <p className="text-xs text-ink-3 dark:text-snow-3 max-w-sm mx-auto leading-relaxed">
              Soyez le premier membre du club à raconter la sortie, partager vos sensations et évaluer le rythme du peloton !
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
