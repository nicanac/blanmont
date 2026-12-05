import { HallOfFameMember } from '../lib/carreVert';
import { ordinalRank } from './ranking';
import { SeasonSparkline, seasonSeries } from './SeasonSparkline';
import {
    CarreStrip,
    FidelityGradeBadge,
    formatFrenchDate,
    HonorsBadge,
    GroupBadge,
    PodiumMedalBadge,
    RankMovement,
} from './leaderboard-badges';
import type { LeaderboardEntry } from './leaderboard-types';

/** The three podium cards of a season and of the Panthéon. */
// Podium placement: phones list the cards in rank order; wide screens put the winner in the middle (#305).
export const MOBILE_ORDER = ['order-1', 'order-2', 'order-3'] as const;
export const DESKTOP_ORDER = ['lg:order-1', 'lg:order-2', 'lg:order-3'] as const;

// Seasonal Podium Card Component (Flat-by-default, hairline depth)
export const SeasonalPodiumCard = ({
    entry,
    rank,
    onSelect,
    tied,
    totalPossibleRides,
    selectedYear,
    move,
    since,
}: {
    entry: LeaderboardEntry;
    rank: number;
    /** The rank is shared with another rider ("1er ex æquo"). */
    tied: boolean;
    onSelect: (id: string) => void;
    totalPossibleRides: number;
    selectedYear: number;
    /** Places gained at the latest ride (see `rankMovements`). */
    move?: number | null;
    since: string;
}): React.ReactElement => {
    const rankLabel = ordinalRank(rank, tied);
    const titleColor = rank === 1 ? "text-vert dark:text-vert-vif" : "text-ink dark:text-white";
    const borderStyle = rank === 1
        ? "neatline [--nl:var(--color-vert)] bg-white dark:bg-night-2 hover:shadow-md"
        : "border border-line dark:border-night-line bg-white dark:bg-night-2 hover:border-ink dark:hover:border-snow-3";
    const lastDate = entry.dates.length > 0 ? formatFrenchDate(entry.dates[entry.dates.length - 1], selectedYear) : "Aucune";

    const fidelity = totalPossibleRides > 0
        ? Math.round((entry.rides / totalPossibleRides) * 100)
        : 0;

    return (
        <div
            tabIndex={0}
            role="button"
            aria-label={`Voir les présences de ${entry.name}, ${rankLabel}`}
            onClick={() => onSelect(entry.id)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(entry.id);
                }
            }}
            className={`rounded-lg p-6 sm:p-8 ${borderStyle} flex flex-col justify-between transition-[transform,box-shadow] duration-150 cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand active:scale-[0.99] motion-reduce:transition-none motion-reduce:transform-none`}
        >
            <div>
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <PodiumMedalBadge rank={rank} variant="seasonal" />
                        <h3 className={`text-base font-bold leading-6 ${titleColor}`}>
                            {rankLabel}
                        </h3>
                        <RankMovement move={move} since={since} />
                    </div>
                    <GroupBadge group={entry.group} />
                </div>

                <p className="mt-4 text-xl font-bold tracking-tight text-ink dark:text-white truncate">{entry.name}</p>

                <div className="mt-6 flex items-baseline gap-x-2">
                    <span className="font-narrow text-4xl sm:text-5xl font-extrabold text-ink dark:text-white tabular-nums">{entry.rides}</span>
                    <span className="text-sm font-semibold text-ink-3 dark:text-snow-3">sorties</span>
                </div>

                <div className="mt-4">
                    <CarreStrip rides={entry.rides} possible={totalPossibleRides} size="md" />
                </div>

                <ul role="list" className="mt-8 space-y-3 text-sm leading-6 text-ink-2 dark:text-snow-3">
                    <li className="flex gap-x-3 tabular-nums">
                        <span className="font-semibold text-ink dark:text-white">Fidélité :</span> {fidelity}&nbsp;%
                    </li>
                    <li className="flex gap-x-3">
                        <span className="font-semibold text-ink dark:text-white">Dernière :</span> {lastDate}
                    </li>
                </ul>
            </div>
        </div>
    );
};

// Hall of Fame Podium Card Component (Flat-by-default, hairline depth)
export const HofPodiumCard = ({
    member,
    rank,
    onSelect,
    years,
    seasonMax,
}: {
    member: HallOfFameMember;
    rank: number;
    onSelect: (id: string) => void;
    years: number[];
    seasonMax: number;
}): React.ReactElement => {
    const titleColor = rank === 1 ? "text-ambre-ink dark:text-ambre" : "text-ink dark:text-white";
    const borderStyle = rank === 1
        ? "border-2 border-ambre/80 dark:border-ambre/80 bg-white dark:bg-night-2 shadow-2xs hover:shadow-md"
        : "border border-line dark:border-night-line bg-paper/80 dark:bg-night-2 shadow-2xs hover:shadow-xs";

    return (
        <div
            tabIndex={0}
            role="button"
            aria-label={`Voir le palmarès de ${member.name}, ${rank === 1 ? '1re place historique' : rank === 2 ? '2e place historique' : '3e place historique'}`}
            onClick={() => onSelect(member.id)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(member.id);
                }
            }}
            className={`rounded-lg p-6 sm:p-8 ${borderStyle} flex flex-col justify-between transition-[transform,box-shadow] duration-150 cursor-pointer focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand active:scale-[0.99] motion-reduce:transition-none motion-reduce:transform-none`}
        >
            <div>
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <PodiumMedalBadge rank={rank} variant="hof" />
                        <h3 className={`text-base font-bold leading-6 ${titleColor}`}>
                            {rank === 1 ? "Grand pilier" : rank === 2 ? "2e légende" : "3e légende"}
                        </h3>
                    </div>
                    <GroupBadge group={member.group} />
                </div>

                <p className="mt-4 text-xl font-bold tracking-tight text-ink dark:text-white truncate">{member.name}</p>
                <div className="mt-2.5">
                    <FidelityGradeBadge grade={member.fidelityGrade} label={member.fidelityGradeLabel} />
                </div>

                <div className="mt-6 flex items-baseline gap-x-2">
                    <span className="text-4xl sm:text-5xl font-extrabold tracking-tight text-ink dark:text-white tabular-nums">{member.totalCarres}</span>
                    <span className="text-sm font-semibold text-ink-3 dark:text-snow-3">Carrés Verts cumulés</span>
                </div>

                <ul role="list" className="mt-6 space-y-2.5 text-sm leading-6 text-ink-2 dark:text-snow-3">
                    <li className="flex gap-x-2 tabular-nums">
                        <span className="font-semibold text-ink dark:text-white">Saisons actives :</span>
                        <span>{member.activeSeasons.length} ({member.activeSeasons.join(', ') || 'Aucune'})</span>
                    </li>
                    <li className="flex gap-x-2 tabular-nums">
                        <span className="font-semibold text-ink dark:text-white">Sorties physiques :</span>
                        <span>{member.totalPhysicalRides} participations</span>
                    </li>
                    {years.length > 1 && (
                        <li className="flex items-center gap-x-2">
                            <span className="font-semibold text-ink dark:text-white">Par saison :</span>
                            <SeasonSparkline series={seasonSeries(member.seasonBreakdown, years)} max={seasonMax} />
                        </li>
                    )}
                    {member.honors.length > 0 && (
                        <li className="pt-2 flex flex-wrap gap-1.5">
                            {member.honors.map((h) => (
                                <HonorsBadge key={h} text={h} />
                            ))}
                        </li>
                    )}
                </ul>
            </div>
        </div>
    );
};
