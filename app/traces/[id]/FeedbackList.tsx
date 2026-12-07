'use client';

import React from 'react';
import Link from 'next/link';
import { EnvelopeIcon, PencilSquareIcon, StarIcon } from '@heroicons/react/20/solid';
import { ChatBubbleLeftRightIcon } from '@heroicons/react/24/outline';
import { PHOTO_WIDTH } from '@/app/lib/cloudinary-url';
import { MemberAvatar } from '@/app/components/ui/MemberAvatar';
import { useAuth } from '@/app/context/AuthContext';
import { formatShortDate } from '@/app/utils/date';
import { describeReviewAnswers } from '@/app/lib/trace-review-questions';
import type { Feedback } from '../../types';

/** What a review shows of its author: never the rest of the member record. */
export interface ReviewAuthor {
  name: string;
  photoUrl?: string;
}

interface FeedbackListProps {
  feedbackList: Feedback[];
  authors: Record<string, ReviewAuthor>;
}

/** Five stars, the first `rating` filled; read as "4 sur 5". */
export function StarRow({
  rating,
  className = 'size-4',
}: {
  rating: number;
  className?: string;
}): React.ReactElement {
  return (
    <span className="inline-flex items-center" role="img" aria-label={`${rating} sur 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <StarIcon
          key={star}
          aria-hidden="true"
          className={`${className} ${star <= rating ? 'text-ambre' : 'text-line dark:text-night-line'}`}
        />
      ))}
    </span>
  );
}

/** Jumps to the review form and puts the caret in the comment. */
function editOwnReview(): void {
  const form = document.getElementById('feedback-form');
  form?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  document.getElementById('trace-avis-commentaire')?.focus({ preventScroll: true });
}

/**
 * The members' reviews of a route, newest first. The edit shortcut appears on the
 * signed-in member's own review only (#309).
 */
export default function FeedbackList({
  feedbackList,
  authors,
}: FeedbackListProps): React.ReactElement {
  const { user } = useAuth();

  if (feedbackList.length === 0) {
    return (
      <div className="corner-ticks flex items-start gap-3 border border-line bg-white p-5 text-sm text-ink-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:[--tick:var(--color-snow-3)]">
        <ChatBubbleLeftRightIcon
          className="mt-0.5 size-5 shrink-0 text-ink-3 dark:text-snow-3"
          aria-hidden="true"
        />
        <p>
          Aucun avis pour l’instant. Vous avez roulé ce parcours ? Dites au peloton ce qu’il faut
          savoir.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-line rounded-md border border-line bg-white dark:divide-night-line dark:border-night-line dark:bg-night-2">
      {feedbackList.map((fb) => {
        const author = (fb.memberId && authors[fb.memberId]) || null;
        const name = author?.name || fb.memberName || 'Membre du club';
        const isOwn = Boolean(user?.id && fb.memberId === user.id);
        const photoUrl =
          isOwn && user?.avatarUrl ? user.avatarUrl : (author?.photoUrl ?? fb.memberPhotoUrl);
        // A signed-in member can answer another member's review privately (/messages, trace attached).
        const replyHref =
          user?.id && fb.memberId && !isOwn
            ? `/messages/${encodeURIComponent(fb.memberId)}?trace=${encodeURIComponent(fb.traceId)}`
            : null;
        const date = fb.createdAt ? formatShortDate(fb.createdAt) : null;
        const answerChips = describeReviewAnswers(fb.answers);

        return (
          <li key={fb.id} className="flex items-start gap-3.5 p-4 sm:p-5">
            <MemberAvatar
              name={name}
              photoUrl={photoUrl}
              width={PHOTO_WIDTH.avatar}
              sizes="40px"
              className="size-10 text-xs"
            />

            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <h3 className="truncate text-sm font-bold text-ink dark:text-snow">
                  {name}
                  {isOwn && (
                    <span className="ml-1.5 font-normal text-ink-3 dark:text-snow-3">(vous)</span>
                  )}
                </h3>
                <div className="flex items-center gap-2">
                  <StarRow rating={fb.rating} />
                  {replyHref && (
                    <Link
                      href={replyHref}
                      aria-label={`Répondre en privé à ${name}`}
                      title="Répondre en privé"
                      className="-my-2 inline-flex size-11 items-center justify-center rounded-sm text-ink-3 transition-colors duration-150 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
                    >
                      <EnvelopeIcon className="size-4" aria-hidden="true" />
                    </Link>
                  )}
                  {isOwn && (
                    <button
                      type="button"
                      onClick={editOwnReview}
                      aria-label="Modifier mon avis"
                      title="Modifier mon avis"
                      className="-my-2 inline-flex size-11 items-center justify-center rounded-sm text-ink-3 transition-colors duration-150 hover:bg-paper-2 hover:text-ink dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
                    >
                      <PencilSquareIcon className="size-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
              {date && <p className="text-xs tabular-nums text-ink-3 dark:text-snow-3">{date}</p>}
              <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink-2 dark:text-snow-2">
                {fb.comment}
              </p>
              {answerChips.length > 0 && (
                <ul className="flex flex-wrap gap-1.5 pt-1" aria-label="Réponses rapides">
                  {answerChips.map((chip) => (
                    <li
                      key={chip.questionId}
                      className="rounded-sm border border-line bg-paper px-2 py-0.5 text-xs text-ink-2 dark:border-night-line dark:bg-night-3 dark:text-snow-2"
                    >
                      <span className="text-ink-3 dark:text-snow-3">{chip.question} :</span>{' '}
                      <span className="font-semibold">{chip.answer}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
