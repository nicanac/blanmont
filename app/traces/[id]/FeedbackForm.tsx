'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { useAuth } from '../../context/AuthContext';
import { buttonVariants } from '@/app/components/ui/Button';
import { TraceReviewForm } from '@/app/components/traces/TraceReviewForm';
import { cn } from '@/app/utils/cn';
import type { Feedback } from '../../types';

interface FeedbackFormProps {
  traceId: string;
  feedbackList: Feedback[];
}

/**
 * Review form of a route sheet. Posts as the signed-in member (the server action reads
 * the session); a visitor gets a sign-in link that comes back to this route.
 */
export default function FeedbackForm({
  traceId,
  feedbackList,
}: FeedbackFormProps): React.ReactElement {
  const { user, isAuthenticated, isLoading } = useAuth();

  const memberId = user?.id;
  const existing = useMemo(
    () =>
      memberId
        ? (feedbackList.find((f) => f.memberId === memberId && f.traceId === traceId) ?? null)
        : null,
    [memberId, feedbackList, traceId]
  );

  if (isLoading) {
    return (
      <div
        className="h-40 animate-pulse rounded-md bg-paper-2 motion-reduce:animate-none dark:bg-night-3"
        aria-hidden="true"
      />
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-ink-2 dark:text-snow-2">
          Les avis sont réservés aux membres du club.
        </p>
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
        Publié sous le nom de{' '}
        <span className="font-semibold text-ink dark:text-snow">{user?.name}</span>
      </p>
      {/* Remounts once the member's own review is known, so the fields start from it. */}
      <TraceReviewForm
        key={existing?.id ?? 'nouvel-avis'}
        traceId={traceId}
        existing={existing}
        formId="feedback-form"
        commentFieldId="trace-avis-commentaire"
      />
    </div>
  );
}
