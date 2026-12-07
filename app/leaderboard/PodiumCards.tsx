import { HallOfFameMember } from '../lib/carreVert';
import { ordinalRank } from './ranking';
import { SeasonSparkline, seasonSeries } from './SeasonSparkline';
import {
    CarreStrip,
    FidelityGradeBadge,
    formatFrenchDate,
    HonorsBadge,
    GroupBadge,
    RankMovement,
} from './leaderboard-badges';
import type { LeaderboardEntry } from './leaderboard-types';

/**
 * The three podium plates of a season and of the Panthéon. They stand like the steps of a
 * podium: the first plate is the tallest and its base carries the route green, the second
 * the ink, the third the bistre of the relief. Each plate is one button (opens the drawer).
 */
// Podium placement: phones list the plates in rank order; wide screens put the winner in the middle (#305).
export const MOBILE_ORDER = ['order-1', 'order-2', 'order-3'] as const;
export const DESKTOP_ORDER = ['lg:order-1', 'lg:order-2', 'lg:order-3'] as const;

/** Step height and base ink of a plate by rank (shared ranks share the step). */
const STEP: Record<number, { base: string; lift: string }> = {
    1: { base: 'border-b-vert dark:border-b-vert-vif', lift: 'lg:pt-16' },
    2: { base: 'border-b-ink dark:border-b-snow-2', lift: 'lg:pt-8' },
    3: { base: 'border-b-bistre', lift: '' },
};

const plateClass = (rank: number): string =>
    `group relative flex w-full cursor-pointer flex-col items-stretch rounded-sm border border-b-[6px] border-line bg-white p-6 text-left transition-[border-color,background-color] duration-150 ease-plot hover:border-x-ink hover:border-t-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand active:bg-paper-2 sm:p-7 dark:border-night-line dark:bg-night-2 dark:hover:border-x-snow-3 dark:hover:border-t-snow-3 dark:active:bg-night-3 ${
        (STEP[rank] ?? STEP[3]).base
    } ${(STEP[rank] ?? STEP[3]).lift}`;

const Label = ({ children }: { children: React.ReactNode }): React.ReactElement => (
    <span className="block font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
        {children}
    </span>
);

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
    const lastDate = entry.dates.length > 0 ? formatFrenchDate(entry.dates[entry.dates.length - 1], selectedYear) : 'Aucune';
    const fidelity = totalPossibleRides > 0 ? Math.round((entry.rides / totalPossibleRides) * 100) : 0;

    return (
        <button
            type="button"
            aria-label={`Voir les présences de ${entry.name}, ${rankLabel}`}
            onClick={() => onSelect(entry.id)}
            className={plateClass(rank)}
        >
            <span className="flex items-center justify-between gap-3">
                <span className="flex items-baseline gap-2">
                    <span
                        className={`font-narrow text-sm font-extrabold uppercase tracking-[0.08em] ${
                            rank === 1 ? 'text-vert-strong dark:text-vert-vif' : 'text-ink dark:text-snow'
                        }`}
                    >
                        {rankLabel}
                    </span>
                    <RankMovement move={move} since={since} />
                </span>
                <GroupBadge group={entry.group} />
            </span>

            <span className="mt-6 flex items-baseline gap-2">
                <span
                    className={`font-wide text-6xl leading-none font-extrabold tracking-tight tabular-nums sm:text-7xl ${
                        rank === 1 ? 'text-vert dark:text-vert-vif' : 'text-ink dark:text-snow'
                    }`}
                >
                    {entry.rides}
                </span>
                <span className="font-narrow text-sm font-bold text-ink-3 tabular-nums dark:text-snow-3">
                    sorties sur {totalPossibleRides}
                </span>
            </span>

            <span className="mt-3 block truncate font-semiwide text-xl font-extrabold tracking-tight text-ink dark:text-snow">
                {entry.name}
            </span>

            <span className="mt-4 block">
                <CarreStrip rides={entry.rides} possible={totalPossibleRides} size="md" />
            </span>

            <span className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 dark:border-night-line">
                <span>
                    <Label>Fidélité</Label>
                    <span className="mt-0.5 block text-sm font-semibold text-ink tabular-nums dark:text-snow">
                        {fidelity}&nbsp;%
                    </span>
                </span>
                <span>
                    <Label>Dernière sortie</Label>
                    <span className="mt-0.5 block text-sm font-semibold text-ink tabular-nums dark:text-snow">{lastDate}</span>
                </span>
            </span>
        </button>
    );
};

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
    const title = rank === 1 ? 'Grand pilier' : rank === 2 ? '2e légende' : '3e légende';
    const place = rank === 1 ? '1re place historique' : rank === 2 ? '2e place historique' : '3e place historique';

    return (
        <button
            type="button"
            aria-label={`Voir le palmarès de ${member.name}, ${place}`}
            onClick={() => onSelect(member.id)}
            className={`${plateClass(rank)} ${rank === 1 ? 'border-b-ambre! dark:border-b-ambre!' : ''}`}
        >
            <span className="flex items-center justify-between gap-3">
                <span
                    className={`font-narrow text-sm font-extrabold uppercase tracking-[0.08em] ${
                        rank === 1 ? 'text-ambre-ink dark:text-ambre' : 'text-ink dark:text-snow'
                    }`}
                >
                    {title}
                </span>
                <GroupBadge group={member.group} />
            </span>

            <span className="mt-6 flex items-baseline gap-2">
                <span className="font-wide text-6xl leading-none font-extrabold tracking-tight text-ink tabular-nums sm:text-7xl dark:text-snow">
                    {member.totalCarres}
                </span>
                <span className="font-narrow text-sm font-bold text-ink-3 dark:text-snow-3">Carrés Verts cumulés</span>
            </span>

            <span className="mt-3 block truncate font-semiwide text-xl font-extrabold tracking-tight text-ink dark:text-snow">
                {member.name}
            </span>
            <span className="mt-2.5 flex flex-wrap gap-1.5">
                <FidelityGradeBadge grade={member.fidelityGrade} label={member.fidelityGradeLabel} />
                {member.honors.map((h) => (
                    <HonorsBadge key={h} text={h} />
                ))}
            </span>

            <span className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4 dark:border-night-line">
                <span>
                    <Label>Saisons actives</Label>
                    <span className="mt-0.5 block text-sm font-semibold text-ink tabular-nums dark:text-snow">
                        {member.activeSeasons.length} ({member.activeSeasons.join(', ') || 'aucune'})
                    </span>
                </span>
                <span>
                    <Label>Sorties physiques</Label>
                    <span className="mt-0.5 block text-sm font-semibold text-ink tabular-nums dark:text-snow">
                        {member.totalPhysicalRides}
                    </span>
                </span>
                {years.length > 1 && (
                    <span className="col-span-2">
                        <Label>Par saison</Label>
                        <span className="mt-1 block">
                            <SeasonSparkline series={seasonSeries(member.seasonBreakdown, years)} max={seasonMax} />
                        </span>
                    </span>
                )}
            </span>
        </button>
    );
};
