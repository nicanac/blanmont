import { KeyPointIcon } from '@/app/features/planner/components/KeyPointIcon';
import { KEY_POINT_META, type PlacedKeyPoint } from '@/app/features/planner/lib/key-points';
import { formatNumber } from '@/app/utils/format';

/** Stops of a route on its sheet, in riding order: where to fill the bottles, eat and have a coffee. */
export default function TraceKeyPoints({ points, titleClass }: { points: PlacedKeyPoint[]; titleClass: string }): React.ReactElement | null {
  if (!points.length) return null;
  return (
    <section aria-labelledby="trace-arrets" className="space-y-3">
      <h2 id="trace-arrets" className={titleClass}>
        Arrêts sur le parcours
      </h2>
      <ol className="divide-y divide-line rounded-md border border-line bg-white dark:divide-night-line dark:border-night-line dark:bg-night-2">
        {points.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-3.5 py-2.5">
            <KeyPointIcon kind={p.kind} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-ink dark:text-snow">{p.name}</span>
              {p.name !== KEY_POINT_META[p.kind].label ? (
                <span className="block text-xs text-ink-3 dark:text-snow-3">{KEY_POINT_META[p.kind].label}</span>
              ) : null}
            </span>
            <span className="font-narrow text-sm font-bold tabular-nums text-ink-2 dark:text-snow-2">km&nbsp;{formatNumber(Math.round(p.atM / 1000))}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
