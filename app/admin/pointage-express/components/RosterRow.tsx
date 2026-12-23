'use client';

import React, { useState } from 'react';
import { ShieldCheckIcon } from '@heroicons/react/24/outline';
import { CheckIcon } from '@heroicons/react/24/solid';
import type { Member } from '@/app/types';
import { memberCotisationState } from '@/app/lib/member-pass';
import type { PollRespondent } from '@/app/lib/poll-attendance';
import { cn } from '@/app/utils/cn';

/** One rider of the start sheet: the check-in toggle (box, name, group, phone) and the ICE button. */
export default function RosterRow({
  member,
  isPresent,
  isQueued = false,
  isPending,
  respondent,
  groupLabel,
  onToggle,
  onOpenIce,
}: {
  member: Member;
  isPresent: boolean;
  /** The tick waits on this device for the network (shown, not yet on the server). */
  isQueued?: boolean;
  /** A write for this rider is in flight: the toggle is disabled. */
  isPending: boolean;
  respondent?: PollRespondent;
  /** Full name of the rider's group, or « Groupe non défini ». */
  groupLabel: string;
  onToggle: () => void;
  onOpenIce: () => void;
}): React.ReactElement {
  const hasIce = Boolean(member.iceContactName && member.iceContactPhone);
  // A fresh check-in is stamped once; rows already ticked when the sheet opens are not.
  const [wasPresent, setWasPresent] = useState(isPresent);
  const [stamp, setStamp] = useState(false);
  if (wasPresent !== isPresent) {
    setWasPresent(isPresent);
    setStamp(isPresent);
  }
  return (
    <div
      className={cn(
        // scroll-mb: a row reached with the keyboard stops above the sticky validation bar.
        'flex select-none scroll-mb-28 items-center justify-between gap-3 px-5 py-2 transition-colors [&_button]:scroll-mb-28',
        isPresent ? 'bg-vert/10 dark:bg-vert/15' : 'hover:bg-paper-2 dark:hover:bg-night-3'
      )}
    >
      {/* Clickable Area for Pointage */}
      <button
        type="button"
        onClick={onToggle}
        disabled={isPending}
        aria-pressed={isPresent}
        className="flex min-h-[48px] flex-1 cursor-pointer items-center gap-3 text-left focus:outline-hidden"
      >
        {/* Presence Checkbox Box */}
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-xs border transition-colors',
            stamp && 'stamp-in motion-reduce:animate-none',
            isPresent
              ? 'border-vert bg-vert text-white'
              : 'border-line-strong bg-white text-transparent dark:border-night-line dark:bg-night'
          )}
        >
          <CheckIcon className="h-5 w-5 stroke-[3]" />
        </div>

        {/* Member Identity */}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={cn(
                'truncate text-sm font-bold tracking-tight',
                isPresent ? 'text-vert-strong dark:text-vert-vif' : 'text-ink dark:text-snow'
              )}
            >
              {member.name}
            </span>
            {memberCotisationState(member) === 'a-jour' && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-vert"
                role="img"
                aria-label="Cotisation en règle"
              />
            )}
            {isQueued && (
              <span className="shrink-0 rounded-full border border-ambre/40 bg-ambre/10 px-1.5 py-px font-narrow text-micro font-bold uppercase tracking-wide text-ambre-ink dark:text-ambre">
                En attente
                <span className="sr-only"> de synchro</span>
              </span>
            )}
            {respondent && (
              <span
                className="shrink-0 rounded-full border border-hydro/30 bg-white dark:bg-night-2 px-1.5 py-px font-narrow text-micro font-bold uppercase tracking-wide tabular-nums text-hydro dark:text-hydro-soft"
                title={`A répondu au sondage : ${respondent.slotsLabel}`}
              >
                Sondage
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2 text-xs tabular-nums text-ink-3 dark:text-snow-3">
            <span className="font-narrow font-bold uppercase tracking-wider">{groupLabel}</span>
            {member.phone && <span>{member.phone}</span>}
          </div>
        </div>
      </button>

      {/* Quick ICE Button */}
      <button
        type="button"
        onClick={onOpenIce}
        className={cn(
          'flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-sm border p-2.5 transition-colors',
          hasIce
            ? 'border-line bg-white text-ink-2 hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:bg-night-3'
            : 'border-ambre/30 bg-ambre/10 text-ambre-ink hover:bg-ambre/20 dark:text-ambre'
        )}
        title={hasIce ? 'Fiche urgence ICE' : 'Aucun contact ICE renseigné'}
        aria-label={`${hasIce ? 'Fiche urgence ICE' : 'Aucun contact ICE renseigné'} : ${member.name}`}
      >
        <ShieldCheckIcon className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
