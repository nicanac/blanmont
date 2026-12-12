'use client';

import React, { useEffect, useState } from 'react';
import { getRideKudosAction } from '@/app/actions/ride-kudos';
import { RideKudosForm } from '@/app/components/ride-kudos/RideKudosForm';
import { RideKudosResult } from '@/app/components/ride-kudos/RideKudosResult';
import type { RideKudosView } from '@/app/lib/ride-kudos-loader';

/**
 * Calendar drawer, after a ride: the « Coureur du jour » vote for a member who rode it (open
 * during the ride's review window), then the count once they voted, or for everyone else.
 * Read per member when the drawer opens (the calendar page is cached).
 */
export default function RideKudos({ eventId }: { eventId: string }): React.ReactElement | null {
  const [loaded, setLoaded] = useState<{ eventId: string; view: RideKudosView } | null>(null);
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getRideKudosAction(eventId)
      .then((view) => {
        if (!cancelled) setLoaded({ eventId, view });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ eventId, view: { open: false, ballot: null, result: null } });
      });
    return () => {
      cancelled = true;
    };
  }, [eventId]);

  const view = loaded?.eventId === eventId ? loaded.view : null;
  if (!view) {
    return (
      <div
        className="h-32 animate-pulse rounded-md bg-paper-2 motion-reduce:animate-none dark:bg-night-3"
        aria-hidden="true"
      />
    );
  }

  const { ballot, result } = view;
  const showForm = ballot && (!ballot.mine || editing);
  if (!showForm && !result) return null;

  return (
    <section
      aria-labelledby={`coureur-du-jour-${eventId}`}
      className="rounded-md border border-line bg-white p-4 sm:p-5 dark:border-night-line dark:bg-night-3"
    >
      <h3
        id={`coureur-du-jour-${eventId}`}
        className="mb-3 font-semiwide text-base font-extrabold leading-tight text-ink dark:text-snow"
      >
        Coureur du jour
      </h3>

      {showForm ? (
        <RideKudosForm
          eventId={eventId}
          ballot={ballot}
          onSaved={(next) => {
            setLoaded({ eventId, view: next });
            setEditing(false);
          }}
        />
      ) : (
        result && <RideKudosResult result={result} headingLevel={4} />
      )}

      {!showForm && ballot?.mine && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          className="-ml-1 mt-2 min-h-11 px-1 text-[13px] font-semibold text-ink-3 underline-offset-4 transition-colors hover:text-ink hover:underline dark:text-snow-3 dark:hover:text-snow"
        >
          Changer mon vote
        </button>
      )}
    </section>
  );
}
