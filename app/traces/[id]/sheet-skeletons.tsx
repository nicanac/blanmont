import React from 'react';
import { SkeletonBlock, SkeletonLine, SkeletonRegion } from '@/app/components/carte/SheetSkeleton';

/**
 * Placeholders of the route sheet (/traces/[id]) for the parts that stream in after the page:
 * the calendar rides, the reviews and the review form. The route loading state
 * (`loading.tsx`) prints them too, so a member opening a trace sees the same sheet fill in.
 *
 * Headings are known and printed for real (without their id: the streamed section owns it);
 * only what is still loading is a placeholder, sized like the real rows.
 */

export const sectionTitle = 'font-semiwide text-lg font-extrabold text-ink dark:text-snow';

/** « Au calendrier du club » while the calendar is read: the next-ride plate and the timeline. */
export function TraceRidesSkeleton(): React.ReactElement {
  return (
    <SkeletonRegion label="Chargement des sorties du calendrier…" className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className={sectionTitle}>Au calendrier du club</h2>
        <SkeletonLine className="w-36 font-narrow text-sm" />
      </div>
      {/* Date plate (w-16) beside the place and departure, as on an upcoming ride. */}
      <div className="flex items-stretch gap-4 rounded-sm border border-line bg-white p-4 dark:border-night-line dark:bg-night-2">
        <SkeletonBlock className="h-[4.75rem] w-16 shrink-0 rounded-sm" />
        <div className="min-w-0 flex-1 space-y-1">
          <SkeletonLine className="w-24 font-narrow text-xs" />
          <SkeletonLine className="w-2/3 font-semiwide text-base" />
          <SkeletonLine className="w-1/3 font-narrow text-xs" />
        </div>
      </div>
      <ol className="space-y-4 border-l border-line pl-4 dark:border-night-line" aria-hidden="true">
        {[0, 1].map((i) => (
          <li key={i} className="space-y-1">
            <SkeletonLine className="w-28 font-narrow text-xs" />
            <SkeletonLine className="w-1/2 text-sm" />
          </li>
        ))}
      </ol>
    </SkeletonRegion>
  );
}

/** The average beside « Avis du peloton » while the reviews are read. */
export function ReviewsAverageSkeleton(): React.ReactElement {
  return (
    <span className="sheet-skeleton inline-flex" aria-hidden="true">
      <SkeletonLine className="w-24 font-narrow text-sm" />
    </span>
  );
}

/** The review list while it is read: two rows of avatar, name, stars and comment. */
export function ReviewsSkeleton(): React.ReactElement {
  return (
    <SkeletonRegion label="Chargement des avis du peloton…">
      <ul className="divide-y divide-line rounded-md border border-line bg-white dark:divide-night-line dark:border-night-line dark:bg-night-2">
        {[0, 1].map((i) => (
          <li key={i} className="flex items-start gap-3.5 p-4 sm:p-5">
            <SkeletonBlock className="size-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1">
              <div className="flex items-center justify-between gap-3">
                <SkeletonLine className="w-32 text-sm" />
                <SkeletonLine className="w-20 text-sm" />
              </div>
              <SkeletonLine className="w-full text-sm" />
              <SkeletonLine className="w-3/5 text-sm" />
            </div>
          </li>
        ))}
      </ul>
    </SkeletonRegion>
  );
}

/**
 * The review form while the reviews or the session are read: the byline, the comment and the
 * button, about the height of the member form (a guest gets a shorter sign-in link).
 */
export function FeedbackFormSkeleton(): React.ReactElement {
  return (
    <SkeletonRegion label="Chargement du formulaire d’avis…" className="space-y-4">
      <SkeletonLine className="w-2/3 text-xs" />
      <SkeletonBlock className="h-24 rounded-md" />
      <SkeletonBlock className="h-11 rounded-md" />
    </SkeletonRegion>
  );
}
