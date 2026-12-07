'use client';

import { memo } from 'react';
import { GroupBadge, RankMovement, rankMovementLabel } from './leaderboard-badges';
import type { LeaderboardEntry } from './leaderboard-types';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

export type MatrixRow = {
    entry: LeaderboardEntry;
    rank: number;
    /** Places gained at the latest ride (see `rankMovements`). */
    move: number | null | undefined;
    /** One flag per ride of the season, aligned with the profile's bars. */
    attended: boolean[];
};


const MatrixLine = memo(function MatrixLine({
    row,
    since,
    onSelect,
}: {
    row: MatrixRow;
    since: string;
    onSelect: (id: string) => void;
}): React.ReactElement {
    const { entry, rank, move, attended } = row;
    const moveLabel = rankMovementLabel(move, since);
    const present = attended.filter(Boolean).length;
    return (
        <tr
            className={`relative transition-colors duration-150 hover:bg-paper-2 has-[button:focus-visible]:bg-paper-2 has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-inset has-[button:focus-visible]:ring-brand dark:hover:bg-night-3 dark:has-[button:focus-visible]:bg-night-3 @max-[44rem]:grid @max-[44rem]:grid-cols-[2.75rem_minmax(0,1fr)_auto] @max-[44rem]:items-center @max-[44rem]:gap-x-3 @max-[44rem]:gap-y-2 @max-[44rem]:px-4 @max-[44rem]:py-3`}
        >
            <td className={`whitespace-nowrap py-3 pl-4 pr-3 font-narrow text-sm font-bold text-ink tabular-nums sm:pl-6 dark:text-snow @max-[44rem]:col-start-1 @max-[44rem]:row-start-1 @max-[44rem]:p-0`}>
                <span className="inline-flex items-baseline gap-1.5">
                    #{rank}
                    <RankMovement move={move} since={since} />
                </span>
            </td>
            <th
                scope="row"
                className={`whitespace-nowrap py-3 pl-1 pr-3 text-left text-sm font-medium text-ink dark:text-snow @max-[44rem]:col-start-2 @max-[44rem]:row-start-1 @max-[44rem]:truncate @max-[44rem]:p-0`}
            >
                {/* The name is the row's control; its ::after stretches the hit area over the whole row. */}
                <button
                    type="button"
                    onClick={() => onSelect(entry.id)}
                    aria-label={`Voir les présences de ${entry.name}, rang ${rank}${moveLabel ? `, ${moveLabel.charAt(0).toLowerCase()}${moveLabel.slice(1)}` : ''}`}
                    className="cursor-pointer text-left font-medium after:absolute after:inset-0 after:content-[''] focus-visible:outline-none"
                >
                    {entry.name}
                </button>
            </th>
            <td className={`whitespace-nowrap px-3 py-3 text-sm @max-[44rem]:col-start-3 @max-[44rem]:row-start-1 @max-[44rem]:p-0`}>
                <GroupBadge group={entry.group} />
            </td>
            <td className={`w-full px-3 py-3 @max-[44rem]:col-span-2 @max-[44rem]:col-start-2 @max-[44rem]:row-start-2 @max-[44rem]:p-0`}>
                <span
                    role="img"
                    aria-label={`Présent à ${present} sortie${present > 1 ? 's' : ''} sur ${attended.length}`}
                    className="relative flex h-3.5 w-[min(100%,calc(var(--n)*6px))] gap-px after:pointer-events-none after:absolute after:-inset-y-2 after:left-[calc(var(--col)*(100%+1px)/var(--n)-1px)] after:w-[calc((100%-(var(--n)-1)*1px)/var(--n)+2px)] after:border-x after:border-ink/70 after:content-[''] dark:after:border-snow/70"
                >
                    {attended.map((here, i) => (
                        <span
                            key={i}
                            className={`min-w-0 flex-1 rounded-[1px] ${here ? 'bg-vert dark:bg-vert-vif' : 'bg-line dark:bg-night-line'}`}
                        />
                    ))}
                </span>
            </td>
            <td className={`whitespace-nowrap py-3 pl-3 pr-4 text-right sm:pr-6 @max-[44rem]:col-start-1 @max-[44rem]:row-start-2 @max-[44rem]:p-0 @max-[44rem]:text-left`}>
                <span className="font-narrow text-base font-bold text-ink tabular-nums dark:text-snow">
                    {entry.rides}
                    <span className={`ml-1 hidden text-xs font-semibold text-ink-3 dark:text-snow-3 @max-[44rem]:inline`}>
                        {entry.rides > 1 ? 'sorties' : 'sortie'}
                    </span>
                </span>
            </td>
        </tr>
    );
});

/**
 * The whole season ranking as one attendance matrix: a row per rider, a column per club ride.
 * Filled squares print like the woodland of the map, densest at the top of the ranking. The
 * ride chosen in the season profile is bracketed in every row (CSS variables only, so moving
 * it never re-renders the rows).
 */
export function SeasonMatrix({
    rows,
    rideCount,
    active,
    since,
    year,
    onSelect,
}: {
    rows: MatrixRow[];
    rideCount: number;
    active: number;
    since: string;
    year: number;
    onSelect: (id: string) => void;
}): React.ReactElement {
    return (
        <div
            style={{ '--col': String(active), '--n': String(Math.max(1, rideCount)) } as CSSVars}
            className="@container border-t-2 border-ink dark:border-snow-2"
        >
            <table className={`min-w-full divide-y divide-line dark:divide-night-line @max-[44rem]:block`}>
                <caption className="sr-only">
                    Classement complet du Carré Vert {year} : rang, cycliste, groupe, relevé des sorties du club et
                    total
                </caption>
                <thead className={`@max-[44rem]:hidden`}>
                    <tr>
                        {['Rang', 'Cycliste', 'Groupe', 'Relevé des sorties', 'Sorties'].map((label, i) => (
                            <th
                                key={label}
                                scope="col"
                                className={`py-3 font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3 ${
                                    i === 0 ? 'pl-4 pr-3 text-left sm:pl-6' : i === 4 ? 'pl-3 pr-4 text-right sm:pr-6' : i === 1 ? 'pl-1 pr-3 text-left' : 'px-3 text-left'
                                }`}
                            >
                                {label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody className={`divide-y divide-line dark:divide-night-line @max-[44rem]:block`}>
                    {rows.map((row) => (
                        <MatrixLine key={row.entry.id} row={row} since={since} onSelect={onSelect} />
                    ))}
                </tbody>
            </table>
        </div>
    );
}
