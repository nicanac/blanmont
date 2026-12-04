import { StarIcon } from '@heroicons/react/20/solid';
import { ratingDistribution } from '../lib/route-charts';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

/**
 * How the members rated a route: one amber bar per star, 5 → 1, scaled on the most given
 * rating. Printed above the reviews once there are at least two of them.
 */
export default function RatingDistribution({
  ratings,
}: {
  ratings: ReadonlyArray<number | string | null | undefined>;
}): React.ReactElement | null {
  const rows = ratingDistribution(ratings);
  const total = rows.reduce((sum, r) => sum + r.count, 0);
  if (total < 2) return null;
  const top = Math.max(...rows.map((r) => r.count));

  return (
    <ul aria-label="Répartition des notes" className="max-w-md space-y-1.5">
      {rows.map(({ stars, count }) => (
        <li key={stars} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-2.5 text-xs">
          <span className="inline-flex items-center gap-1 font-narrow font-bold tabular-nums text-ink-2 dark:text-snow-2">
            {stars}
            <StarIcon className="size-3.5 text-ambre" aria-hidden="true" />
          </span>
          <span className="h-2 overflow-hidden rounded-[1px] bg-paper-2 dark:bg-night-3" aria-hidden="true">
            <span
              style={{ '--w': `${top > 0 ? (count / top) * 100 : 0}%` } as CSSVars}
              className="block h-full w-(--w) bg-ambre"
            />
          </span>
          <span className="text-right tabular-nums text-ink-3 dark:text-snow-3">
            {count}
            <span className="sr-only">
              {' '}
              avis à {stars} étoile{stars > 1 ? 's' : ''}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
