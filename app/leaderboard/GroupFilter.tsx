'use client';

import { RoadSwatch } from '../components/carte/RoadSwatch';
import { CYCLING_GROUPS, type CyclingGroup } from '../constants/cycling';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { ALL_GROUPS, type GroupFilterOption } from './group-filter';

/** The road swatch of a configured code (`A-` draws like `A`), or null for a group with no road class. */
function swatchOf(code: string): CyclingGroup | null {
    const upper = code.toUpperCase();
    return CYCLING_GROUPS.find((g) => g.toUpperCase() === upper) ?? (upper.startsWith('A') ? 'A' : null);
}

const chipClass = (active: boolean): string =>
    `inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-sm border px-3.5 font-narrow text-sm font-bold transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-vert ${
        active
            ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
            : 'border-line bg-white text-ink-2 hover:border-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3'
    }`;

/**
 * Chooses the group the season podium and ranking are drawn for: « Tous » or one group,
 * each with its ranked riders. Ranks are recomputed inside the group.
 */
export function GroupFilter({
    options,
    value,
    total,
    onChange,
}: {
    options: ReadonlyArray<GroupFilterOption>;
    value: string;
    /** Ranked riders of the whole club. */
    total: number;
    onChange: (key: string) => void;
}): React.ReactElement | null {
    const { label } = useGroupLabels();
    // One group only: nothing to choose.
    if (options.length < 2) return null;

    return (
        <div role="group" aria-label="Filtrer le classement par groupe" className="no-scrollbar mb-10 flex max-w-full items-center gap-2 overflow-x-auto">
            <span className="mr-1 shrink-0 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">Groupe</span>
            <button type="button" aria-pressed={value === ALL_GROUPS} onClick={() => onChange(ALL_GROUPS)} className={chipClass(value === ALL_GROUPS)}>
                Tous <span className="tabular-nums opacity-70">{total}</span>
            </button>
            {options.map((option) => {
                const swatch = swatchOf(option.key);
                const active = value === option.key;
                return (
                    <button key={option.key} type="button" aria-pressed={active} onClick={() => onChange(option.key)} className={chipClass(active)}>
                        {swatch ? <RoadSwatch group={swatch} className="w-6" /> : null}
                        {label(option.key)} <span className="tabular-nums opacity-70">{option.count}</span>
                    </button>
                );
            })}
        </div>
    );
}
