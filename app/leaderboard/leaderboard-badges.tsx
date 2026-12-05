import { TrophyIcon, ShieldCheckIcon, StarIcon, SparklesIcon } from '@heroicons/react/24/outline';
import { BicycleIcon, CrownIcon, PodiumMedalIcon } from '../components/ui/CyclingIcons';
import { parseDateInfo, FidelityGrade } from '../lib/carreVert';
import { RoadSwatch } from '../components/carte/RoadSwatch';
import type { CyclingGroup } from '../constants/cycling';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import { attendedIsoDates } from '../components/carte/AttendanceStrip';

/**
 * Small pieces of the Carré Vert page: date formatting, group, medal, grade and honours
 * badges, the rank movement mark and the season strip. Shared by the page, its podium
 * cards and the member drawer.
 */
// Formats dates consistently in French (e.g., "12 avr. 2026") using UTC to prevent shifts
export function formatFrenchDate(dateStr: string, defaultYear?: number): string {
    const info = parseDateInfo(dateStr, defaultYear);
    if (!info) return dateStr;
    const date = new Date(Date.UTC(info.year, info.month - 1, info.day));
    return date.toLocaleDateString('fr-FR', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    });
}

/** Rides of the season the member attended (the strip's filled ticks). */
export function attendedRideCount(rideDates: string[], dates: string[]): number {
    const attended = attendedIsoDates(dates);
    return rideDates.filter((d) => attended.has(d)).length;
}

// Reusable Group Badge Component
const roadClassOf = (group: string): CyclingGroup | null => {
    const g = group.toUpperCase();
    if (g.startsWith('GRAVEL')) return 'Gravel';
    if (g.startsWith('VTT') || g.startsWith('V')) return 'VTT';
    if (g.startsWith('A')) return 'A';
    if (g.startsWith('B')) return 'B';
    if (g.startsWith('C')) return 'C';
    return null;
};

export const GroupBadge = ({ group }: { group: string }): React.ReactElement => {
    const road = roadClassOf(group);
    const { label } = useGroupLabels();
    return (
        <span className="inline-flex items-center gap-2 font-narrow text-sm font-bold text-ink dark:text-snow">
            {road ? <RoadSwatch group={road} className="w-7" /> : null}
            <span title={label(group) !== group ? `Code ${group}` : undefined}>{label(group)}</span>
        </span>
    );
};

// The Carré Vert itself: one square per eligible ride, filled when attended
export const CarreStrip = ({ rides, possible, size = 'sm' }: { rides: number; possible: number; size?: 'sm' | 'md' }): React.ReactElement => {
    const total = Math.max(possible, rides);
    const dim = size === 'md' ? 'size-[9px]' : 'size-[7px]';
    return (
        <span className="flex flex-wrap gap-[2px]" role="img" aria-label={`${rides} sorties sur ${possible}`}>
            {Array.from({ length: total }, (_, i) => (
                <span
                    key={i}
                    className={`${dim} ${i < rides ? 'bg-vert dark:bg-vert-vif' : 'border border-line-strong dark:border-night-line-strong'}`}
                />
            ))}
        </span>
    );
};

// Places gained or lost at the season's latest ride: ▲2, ▼1, "nouveau"; nothing when unchanged.
export function rankMovementLabel(move: number | null | undefined, since: string): string | null {
    if (move === undefined || move === 0) return null;
    if (move === null) return `Entre au classement${since}`;
    const n = Math.abs(move);
    return `${move > 0 ? 'Gagne' : 'Perd'} ${n} place${n > 1 ? 's' : ''}${since}`;
}

export const RankMovement = ({
    move,
    since,
    onDark = false,
}: {
    move: number | null | undefined;
    /** " à la sortie du 29 nov. 2026", appended to the spoken label. */
    since: string;
    /** On the night header of the drawer. */
    onDark?: boolean;
}): React.ReactElement | null => {
    const label = rankMovementLabel(move, since);
    if (!label) return null;
    const up = move === null || (move ?? 0) > 0;
    const ink = up
        ? onDark ? 'text-vert-vif' : 'text-vert dark:text-vert-vif'
        : onDark ? 'text-brand-vif' : 'text-brand dark:text-brand-vif';
    return (
        <span title={label} className={`inline-flex items-center font-narrow text-xs font-bold tabular-nums ${ink}`}>
            <span aria-hidden="true">{move === null ? 'nouveau' : `${up ? '▲' : '▼'}${Math.abs(move ?? 0)}`}</span>
            <span className="sr-only">{label}</span>
        </span>
    );
};

