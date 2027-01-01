'use client';

import React, { useId, useState, useTransition } from 'react';
import { toast } from 'sonner';
import { reportRefusal } from '@/app/lib/logging/report-error';
import { submitRideKudosAction as serverSubmitRideKudosAction } from '@/app/actions/ride-kudos';
import { Button } from '@/app/components/ui/Button';
import {
  RIDE_KUDOS_MAX_REASONS,
  RIDE_KUDOS_NOTE_MAX,
  RIDE_KUDOS_REASONS,
  type RideKudosBallot,
  type RideKudosReason,
} from '@/app/lib/ride-kudos';
import type { RideKudosView } from '@/app/lib/ride-kudos';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { cn } from '@/app/utils/cn';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const submitRideKudosAction = viaPractice('submitRideKudosAction', () => serverSubmitRideKudosAction);

const label =
  'font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3';

/** Above this many riders the list gets a name filter. */
const FILTER_FROM = 8;

/** Case- and accent-free form of a name, for the filter. */
const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export interface RideKudosFormProps {
  eventId: string;
  ballot: RideKudosBallot;
  /** Called once the vote is saved, with the member's new view of the vote. */
  onSaved?: (view: RideKudosView) => void;
}

/**
 * « Coureur du jour »: pick one other rider of the ride, tick up to three reasons, add a short
 * note if you like. Native radios and checkboxes (accent-color), so keyboard and screen readers
 * get the platform behaviour. Posts through submitRideKudosAction; a second vote replaces the first.
 */
export function RideKudosForm({
  eventId,
  ballot,
  onSaved,
}: RideKudosFormProps): React.ReactElement {
  const uid = useId();
  const { label: groupLabel } = useGroupLabels();
  const [nomineeId, setNomineeId] = useState(ballot.mine?.nomineeId ?? '');
  const [reasons, setReasons] = useState<RideKudosReason[]>(ballot.mine?.reasons ?? []);
  const [note, setNote] = useState(ballot.mine?.note ?? '');
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const query = fold(filter.trim());
  const riders = query
    ? ballot.riders.filter((r) => r.memberId === nomineeId || fold(r.name).includes(query))
    : ballot.riders;
  const full = reasons.length >= RIDE_KUDOS_MAX_REASONS;

  const toggleReason = (id: RideKudosReason, checked: boolean): void => {
    setReasons((current) =>
      checked
        ? RIDE_KUDOS_REASONS.map((r) => r.id).filter((r) => r === id || current.includes(r))
        : current.filter((r) => r !== id)
    );
  };

  const submit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!nomineeId) return;
    setError(null);
    startTransition(async () => {
      const result = await submitRideKudosAction({
        eventId,
        nomineeId,
        reasons,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      if (result.ok) {
        toast.success(
          result.updated ? 'Votre vote est mis à jour.' : 'Merci, votre vote est compté.'
        );
        onSaved?.(result.view);
      } else {
        setError(result.message);
        reportRefusal(result.message);
      }
    });
  };

  return (
    <form
      onSubmit={submit}
      className="space-y-4"
      aria-describedby={error ? `${uid}-erreur` : undefined}
    >
      <fieldset>
        <legend className={label}>Le coureur du jour</legend>
        <p className="mt-1 text-[13px] text-ink-3 dark:text-snow-3">
          L’équipier qui a fait la sortie pour les autres. Le vote est anonyme.
        </p>

        {ballot.riders.length > FILTER_FROM && (
          <div className="mt-2">
            <label htmlFor={`${uid}-filtre`} className="sr-only">
              Chercher un coureur
            </label>
            <input
              id={`${uid}-filtre`}
              type="search"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Chercher un coureur…"
              autoComplete="off"
              className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3"
            />
          </div>
        )}

        <ul className="mt-2 max-h-64 divide-y divide-line overflow-y-auto overscroll-contain rounded-md border border-line bg-white dark:divide-night-line dark:border-night-line dark:bg-night-2">
          {riders.map((r) => (
            <li key={r.memberId}>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 px-3 py-2 text-sm text-ink transition-colors has-checked:bg-paper-2 hover:bg-paper dark:text-snow dark:has-checked:bg-night-3 dark:hover:bg-night-3">
                <input
                  type="radio"
                  name={`${uid}-coureur`}
                  value={r.memberId}
                  checked={nomineeId === r.memberId}
                  onChange={() => setNomineeId(r.memberId)}
                  required
                  className="size-4 shrink-0 accent-brand"
                />
                <span className="min-w-0 flex-1 truncate font-semibold">{r.name}</span>{' '}
                {/* The space above keeps « Bob GR2 » as two words for screen readers. */}
                {r.group && (
                  <span className="shrink-0 font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
                    {groupLabel(r.group)}
                  </span>
                )}
              </label>
            </li>
          ))}
          {riders.length === 0 && (
            <li className="px-3 py-3 text-sm text-ink-3 dark:text-snow-3">
              Aucun coureur à ce nom.
            </li>
          )}
        </ul>
      </fieldset>

      <fieldset>
        <legend className={label}>
          Pourquoi ?{' '}
          <span className="font-normal normal-case tracking-normal">
            · facultatif, {RIDE_KUDOS_MAX_REASONS} au plus
          </span>
        </legend>
        <div className="mt-2 flex flex-wrap gap-2">
          {RIDE_KUDOS_REASONS.map((reason) => {
            const checked = reasons.includes(reason.id);
            return (
              <label
                key={reason.id}
                className={cn(
                  'inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md border px-3 py-1.5 text-sm font-semibold transition-colors duration-150 motion-reduce:transition-none',
                  checked
                    ? 'border-ink bg-paper-2 text-ink dark:border-snow dark:bg-night-3 dark:text-snow'
                    : 'border-line bg-white text-ink-2 hover:border-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3',
                  full &&
                    !checked &&
                    'cursor-not-allowed opacity-50 hover:border-line dark:hover:border-night-line'
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={full && !checked}
                  onChange={(e) => toggleReason(reason.id, e.target.checked)}
                  className="size-4 shrink-0 accent-brand"
                />
                {reason.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <div>
        <div className="mb-1.5 flex items-baseline justify-between">
          <label htmlFor={`${uid}-mot`} className={label}>
            Un petit mot{' '}
            <span className="font-normal normal-case tracking-normal">· facultatif</span>
          </label>
          <span className="text-xs tabular-nums text-ink-3 dark:text-snow-3">
            {note.length}/{RIDE_KUDOS_NOTE_MAX}
          </span>
        </div>
        <input
          id={`${uid}-mot`}
          type="text"
          value={note}
          maxLength={RIDE_KUDOS_NOTE_MAX}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Merci d’avoir attendu après ma crevaison…"
          className="w-full rounded-md border border-line bg-white px-3 py-2 text-sm text-ink placeholder:text-ink-3 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand dark:border-night-line dark:bg-night-2 dark:text-snow dark:placeholder:text-snow-3"
        />
      </div>

      {error && (
        <p
          id={`${uid}-erreur`}
          role="alert"
          className="text-sm font-semibold text-brand-strong dark:text-brand-soft"
        >
          {error}
        </p>
      )}

      <Button type="submit" className="w-full" isLoading={isPending} disabled={!nomineeId}>
        {ballot.mine ? 'Changer mon vote' : 'Voter'}
      </Button>
    </form>
  );
}
