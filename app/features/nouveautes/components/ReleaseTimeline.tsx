import React from 'react';
import { ChevronRightIcon } from '@heroicons/react/24/outline';
import Badge from '@/app/components/ui/Badge';
import { cn } from '@/app/utils/cn';
import {
  KIND_LABELS,
  countLabel,
  entriesByKind,
  formatReleaseDate,
  leadingKind,
  releaseAnchor,
  type ChangeKind,
  type ChangelogEntry,
  type ChangelogRelease,
} from '@/app/lib/changelog';

/** Legend ink of each kind, printed as a short road segment (label always beside it). */
export const KIND_SWATCH: Record<ChangeKind, string> = {
  added: 'bg-brand dark:bg-brand-soft',
  changed: 'bg-hydro dark:bg-hydro-soft',
  fixed: 'bg-vert dark:bg-vert-vif',
  chores: 'bg-bistre dark:bg-bistre-soft',
};

/** Lines shown per kind before the rest folds away (the first releases list hundreds). */
const VISIBLE_PER_KIND = 6;

export function KindSwatch({
  kind,
  className,
}: {
  kind: ChangeKind;
  className?: string;
}): React.ReactElement {
  return (
    <span
      className={cn('inline-block h-1.5 w-4 shrink-0 rounded-[1px]', KIND_SWATCH[kind], className)}
      aria-hidden="true"
    />
  );
}

/** Native disclosure marker: a chevron next to the label, turned when open. */
export function DisclosureChevron({ group }: { group: 'more' | 'month' }): React.ReactElement {
  return (
    <ChevronRightIcon
      className={cn(
        'size-3.5 shrink-0 transition-transform duration-150 motion-reduce:transition-none',
        group === 'more' ? 'group-open/more:rotate-90' : 'size-4 group-open/month:rotate-90'
      )}
      aria-hidden="true"
    />
  );
}

function EntryLine({ entry }: { entry: ChangelogEntry }): React.ReactElement {
  const muted = entry.kind === 'chores';
  return (
    <li
      className={cn(
        'leading-relaxed',
        muted ? 'text-[13px] text-ink-3 dark:text-snow-3' : 'text-sm text-ink-2 dark:text-snow-2'
      )}
    >
      {entry.area && (
        <>
          <span className="mr-1 font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink dark:text-snow">
            {entry.area}
          </span>{' '}
        </>
      )}
      {entry.text}
    </li>
  );
}