// Vector Medal Badge Component for Podiums
export const PodiumMedalBadge = ({
    rank,
    variant = 'seasonal',
}: {
    rank: number;
    variant?: 'seasonal' | 'hof';
}): React.ReactElement => {
    if (rank === 1) {
        return (
            <div className={`flex h-7 w-7 items-center justify-center rounded-md shrink-0 ${
                variant === 'hof'
                    ? 'bg-ambre/15 text-ambre-ink dark:text-ambre ring-1 ring-ambre/40'
                    : 'bg-vert text-white ring-1 ring-vert'
            }`}>
                <CrownIcon className="h-4 w-4" aria-hidden="true" />
            </div>
        );
    }
    if (rank === 2) {
        return (
            <div className="flex h-7 w-7 items-center justify-center rounded-md shrink-0 bg-paper-2 text-ink dark:bg-night-3 dark:text-snow ring-1 ring-line-strong dark:ring-night-line-strong">
                <PodiumMedalIcon className="h-4 w-4" aria-hidden="true" />
            </div>
        );
    }
    return (
        <div className="flex h-7 w-7 items-center justify-center rounded-md shrink-0 bg-bistre-soft/25 text-bistre-ink dark:text-bistre-soft ring-1 ring-bistre/40">
            <PodiumMedalIcon className="h-4 w-4" aria-hidden="true" />
        </div>
    );
};

// Fidelity Grade Badge Component for Hall of Fame (strictly vector SVG)
export const FidelityGradeBadge = ({
    grade,
    label,
}: {
    grade: FidelityGrade;
    label: string;
}): React.ReactElement => {
    const styles = {
        legend: 'bg-ambre/15 text-ambre-ink ring-ambre/30 dark:text-ambre',
        pillar: 'bg-vert-tint text-vert-strong ring-vert/25 dark:bg-vert/15 dark:text-vert-vif',
        veteran: 'bg-hydro-tint text-hydro ring-hydro/25 dark:bg-hydro/15 dark:text-hydro-soft',
        faithful: 'bg-bistre-soft/25 text-bistre-ink ring-bistre/30 dark:text-bistre-soft',
        newcomer: 'bg-paper-2 text-ink-3 ring-line-strong/10 dark:bg-night-3 dark:text-snow-3 dark:ring-white/10',
    }[grade];

    const renderIcon = () => {
        switch (grade) {
            case 'legend':
                return <CrownIcon className="h-3.5 w-3.5 shrink-0 text-ambre-ink dark:text-ambre" aria-hidden="true" />;
            case 'pillar':
                return <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-vert dark:text-vert-vif" aria-hidden="true" />;
            case 'veteran':
                return <BicycleIcon className="h-3.5 w-3.5 shrink-0 text-hydro dark:text-hydro-soft" aria-hidden="true" />;
            case 'faithful':
                return <StarIcon className="h-3.5 w-3.5 shrink-0 text-bistre-ink dark:text-bistre-soft" aria-hidden="true" />;
            case 'newcomer':
            default:
                return <SparklesIcon className="h-3.5 w-3.5 shrink-0 text-ink-3 dark:text-snow-3" aria-hidden="true" />;
        }
    };

    return (
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${styles}`}>
            {renderIcon()}
            <span>{label}</span>
        </span>
    );
};

// Honors Badge Component (strictly vector SVG)
export const HonorsBadge = ({ text }: { text: string }): React.ReactElement => (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-ambre/15 px-2.5 py-0.5 text-legend font-bold text-ambre-ink dark:text-ambre ring-1 ring-inset ring-ambre/30">
        <TrophyIcon className="h-3 w-3 shrink-0 text-ambre-ink dark:text-ambre" aria-hidden="true" />
        <span className="tabular-nums">{text}</span>
    </span>
);
