import React from 'react';
import { SegmentBar } from '@/app/components/carte/SegmentBar';
import { ProgressTick } from '@/app/components/carte/ProgressTick';
import { cotisationSegments, type MembersCoverage } from '../cotisation-split';

/**
 * The directory at a glance: cotisations as one segmented bar (à jour, honneur, non affilié,
 * en attente) and, beside the legend, how many members carry an ICE contact and a live NFC badge.
 */
export default function MembersCoverageBar({ coverage }: { coverage: MembersCoverage }): React.ReactElement | null {
  if (coverage.total === 0) return null;
  const rows = [
    { key: 'ice', label: 'Contacts ICE', value: coverage.withIce },
    { key: 'nfc', label: 'Badges NFC', value: coverage.withBadge },
  ];
  return (
    <section
      aria-labelledby="members-coverage-heading"
      className="rounded-md border border-line bg-paper p-4 dark:border-night-line dark:bg-night-2"
    >
      <h2
        id="members-coverage-heading"
        className="mb-2 font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3"
      >
        Cotisations · {coverage.total} membres
      </h2>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_16rem] md:items-start">
        <SegmentBar label="Cotisations" segments={cotisationSegments(coverage)} legend barClassName="h-3" />
        <dl className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 font-narrow text-legend font-bold uppercase tracking-[0.06em] text-ink-2 dark:text-snow-2">
          {rows.map((row) => (
            <React.Fragment key={row.key}>
              <dt>{row.label}</dt>
              <dd className="contents">
                <ProgressTick
                  value={row.value}
                  max={coverage.total}
                  ticks={10}
                  ink="hydro"
                  label={row.label}
                  valueText={`${row.value} sur ${coverage.total} membres`}
                />
                <span className="tabular-nums text-ink-3 dark:text-snow-3">
                  {row.value}/{coverage.total}
                </span>
              </dd>
            </React.Fragment>
          ))}
        </dl>
      </div>
    </section>
  );
}
