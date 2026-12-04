import { cn } from '@/app/utils/cn';

/** One point per season, oldest first: the Carrés Verts a member earned that year. */
export function seasonSeries(
    breakdown: Record<number, { carres: number }>,
    years: ReadonlyArray<number>
): { year: number; carres: number }[] {
    return [...new Set(years)]
        .sort((a, b) => a - b)
        .map((year) => ({ year, carres: breakdown[year]?.carres ?? 0 }));
}

const W = 72;
const H = 22;
const PAD = 3;

/**
 * Per-season sparkline of the Panthéon: how many Carrés Verts a member earned each season,
 * on a shared scale (`max`) so rows compare. The latest season's point is inked green.
 */
export function SeasonSparkline({
    series,
    max,
    className,
}: {
    series: ReadonlyArray<{ year: number; carres: number }>;
    /** Top of the scale, shared by every row of the table. */
    max: number;
    className?: string;
}): React.ReactElement | null {
    if (series.length < 2) return null;
    const top = Math.max(1, max);
    const pts = series.map((s, i) => ({
        ...s,
        x: PAD + (i / (series.length - 1)) * (W - PAD * 2),
        y: PAD + (H - PAD * 2) * (1 - s.carres / top),
    }));
    const last = pts[pts.length - 1];
    const label = `Carrés Verts par saison : ${series.map((s) => `${s.year} : ${s.carres}`).join(', ')}`;
    return (
        <svg
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={label}
            className={cn('h-[22px] w-[72px] overflow-visible text-ink-3 dark:text-snow-3', className)}
        >
            <line x1={PAD} x2={W - PAD} y1={H - PAD} y2={H - PAD} stroke="currentColor" strokeOpacity={0.3} strokeWidth={1} />
            <polyline
                points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                strokeLinejoin="round"
                strokeLinecap="round"
            />
            {pts.slice(0, -1).map((p) => (
                <circle key={p.year} cx={p.x} cy={p.y} r={1.75} fill="currentColor" />
            ))}
            <circle cx={last.x} cy={last.y} r={3} className="fill-vert dark:fill-vert-vif" />
        </svg>
    );
}
