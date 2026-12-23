'use client';

import { memo } from 'react';
import { CarreStrip, GroupBadge, RankMovement, rankMovementLabel } from './leaderboard-badges';
import type { LeaderboardEntry } from './leaderboard-types';

export type MatrixRow = {
    entry: LeaderboardEntry;
    rank: number;
    /** Places gained at the latest ride (see `rankMovements`). */
    move: number | null | undefined;
};


const MatrixLine = memo(function MatrixLine({
    row,
    possible,
    since,
    onSelect,
}: {
    row: MatrixRow;
    possible: number;
    since: string;
    onSelect: (id: string) => void;
}): React.ReactElement {
    const { entry, rank, move } = row;
    const moveLabel = rankMovementLabel(move, since);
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
                <CarreStrip rides={entry.rides} possible={possible} />
            </td>
            <td className={`whitespace-nowrap py-3 pl-3 pr-4 text-right sm:pr-6 @max-[44rem]:col-start-1 @max-[44rem]:row-start-2 @max-[44rem]:p-0 @max-[44rem]:pr-2.5 @max-[44rem]:text-left`}>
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
 * The whole season ranking, a row per rider. Each row carries the rider's Carré Vert, the same
 * squares as the podium plates: one per eligible ride, filled for each ride done.
 */
export function SeasonMatrix({
    rows,
    possible,
    since,
    year,
    onSelect,
}: {
    rows: MatrixRow[];
    /** Eligible rides of the season: one square each. */
    possible: number;
    since: string;
    year: number;
    onSelect: (id: string) => void;
}): React.ReactElement {
    return (
        <div className="@container border-t-2 border-ink dark:border-snow-2">
            <table className={`min-w-full divide-y divide-line dark:divide-night-line @max-[44rem]:block`}>
                <caption className="sr-only">
                    Classement complet du Carré Vert {year} : rang, cycliste, groupe, Carré Vert et
                    total
                </caption>
                <thead className={`@max-[44rem]:hidden`}>
                    <tr>
                        {['Rang', 'Cycliste', 'Groupe', 'Carré Vert', 'Sorties'].map((label, i) => (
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
                        <MatrixLine key={row.entry.id} row={row} possible={possible} since={since} onSelect={onSelect} />
                    ))}
                </tbody>
            </table>
        </div>
    );
}
