import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon, QrCodeIcon } from '@heroicons/react/24/outline';
import Badge from '@/app/components/ui/Badge';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import {
  COTISATION_STATE_LABEL,
  cotisationState,
  cotisationValidity,
  type CotisationState,
  type CotisationStatus,
  type SeasonAttendance,
} from '@/app/lib/member-pass';

const STATE_VARIANT: Record<CotisationState, 'success' | 'warning' | 'danger' | 'paper'> = {
  'a-jour': 'success',
  honneur: 'success',
  'en-attente': 'warning',
  expiree: 'danger',
  'non-affilie': 'paper',
};

/**
 * « Mon pass » block of the app dashboard (docs/pwa.md « Mon tableau »): one tap to the member
 * card and its check-in QR code, with the cotisation status and its validity, and the rides
 * ticked this season against the same date last season. Members only (the loader never builds
 * it for a guest).
 */
export default function PassCard({
  memberName,
  cotisationStatus,
  cotisationPaidAt,
  attendance,
}: {
  memberName: string;
  cotisationStatus?: CotisationStatus;
  cotisationPaidAt?: string;
  attendance?: SeasonAttendance;
}): React.ReactElement {
  const season = attendance?.season ?? new Date().getFullYear();
  const state = cotisationState(cotisationStatus, cotisationPaidAt, season);
  const scale = Math.max(1, attendance?.current ?? 0, attendance?.previous ?? 0);
  const ahead = attendance ? attendance.current - attendance.previous : 0;

  return (
    <section
      aria-labelledby="tableau-pass-title"
      className="border-b border-line bg-paper py-8 dark:border-night-line dark:bg-night"
    >
      <div className="mx-auto max-w-7xl space-y-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/profile/pass"
          className="neatline group flex min-h-[44px] items-center gap-4 bg-white p-5 transition-colors hover:bg-paper-2 dark:bg-night-2 dark:hover:bg-night-3"
        >
          <QrCodeIcon className="size-10 shrink-0 text-brand dark:text-brand-soft" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <span className="block font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
              Carte de membre
            </span>
            <h2
              id="tableau-pass-title"
              className="mt-0.5 font-semiwide text-lg font-extrabold uppercase leading-tight text-ink dark:text-snow"
            >
              Mon pass
            </h2>
            {memberName && (
              <span className="mt-1 block truncate text-sm text-ink-2 dark:text-snow-2">
                {memberName} · QR de pointage et contact ICE
              </span>
            )}
            <span className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
              <Badge variant={STATE_VARIANT[state]} size="sm" className="rounded-full font-narrow font-bold uppercase tracking-[0.06em]">
                {COTISATION_STATE_LABEL[state]}
              </Badge>
              <span className="text-xs tabular-nums text-ink-3 dark:text-snow-3">
                {cotisationValidity(state, cotisationPaidAt, season)}
              </span>
            </span>
          </span>
          <ArrowRightIcon
            className="size-5 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 dark:text-snow-3"
            aria-hidden="true"
          />
        </Link>

        {attendance && (attendance.current > 0 || attendance.previous > 0) && (
          <div className="neatline space-y-2.5 bg-white p-5 dark:bg-night-2">
            <p className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
                Ma saison {season}
              </span>
              <span className="font-narrow text-xs font-bold tabular-nums text-ink-2 dark:text-snow-2">
                {ahead === 0 ? '=' : ahead > 0 ? `▲ +${ahead}` : `▼ ${ahead}`}
                <span className="font-normal text-ink-3 dark:text-snow-3"> vs {season - 1} à la même date</span>
              </span>
            </p>
            <div className="grid grid-cols-[minmax(0,7rem)_1fr_auto] items-center gap-x-3 gap-y-2 text-xs">
              <span className="text-ink-2 dark:text-snow-2">Cette saison</span>
              <ProgressTick
                value={attendance.current}
                max={scale}
                label={`Sorties pointées en ${season}`}
                valueText={`${attendance.current} sortie${attendance.current > 1 ? 's' : ''}`}
                ink="vert"
              />
              <span className="font-narrow font-bold tabular-nums text-ink dark:text-snow">{attendance.current}</span>
              <span className="text-ink-3 dark:text-snow-3">{season - 1}, même date</span>
              <ProgressTick
                value={attendance.previous}
                max={scale}
                label={`Sorties pointées en ${season - 1} à la même date`}
                valueText={`${attendance.previous} sortie${attendance.previous > 1 ? 's' : ''}`}
                ink="ink-3"
              />
              <span className="font-narrow font-bold tabular-nums text-ink-3 dark:text-snow-3">{attendance.previous}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
