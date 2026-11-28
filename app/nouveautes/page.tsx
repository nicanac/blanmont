import React from 'react';
import type { Metadata } from 'next';
import { DocumentTextIcon } from '@heroicons/react/24/outline';
import SheetHeader, { type SheetLegendRow } from '@/app/components/carte/SheetHeader';
import EmptyState from '@/app/components/ui/EmptyState';
import { getReleases } from '@/app/lib/changelog-source';
import {
  countLabel,
  formatMonth,
  formatReleaseDate,
  groupByMonth,
  leadingKind,
  recentFeatures,
  type ChangelogRelease,
} from '@/app/lib/changelog';
import { MonthArchive, ReleaseTimeline } from '@/app/features/nouveautes/components/ReleaseTimeline';
import { ChangelogAside } from '@/app/features/nouveautes/components/ChangelogAside';

export const metadata: Metadata = {
  title: 'Nouveautés du site',
  description:
    'Journal des versions du site du Cyclo Club Saint-Martin Blanmont : nouvelles fonctions, améliorations et corrections, mise à jour après mise à jour.',
};

/** Releases printed in full at the top; older ones fold into one disclosure per month. */
const RECENT_RELEASES = 12;

function headerLegend(releases: ChangelogRelease[]): SheetLegendRow[] {
  const current = releases[0];
  const first = releases[releases.length - 1];
  const thisMonth = releases.filter((r) => r.date.slice(0, 7) === current.date.slice(0, 7));
  const withFeatures = thisMonth.filter((r) => leadingKind(r) === 'added').length;

  return [
    {
      term: 'Édition en ligne',
      value: `v${current.version}`,
      hint: `Mise en ligne le ${formatReleaseDate(current.date)}`,
    },
    {
      term: formatMonth(current.date),
      value: countLabel(thisMonth.length, 'mise à jour', 'mises à jour'),
      hint:
        withFeatures > 0
          ? `Dont ${withFeatures} avec des nouveautés`
          : 'Corrections et améliorations',
    },
    {
      term: 'Depuis le lancement',
      value: countLabel(releases.length, 'version', 'versions'),
      hint: `Première édition le ${formatReleaseDate(first.date)}`,
    },
  ];
}

export default function NouveautesPage(): React.JSX.Element {
  const releases = getReleases();
  const current = releases[0] ?? null;
  const recent = releases.slice(0, RECENT_RELEASES);
  const archive = groupByMonth(releases.slice(RECENT_RELEASES));

  return (
    <div className="min-h-screen bg-paper pb-20 dark:bg-night">
      <SheetHeader
        sheet={current ? `Nouveautés · Édition ${current.version}` : 'Nouveautés'}
        title="Nouveautés du site"
        description={
          'Le journal des mises à jour du site du club, de la plus récente à la plus ancienne : nouvelles fonctions, améliorations et corrections.'
        }
        legend={current ? headerLegend(releases) : undefined}
      />

      <div className="mx-auto max-w-7xl px-4 pt-10 sm:px-6 lg:px-8">
        {current ? (
          <div className="grid gap-12 lg:grid-cols-12">
            {/* First in the source so phones read the latest features before the long log. */}
            <aside className="lg:sticky lg:top-24 lg:col-span-4 lg:col-start-9 lg:row-start-1 lg:self-start">
              <ChangelogAside features={recentFeatures(releases, 6)} />
            </aside>

            <section
              aria-labelledby="recent-releases-heading"
              className="min-w-0 lg:col-span-8 lg:col-start-1 lg:row-start-1"
            >
              <h2
                id="recent-releases-heading"
                className="border-b border-ink pb-2 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink dark:border-snow-3 dark:text-snow"
              >
                Dernières versions
              </h2>
              <ReleaseTimeline releases={recent} currentVersion={current.version} className="mt-6" />

              {archive.length > 0 && (
                <section aria-labelledby="archive-heading" className="mt-14">
                  <h2
                    id="archive-heading"
                    className="pb-2 font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink dark:text-snow"
                  >
                    Versions précédentes
                  </h2>
                  <MonthArchive months={archive} currentVersion={current.version} />
                </section>
              )}
            </section>
          </div>
        ) : (
          <EmptyState
            icon={DocumentTextIcon}
            title="Journal indisponible"
            description="Le journal des versions n’a pas pu être lu. Il reviendra avec la prochaine mise à jour du site."
            primaryAction={{ label: 'Retour à l’accueil', href: '/' }}
          />
        )}
      </div>
    </div>
  );
}