function KindGroup({
  kind,
  entries,
}: {
  kind: ChangeKind;
  entries: ChangelogEntry[];
}): React.ReactElement {
  const visible = entries.slice(0, VISIBLE_PER_KIND);
  const folded = entries.slice(VISIBLE_PER_KIND);

  return (
    <div className="mt-5 first:mt-0">
      <h4 className="flex items-center gap-2 font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
        <KindSwatch kind={kind} />
        {KIND_LABELS[kind]}
      </h4>
      <ul role="list" className="mt-2 space-y-1.5">
        {visible.map((entry, i) => (
          <EntryLine key={i} entry={entry} />
        ))}
      </ul>
      {folded.length > 0 && (
        <details className="group/more mt-2">
          <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand-strong hover:text-brand dark:text-brand-soft [&::-webkit-details-marker]:hidden">
            <DisclosureChevron group="more" />
            <span className="group-open/more:hidden">
              {folded.length > 1 ? `Voir les ${folded.length} autres` : 'Voir l’autre'}
            </span>
            <span className="hidden group-open/more:inline">Masquer</span>
          </summary>
          <ul role="list" className="mt-1 space-y-1.5">
            {folded.map((entry, i) => (
              <EntryLine key={i} entry={entry} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ReleaseItem({
  release,
  isCurrent,
}: {
  release: ChangelogRelease;
  isCurrent: boolean;
}): React.ReactElement {
  const groups = entriesByKind(release);
  const withFeatures = leadingKind(release) === 'added';

  return (
    <li
      id={releaseAnchor(release.version)}
      className="group/release grid scroll-mt-24 grid-cols-[1.25rem_minmax(0,1fr)] gap-x-4 sm:grid-cols-[8.5rem_1.25rem_minmax(0,1fr)] sm:gap-x-6"
    >
      {/* Route rail with a waypoint per release: filled = live, red ring = new features. */}
      <div
        className="relative col-start-1 row-span-2 row-start-1 sm:col-start-2 sm:row-span-1"
        aria-hidden="true"
      >
        <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line group-last/release:bottom-auto group-last/release:h-3 dark:bg-night-line" />
        <span
          className={cn(
            'relative mx-auto mt-1.5 block size-3 rounded-full border-2',
            isCurrent
              ? 'border-brand bg-brand dark:border-brand-soft dark:bg-brand-soft'
              : withFeatures
                ? 'border-brand bg-paper dark:border-brand-soft dark:bg-night'
                : 'border-ink-3 bg-paper dark:border-snow-3 dark:bg-night'
          )}
        />
      </div>

      <div className="col-start-2 row-start-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 sm:col-start-1 sm:block sm:text-right">
        <h3 className="font-semiwide text-lg font-bold leading-tight tabular-nums text-ink dark:text-snow">
          v{release.version}
        </h3>
        <p className="font-narrow text-xs font-semibold uppercase tracking-[0.08em] text-ink-3 sm:mt-0.5 dark:text-snow-3">
          <time dateTime={release.date}>{formatReleaseDate(release.date, 'short')}</time>
        </p>
        {isCurrent && (
          <Badge variant="success" size="sm" className="sm:mt-2">
            En ligne
          </Badge>
        )}
      </div>

      <div className="col-start-2 row-start-2 min-w-0 pb-10 pt-3 group-last/release:pb-0 sm:col-start-3 sm:row-start-1 sm:pt-0.5">
        {groups.length > 0 ? (
          groups.map((group) => (
            <KindGroup key={group.kind} kind={group.kind} entries={group.entries} />
          ))
        ) : (
          <p className="text-sm text-ink-3 dark:text-snow-3">
            Réglages techniques, sans changement visible sur le site.
          </p>
        )}
      </div>
    </li>
  );
}

/** Releases on a route rail, newest first: version and date, then the changes by kind. */
export function ReleaseTimeline({
  releases,
  currentVersion,
  className,
}: {
  releases: ChangelogRelease[];
  currentVersion: string | null;
  className?: string;
}): React.ReactElement {
  return (
    <ol role="list" className={className}>
      {releases.map((release) => (
        <ReleaseItem
          key={release.version}
          release={release}
          isCurrent={release.version === currentVersion}
        />
      ))}
    </ol>
  );
}

/** Older releases, one closed disclosure per month ("Octobre 2026 · 4 versions"). */
export function MonthArchive({
  months,
  currentVersion,
}: {
  months: { key: string; label: string; releases: ChangelogRelease[] }[];
  currentVersion: string | null;
}): React.ReactElement {
  return (
    <div className="divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
      {months.map((month) => {
        const newest = month.releases[0];
        const oldest = month.releases[month.releases.length - 1];
        return (
          <details key={month.key} className="group/month">
            <summary className="flex min-h-[44px] cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1 py-3 text-ink hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft [&::-webkit-details-marker]:hidden">
              <DisclosureChevron group="month" />
              <span className="font-semiwide text-base font-bold uppercase tracking-[0.02em]">
                {month.label}
              </span>
              {/* Flex gaps are not spaces: keep the month and its count apart when read aloud. */}
              <span className="sr-only">, </span>
              <span className="font-narrow text-xs font-semibold uppercase tracking-[0.08em] text-ink-3 tabular-nums dark:text-snow-3">
                {countLabel(month.releases.length, 'version', 'versions')}
                {month.releases.length > 1 && (
                  <span className="normal-case tracking-[0.04em]">
                    {' '}
                    · v{oldest.version} → v{newest.version}
                  </span>
                )}
              </span>
            </summary>
            <ReleaseTimeline
              releases={month.releases}
              currentVersion={currentVersion}
              className="pb-8 pt-4"
            />
          </details>
        );
      })}
    </div>
  );
}
