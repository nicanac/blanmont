'use client';

import React, { useId, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { submitTraceReview as serverSubmitTraceReview } from '@/app/actions/traces';
import { Button } from '@/app/components/ui/Button';
import PeekRating from '@/app/components/ui/PeekRating';
import { ReviewQuickQuestions } from '@/app/components/traces/ReviewQuickQuestions';
import { sanitizeReviewAnswers, type ReviewAnswers } from '@/app/lib/trace-review-questions';
import type { Feedback } from '@/app/types';
import { viaPractice } from '@/app/lib/brevet/gate';
import { reportRefusal } from '@/app/lib/logging/report-error';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const submitTraceReview = viaPractice('submitTraceReview', () => serverSubmitTraceReview);

/** Read on the tip and by screen readers: what each note means for a route. */
const RATING_LABELS = ['À éviter', 'Moyen', 'Bon', 'Très bon', 'À refaire'];

export interface TraceReviewFormProps {
  traceId: string;
  /** The member's own review of this trace, when there is one: the fields start from it. */
  existing: Feedback | null;
  /** Called once the review is saved, with what was saved. */
  onSaved?: (review: { rating: number; comment: string; answers: ReviewAnswers }) => void;
  /** Smaller textarea for the compact prompts (home, calendar drawer). */
  compact?: boolean;
  /** Fixed ids for the route sheet, where FeedbackList scrolls to the form and focuses the comment. */
  formId?: string;
  commentFieldId?: string;
  /** Visible label of the stars (default "Votre note"). */
  ratingLabel?: string;
  /** Show the comment and the button only once a star is picked (home strip): one tap starts it. */
  revealOnRate?: boolean;
}

/**
 * Stars + comment review of a route sheet, the same form everywhere a member can review
 * a trace (route sheet, post-ride prompt, calendar drawer). It posts as the signed-in
 * member through submitTraceReview, so a review written anywhere lands on /traces/[id].
 * Ids come from useId so several forms can sit on one page.
 */
export function TraceReviewForm({
  traceId,
  existing,
  onSaved,
  compact = false,
  formId,
  commentFieldId,
  ratingLabel = 'Votre note',
  revealOnRate = false,
}: TraceReviewFormProps): React.ReactElement {
  const uid = useId();
  const commentId = commentFieldId ?? `${uid}-commentaire`;
  const errorId = `${uid}-erreur`;
  const ratingLabelId = `${uid}-note`;
  const [rating, setRating] = useState<number>(existing?.rating ?? 0);
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [answers, setAnswers] = useState<ReviewAnswers>(() =>
    sanitizeReviewAnswers(existing?.answers)
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData): void => {
    setError(null);
    startTransition(async () => {
      const result = await submitTraceReview(formData);
      if (result.ok) {
        toast.success(
          result.updated ? 'Votre avis est mis à jour.' : 'Merci, votre avis est publié.'
        );
        onSaved?.({ rating, comment: comment.trim(), answers });
      } else {
        const message = result.message ?? 'Votre avis n’a pas pu être enregistré.';
        setError(message);
        reportRefusal(message);
      }
    });
  };

  return (
    <form
      action={handleSubmit}
      id={formId}
      className="space-y-4"
      aria-describedby={error ? errorId : undefined}
    >
      <input type="hidden" name="traceId" value={traceId} />

      <div>
        <p
          id={ratingLabelId}
          className="mb-1 font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3"
        >
          {ratingLabel}
        </p>
        <div className="flex items-end gap-2">
          <PeekRating
            value={rating}
            onChange={setRating}
            labels={RATING_LABELS}
            allowClear={false}
            ariaLabelledBy={ratingLabelId}
          />
          <span
            className="pb-2.5 font-narrow text-sm font-bold tabular-nums text-ink-2 dark:text-snow-2"
            aria-hidden="true"
          >
            {rating > 0 ? `${rating}/5` : '—'}
          </span>
        </div>
        <input type="hidden" name="rating" value={rating > 0 ? rating : ''} />
      </div>

      {(!revealOnRate || rating > 0) && (
        // Revealed in place once a star is picked; @starting-style fades it in where supported.
        <div className="space-y-4 transition-[opacity,translate] duration-200 ease-(--ease-plot) starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none">
          <div>
            <div className="mb-1.5 flex items-baseline justify-between">
              <label
                htmlFor={commentId}
                className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3"
              >
                Votre avis
              </label>
              <span className="text-xs tabular-nums text-ink-3 dark:text-snow-3">
                {comment.length}/1000
              </span>
            </div>
            <textarea
              id={commentId}
              name="comment"
              rows={compact ? 3 : 4}
              maxLength={1000}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              required
              placeholder="Revêtement, circulation, points d’eau, côtes à connaître…"
              className="w-full rounded-md border border-line bg-white p-3 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3"
            />
          </div>

          <ReviewQuickQuestions value={answers} onChange={setAnswers} />

          {existing && (
            <p className="text-xs text-ink-3 dark:text-snow-3">
              Vous avez déjà noté ce parcours : publier remplace votre avis.
            </p>
          )}
          {error && (
            <p
              id={errorId}
              role="alert"
              className="text-sm font-semibold text-brand-strong dark:text-brand-soft"
            >
              {error}
            </p>
          )}

          <Button
            type="submit"
            className="w-full"
            isLoading={isPending}
            disabled={rating === 0 || !comment.trim()}
          >
            {existing ? 'Mettre à jour mon avis' : 'Publier mon avis'}
          </Button>
        </div>
      )}
    </form>
  );
}
