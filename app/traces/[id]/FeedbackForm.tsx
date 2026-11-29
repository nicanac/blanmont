'use client';

import React, { useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import { StarIcon } from '@heroicons/react/20/solid';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { submitTraceReview } from '@/app/actions/traces';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import type { Feedback } from '../../types';

interface FeedbackFormProps {
  traceId: string;
  feedbackList: Feedback[];
}

const STAR_LABELS = ['1 étoile', '2 étoiles', '3 étoiles', '4 étoiles', '5 étoiles'];

function ReviewForm({ traceId, existing }: { traceId: string; existing: Feedback | null }): React.ReactElement {
  const [rating, setRating] = useState<number>(existing?.rating ?? 0);
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const handleSubmit = (formData: FormData): void => {
    setError(null);
    startTransition(async () => {
      const result = await submitTraceReview(formData);
      if (result.ok) {
        toast.success(result.updated ? 'Votre avis est mis à jour.' : 'Merci, votre avis est publié.');
      } else {
        setError(result.message ?? 'Votre avis n’a pas pu être enregistré.');
      }
    });
  };

  return (
    <form action={handleSubmit} id="feedback-form" className="space-y-4" aria-describedby={error ? 'trace-avis-erreur' : undefined}>
      <input type="hidden" name="traceId" value={traceId} />

      <fieldset>
        <legend className="mb-1.5 font-narrow text-[11px] font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
          Votre note
        </legend>
        <div className="flex items-center">
          {STAR_LABELS.map((label, i) => {
            const value = i + 1;
            return (
              <label key={value} className="group relative flex size-11 cursor-pointer items-center justify-center">
                <input
                  type="radio"
                  name="rating"
                  value={value}
                  checked={rating === value}
                  onChange={() => setRating(value)}
                  required
                  className="peer sr-only"
                />
                <span className="sr-only">{label}</span>
                <StarIcon
                  aria-hidden="true"
                  className={cn(
                    'size-7 rounded-sm transition-colors duration-150 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
                    value <= rating ? 'text-ambre' : 'text-line group-hover:text-ambre/60 dark:text-night-line'
                  )}
                />
              </label>
            );
          })}
          <span className="ml-2 font-narrow text-sm font-bold tabular-nums text-ink-2 dark:text-snow-2" aria-hidden="true">
            {rating > 0 ? `${rating}/5` : '—'}
          </span>
        </div>
      </fieldset>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label
            htmlFor="trace-avis-commentaire"
            className="font-narrow text-[11px] font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3"
          >
            Votre avis
          </label>
          <span className="text-xs tabular-nums text-ink-3 dark:text-snow-3">{comment.length}/1000</span>
        </div>
        <textarea
          id="trace-avis-commentaire"
          name="comment"
          rows={4}
          maxLength={1000}
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          required
          placeholder="Revêtement, circulation, points d’eau, côtes à connaître…"
          className="w-full rounded-md border border-line bg-white p-3 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3"
        />
      </div>

      {existing && (
        <p className="text-xs text-ink-3 dark:text-snow-3">Vous avez déjà noté ce parcours : publier remplace votre avis.</p>
      )}
      {error && (
        <p id="trace-avis-erreur" role="alert" className="text-sm font-semibold text-brand-strong dark:text-brand-soft">
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" isLoading={isPending} disabled={rating === 0 || !comment.trim()}>
        {existing ? 'Mettre à jour mon avis' : 'Publier mon avis'}
      </Button>
    </form>
  );
}

/**
 * Review form of a route sheet. Posts as the signed-in member (the server action reads
 * the session); a visitor gets a sign-in link that comes back to this route.
 */
export default function FeedbackForm({ traceId, feedbackList }: FeedbackFormProps): React.ReactElement {
  const { user, isAuthenticated, isLoading } = useAuth();

  const memberId = user?.id;
  const existing = useMemo(
    () => (memberId ? (feedbackList.find((f) => f.memberId === memberId && f.traceId === traceId) ?? null) : null),
    [memberId, feedbackList, traceId]
  );

  if (isLoading) {
    return <div className="h-40 animate-pulse rounded-md bg-paper-2 motion-reduce:animate-none dark:bg-night-3" aria-hidden="true" />;
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-ink-2 dark:text-snow-2">Les avis sont réservés aux membres du club.</p>
        <Link
          href={`/login?redirect=${encodeURIComponent(`/traces/${traceId}`)}`}
          className={cn(buttonVariants({ variant: 'outline' }), 'w-full')}
        >
          Se connecter pour donner son avis
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-ink-3 dark:text-snow-3">
        Publié sous le nom de <span className="font-semibold text-ink dark:text-snow">{user?.name}</span>
      </p>
      {/* Remounts once the member's own review is known, so the fields start from it. */}
      <ReviewForm key={existing?.id ?? 'nouvel-avis'} traceId={traceId} existing={existing} />
    </div>
  );
}
