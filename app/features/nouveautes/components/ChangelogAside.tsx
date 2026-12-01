import React from 'react';
import {
  KIND_LABELS,
  KIND_ORDER,
  formatReleaseDate,
  releaseAnchor,
  type ChangeKind,
  type ChangelogEntry,
  type ChangelogRelease,
} from '@/app/lib/changelog';
import { KindSwatch } from './ReleaseTimeline';

const KIND_HINTS: Record<ChangeKind, string> = {
  added: 'Une fonction qui n’existait pas encore',
  changed: 'Une page ou un outil revu',
  fixed: 'Un problème réglé',
  chores: 'Travail technique, sans effet visible',
};

/**
 * Side column of /nouveautes: the latest features as a short list (each one jumps to its
 * release), then the legend of the kinds, printed like the legend block of a map sheet.
 */
export function ChangelogAside({
  features,
}: {
  features: { entry: ChangelogEntry; release: ChangelogRelease }[];
}): React.ReactElement {
  return (
    <div className="space-y-8">
      {features.length > 0 && (
        <section
          aria-labelledby="latest-features-heading"
          className="corner-ticks border border-line bg-white p-6 dark:border-night-line dark:bg-night-2 dark:[--tick:var(--color-snow-3)]"
        >
          <h2
            id="latest-features-heading"
            className="font-wide text-base font-extrabold uppercase leading-tight text-ink dark:text-snow"
          >
            Dernières nouveautés
          </h2>
          <ol role="list" className="mt-4 divide-y divide-line dark:divide-night-line">
            {features.map(({ entry, release }, i) => (
              <li key={`${release.version}-${i}`} className="py-3 first:pt-0 last:pb-0">
                <a
                  href={`#${releaseAnchor(release.version)}`}
                  className="group block rounded-sm text-sm leading-snug text-ink hover:text-brand-strong dark:text-snow dark:hover:text-brand-soft"
                >
                  {entry.area && (
                    <span className="block font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                      {entry.area}
                    </span>
                  )}
                  <span className="mt-0.5 block font-semibold underline-offset-[0.25em] group-hover:underline">
                    {entry.text}
                  </span>
                  <span className="mt-1 block font-narrow text-xs tabular-nums text-ink-3 dark:text-snow-3">
                    v{release.version} ·{' '}
                    <time dateTime={release.date}>{formatReleaseDate(release.date, 'short')}</time>
                  </span>
                </a>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="changelog-legend-heading">
        <h2
          id="changelog-legend-heading"
          className="border-b border-ink pb-2 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink dark:border-snow-3 dark:text-snow"
        >
          Légende
        </h2>
        <dl className="mt-3 space-y-2.5">
          {KIND_ORDER.map((kind) => (
            <div key={kind} className="grid grid-cols-[1rem_minmax(0,1fr)] items-baseline gap-x-3">
              <dt className="contents">
                <KindSwatch kind={kind} className="translate-y-[-2px]" />
                <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-snow">
                  {KIND_LABELS[kind]}
                </span>
              </dt>
              <dd className="col-start-2 text-xs text-ink-3 dark:text-snow-3">{KIND_HINTS[kind]}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-4 border-t border-line pt-3 text-xs leading-relaxed text-ink-3 dark:border-night-line dark:text-snow-3">
          Chaque ligne reprend la note de développement de la mise à jour, souvent rédigée en
          anglais. Les correctifs de sécurité sont décrits sans détail.
        </p>
      </section>
    </div>
  );
}
