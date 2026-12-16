import React from 'react';
import { SheetHeader, type SheetLegendRow } from '@/app/components/carte/SheetHeader';
import { SkeletonBlock, SkeletonLine, SkeletonMap, SkeletonRegion } from '@/app/components/carte/SheetSkeleton';
import BackToCatalogue from '@/app/features/traces/components/BackToCatalogue';
import {
  FeedbackFormSkeleton,
  ReviewsSkeleton,
  TraceRidesSkeleton,
  sectionTitle,
} from './sheet-skeletons';

/** Legend rows every route prints, filled in when the trace arrives. */
const LEGEND_TERMS = ['Distance', 'Dénivelé', 'Direction', 'Départ'];

/**
 * The route sheet while the server reads the trace (opening it from the catalogue, the map or a
 * ride): the same cartouche and body, with the sheet name, the back link and the section titles
 * printed for real, and placeholders the size of the title, the facts, the actions, the map and
 * its profile, the group times, the rides, the reviews and the form. The real sheet then lands
 * in the same places instead of replacing a blank page.
 */
export default function TraceSheetLoading(): React.ReactElement {
  const legend: SheetLegendRow[] = LEGEND_TERMS.map((term) => ({
    term,
    value: <SkeletonLine className="w-24" />,
  }));

  return (
    <div className="min-h-screen bg-paper text-ink dark:bg-night dark:text-snow">
      <SkeletonRegion label="Chargement du parcours…">
        <SheetHeader
          sheet="Parcours & GPX"
          focus={{ x: 50, y: 50 }}
          title={<SkeletonLine className="w-[12ch] max-w-full" />}
          description={
            <span className="block space-y-1">
              <SkeletonLine className="w-full" />
              <SkeletonLine className="w-3/5" />
            </span>
          }
          legend={legend}
          actions={
            <div className="flex flex-wrap items-center gap-3">
              <SkeletonBlock className="h-11 w-44 rounded-md" />
              <SkeletonBlock className="h-11 w-40 rounded-md" />
            </div>
          }
        />
      </SkeletonRegion>

      <div className="mx-auto max-w-7xl px-4 pb-24 pt-6 sm:px-6 lg:px-8">
        <BackToCatalogue />

        <div className="mt-4 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="space-y-12 lg:col-span-8">
            {/* Map (contour lines at its exact height), then the elevation profile under it. */}
            <div
              aria-hidden="true"
              className="sheet-skeleton overflow-hidden rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2"
            >
              <SkeletonMap className="h-[340px] w-full sm:h-[420px]" />
              <div className="border-t border-line px-4 py-3.5 dark:border-night-line">
                <SkeletonLine className="mb-2 w-52 font-narrow text-xs" />
                <SkeletonBlock className="h-36 rounded-sm" />
              </div>
            </div>

            <section className="sheet-skeleton space-y-3">
              <h2 className={sectionTitle}>Temps estimés par groupe</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="space-y-1 rounded-md border border-line bg-white px-3.5 py-3 dark:border-night-line dark:bg-night-2"
                  >
                    <SkeletonLine className="w-12 font-narrow text-legend" />
                    <SkeletonLine className="w-3/4 font-wide text-lg" />
                  </div>
                ))}
              </div>
            </section>

            <TraceRidesSkeleton />

            <section className="space-y-4">
              <h2 className={sectionTitle}>Avis du peloton</h2>
              <ReviewsSkeleton />
            </section>
          </div>

          <aside className="space-y-6 lg:col-span-4">
            <section className="rounded-md border border-line bg-white p-5 dark:border-night-line dark:bg-night-2">
              <h2 className={`${sectionTitle} mb-1`}>Donner votre avis</h2>
              <p className="mb-4 text-sm text-ink-3 dark:text-snow-3">
                Vous avez roulé ce parcours ? Le peloton vous lit.
              </p>
              <FeedbackFormSkeleton />
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}
