import { formatNumber } from '@/app/utils/format';
import { cn } from '@/app/utils/cn';
import { sparkPaths } from '../lib/route-charts';

const W = 120;
const H = 28;

/**
 * A route's elevation drawn as a bistre sparkline (catalogue card, table row).
 * The shape is decorative; the low and high points are read out for screen readers.
 */
export default function ElevationSpark({
  values,
  className,
}: {
  values: ReadonlyArray<number>;
  className?: string;
}): React.ReactElement | null {
  const paths = sparkPaths(values, W, H, 2);
  if (!paths) return null;
  return (
    <span className={cn('block text-bistre dark:text-bistre-soft', className)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="block h-full w-full overflow-visible"
        aria-hidden="true"
        focusable="false"
      >
        <path d={paths.area} fill="currentColor" fillOpacity={0.14} />
        <path
          d={paths.line}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="sr-only">
        Profil altimétrique de {formatNumber(paths.min, 0)} à {formatNumber(paths.max, 0)} m
      </span>
    </span>
  );
}
