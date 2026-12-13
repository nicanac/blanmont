'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightIcon } from '@heroicons/react/20/solid';
import { RideKudosForm } from './RideKudosForm';
import type { RideKudosBallot } from '@/app/lib/ride-kudos';

/**
 * Under the rider of the day on the home « Retours » card (RideFeedbackStrip): « Voter pour le
 * coureur du jour » for a rider who has not voted (passed it with « Pas cette fois », say), else
 * « Changer mon vote ». Opens the same form as the calendar drawer in place; once saved, the page
 * is refreshed so the count shows the vote (the action revalidates the home).
 */
export function RideKudosAction({
  eventId,
  ballot,
}: {
  eventId: string;
  ballot: RideKudosBallot;
}): React.ReactElement {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const voted = Boolean(ballot.mine);

  if (!open) {
    return voted ? (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-ml-1 min-h-11 px-1 text-[13px] font-semibold text-ink-3 underline-offset-4 transition-colors hover:text-ink hover:underline dark:text-snow-3 dark:hover:text-snow"
      >
        Changer mon vote
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group inline-flex min-h-11 items-center gap-1.5 text-[13px] font-bold text-brand-strong transition-colors hover:text-brand dark:text-brand-soft"
      >
        Voter pour le coureur du jour
        <ArrowRightIcon
          className="size-4 transition-transform duration-300 ease-(--ease-plot) group-hover:translate-x-1 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </button>
    );
  }

  return (
    <div className="rounded-md border border-line bg-white p-4 dark:border-night-line dark:bg-night-3">
      <RideKudosForm
        eventId={eventId}
        ballot={ballot}
        onSaved={() => {
          setOpen(false);
          router.refresh();
        }}
      />
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="-ml-1 mt-2 min-h-11 px-1 text-[13px] font-semibold text-ink-3 underline-offset-4 transition-colors hover:text-ink hover:underline dark:text-snow-3 dark:hover:text-snow"
      >
        Annuler
      </button>
    </div>
  );
}
