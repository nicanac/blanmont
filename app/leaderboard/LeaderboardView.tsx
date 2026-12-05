'use client';

import { useGroupLabels } from '@/app/context/GroupLabelsContext';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import {
    XMarkIcon,
    ArrowTopRightOnSquareIcon,
    TrophyIcon,
    ShieldCheckIcon,
    StarIcon,
    SparklesIcon,
    LockClosedIcon,
} from '@heroicons/react/24/outline';
import {
    TrophySquareIcon,
    BicycleIcon,
    CrownIcon,
    PodiumMedalIcon,
} from '../components/ui/CyclingIcons';
import { CalendarEvent } from '../types';
import { parseDateInfo, HallOfFameMember, FidelityGrade } from '../lib/carreVert';
import { SheetHeader } from '../components/carte/SheetHeader';
import { RoadSwatch } from '../components/carte/RoadSwatch';
import type { CyclingGroup } from '../constants/cycling';
import { useAuthOptional } from '../context/AuthContext';
import { competitionRanks, ordinalRank, podiumColumns, rankMovements, tiedRankSet } from './ranking';
import { AttendanceStrip, attendedIsoDates, seasonRideDates } from '../components/carte/AttendanceStrip';
import { SeasonSparkline, seasonSeries } from './SeasonSparkline';

type LeaderboardEntry = {
    id: string;
    name: string;
    rides: number;
    group: string;
    dates: string[];
};

type Props = {
    entries: LeaderboardEntry[];
    events?: CalendarEvent[];
    totalPossibleRides: number;
    selectedYear: number;
    availableYears: number[];
    initialMemberId?: string;
    isHallOfFame?: boolean;
    hallOfFame?: HallOfFameMember[];
    isAuthenticated?: boolean;
};

// Formats dates consistently in French (e.g., "12 avr. 2026") using UTC to prevent shifts
function formatFrenchDate(dateStr: string, defaultYear?: number): string {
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
function attendedRideCount(rideDates: string[], dates: string[]): number {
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

const GroupBadge = ({ group }: { group: string }): React.ReactElement => {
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
const CarreStrip = ({ rides, possible, size = 'sm' }: { rides: number; possible: number; size?: 'sm' | 'md' }): React.ReactElement => {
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
function rankMovementLabel(move: number | null | undefined, since: string): string | null {
    if (move === undefined || move === 0) return null;
    if (move === null) return `Entre au classement${since}`;
    const n = Math.abs(move);
    return `${move > 0 ? 'Gagne' : 'Perd'} ${n} place${n > 1 ? 's' : ''}${since}`;
}

const RankMovement = ({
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
const PodiumMedalBadge = ({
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
const FidelityGradeBadge = ({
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
const HonorsBadge = ({ text }: { text: string }): React.ReactElement => (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-ambre/15 px-2.5 py-0.5 text-legend font-bold text-ambre-ink dark:text-ambre ring-1 ring-inset ring-ambre/30">
        <TrophyIcon className="h-3 w-3 shrink-0 text-ambre-ink dark:text-ambre" aria-hidden="true" />
        <span className="tabular-nums">{text}</span>
    </span>
);

// Podium placement: phones list the cards in rank order; wide screens put the winner in the middle (#305).
const MOBILE_ORDER = ['order-1', 'order-2', 'order-3'] as const;
const DESKTOP_ORDER = ['lg:order-1', 'lg:order-2', 'lg:order-3'] as const;

// Seasonal Podium Card Component (Flat-by-default, hairline depth)
const SeasonalPodiumCard = ({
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
const HofPodiumCard = ({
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


export default function LeaderboardView({
    entries,
    events = [],
    totalPossibleRides,
    selectedYear,
    availableYears,
    initialMemberId,
    isHallOfFame = false,
    hallOfFame = [],
    isAuthenticated: isAuthenticatedProp,
}: Props): React.ReactElement {
    const auth = useAuthOptional();
    const isAuthed = isAuthenticatedProp !== undefined ? isAuthenticatedProp : Boolean(auth?.isAuthenticated);

    const [selectedMemberId, setSelectedMemberId] = useState<string | null>(() => initialMemberId || null);
    const [open, setOpen] = useState(() => Boolean(initialMemberId));
    const drawerRef = useRef<HTMLDivElement>(null);
    const closeButtonRef = useRef<HTMLButtonElement>(null);
    const previouslyFocusedElementRef = useRef<HTMLElement | null>(null);

    // Build lookup map for events by isoDate
    const eventsByIsoDate = useMemo(() => {
        const map = new Map<string, CalendarEvent>();
        events.forEach((evt) => {
            if (evt.isoDate) {
                map.set(evt.isoDate, evt);
            }
        });
        return map;
    }, [events]);

    // Derive selected member data for Seasonal and Hall of Fame modes
    const selectedSeasonalEntry = useMemo(() => {
        if (!selectedMemberId) return null;
        return entries.find((e) => e.id === selectedMemberId) || null;
    }, [entries, selectedMemberId]);

    const selectedHofMember = useMemo(() => {
        if (!selectedMemberId) return null;
        return hallOfFame.find((m) => m.id === selectedMemberId) || null;
    }, [hallOfFame, selectedMemberId]);

    const handleSelectMember = useCallback((id: string) => {
        if (typeof document !== 'undefined') {
            previouslyFocusedElementRef.current = document.activeElement as HTMLElement;
        }
        setSelectedMemberId(id);
        setOpen(true);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('member', id);
            window.history.replaceState({}, '', url.toString());
        }
    }, []);

    const handleClose = useCallback(() => {
        setOpen(false);
        setSelectedMemberId(null);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.delete('member');
            window.history.replaceState({}, '', url.toString());
        }
        requestAnimationFrame(() => {
            previouslyFocusedElementRef.current?.focus();
        });
    }, []);

    // Focus trap, Escape key handling, and background scroll locking for drawer
    useEffect(() => {
        if (!open) return;

        const timer = setTimeout(() => {
            closeButtonRef.current?.focus();
        }, 50);

        const handleKeyDown = (e: KeyboardEvent): void => {
            if (e.key === 'Escape') {
                e.preventDefault();
                handleClose();
                return;
            }

            if (e.key === 'Tab' && drawerRef.current) {
                const focusableElements = drawerRef.current.querySelectorAll<HTMLElement>(
                    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
                );
                if (focusableElements.length === 0) return;

                const firstElement = focusableElements[0];
                const lastElement = focusableElements[focusableElements.length - 1];

                if (e.shiftKey) {
                    if (document.activeElement === firstElement) {
                        e.preventDefault();
                        lastElement.focus();
                    }
                } else {
                    if (document.activeElement === lastElement) {
                        e.preventDefault();
                        firstElement.focus();
                    }
                }
            }
        };

        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            clearTimeout(timer);
            document.body.style.overflow = originalOverflow;
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [open, handleClose]);

    // Seasonal computations (only members with rides > 0)
    const sortedSeasonalEntries = useMemo(() => {
        return [...entries].sort((a, b) => b.rides - a.rides);
    }, [entries]);

    const activeSeasonalEntries = useMemo(() => {
        return sortedSeasonalEntries.filter((e) => e.rides > 0);
    }, [sortedSeasonalEntries]);

    // Competition ranking (1, 1, 3, 4...) for active seasonal members
    const seasonalGlobalRanks = useMemo(
        () => competitionRanks(activeSeasonalEntries.map((e) => ({ id: e.id, score: e.rides }))),
        [activeSeasonalEntries]
    );
    const seasonalTiedRanks = useMemo(() => tiedRankSet(seasonalGlobalRanks), [seasonalGlobalRanks]);

    // Every club ride of the season (one tick each in the drawer strip) and the rank movement at the latest one.
    const seasonRides = useMemo(() => seasonRideDates(entries.map((e) => e.dates), selectedYear), [entries, selectedYear]);
    const movement = useMemo(() => rankMovements(entries, selectedYear), [entries, selectedYear]);
    const movementSince = movement.lastRide ? ` à la sortie du ${formatFrenchDate(movement.lastRide, selectedYear)}` : '';

    // The member's latest ride, opening that ride in the calendar (the drawer no longer lists every date).
    const lastRideLink = (dates: string[]): React.ReactNode => {
        if (dates.length === 0) return 'Aucune';
        const last = dates[dates.length - 1];
        const isoDate = parseDateInfo(last, selectedYear)?.isoDate ?? last;
        const event = eventsByIsoDate.get(isoDate);
        return (
            <Link
                href={`/calendrier?date=${isoDate}${event ? `&event=${event.id}` : ''}`}
                className="inline-flex items-center gap-1 text-vert-strong dark:text-vert-vif underline-offset-2 hover:underline"
            >
                <span className="tabular-nums">{formatFrenchDate(last, selectedYear)}</span>
                <ArrowTopRightOnSquareIcon className="h-3 w-3 shrink-0 opacity-70" aria-hidden="true" />
            </Link>
        );
    };

    const seasonalTop3 = activeSeasonalEntries.slice(0, 3);
    const seasonalColumns = podiumColumns(seasonalTop3.map((e) => seasonalGlobalRanks[e.id]));
    // Everyone sharing first place: the legend names them all.
    const seasonalLeaders = activeSeasonalEntries.filter((e) => seasonalGlobalRanks[e.id] === 1);
    const seasonalOthers = activeSeasonalEntries.slice(3);

    // Hall of Fame computations (only members with totalCarres > 0)
    const activeHofMembers = useMemo(() => {
        return hallOfFame.filter((m) => m.totalCarres > 0);
    }, [hallOfFame]);

    const hofGlobalRanks = useMemo(
        () => competitionRanks(activeHofMembers.map((m) => ({ id: m.id, score: m.totalCarres }))),
        [activeHofMembers]
    );
    const hofTiedRanks = useMemo(() => tiedRankSet(hofGlobalRanks), [hofGlobalRanks]);

    const hofTop3 = activeHofMembers.slice(0, 3);
    const hofColumns = podiumColumns(hofTop3.map((m) => hofGlobalRanks[m.id]));
    const hofLeaders = activeHofMembers.filter((m) => hofGlobalRanks[m.id] === 1);
    const hofOthers = activeHofMembers.slice(3);
    // One scale for every Panthéon sparkline, so a tall line means many Carrés Verts in any row.
    const hofSeasonMax = useMemo(
        () =>
            Math.max(
                1,
                ...activeHofMembers.flatMap((m) => Object.values(m.seasonBreakdown).map((s) => s.carres))
            ),
        [activeHofMembers]
    );

    return (
        <>
            <main className="min-h-screen bg-paper dark:bg-night transition-colors duration-200">
                <SheetHeader
                    sheet={isHallOfFame ? 'Panthéon' : `Carré Vert ${selectedYear}`}
                    focus={{ x: 62, y: 52 }}
                    tone={isHallOfFame ? 'nuit' : 'vert'}
                    title={isHallOfFame ? 'Panthéon' : `Le Carré Vert ${selectedYear}`}
                    description={
                        isHallOfFame
                            ? "Le panthéon et classement historique cumulé récompensant la fidélité, l'engagement et l'assiduité des cyclistes de Blanmont au fil des saisons."
                            : `Le classement officiel d'assiduité récompensant la régularité et l'engagement des cyclistes de Blanmont tout au long de la saison ${selectedYear}.`
                    }
                    legend={
                        !isAuthed
                            ? [
                                  {
                                      term: 'Accès au classement',
                                      value: 'Membres',
                                      hint: 'Connexion requise',
                                  },
                                  { term: 'Sorties éligibles', value: String(totalPossibleRides) },
                                  { term: 'Saison active', value: String(selectedYear) },
                              ]
                            : isHallOfFame
                            ? [
                                  {
                                      term: 'En tête du palmarès',
                                      value: hofLeaders.map((m) => m.name).join(', ') || 'En cours',
                                      hint: `${hofLeaders.length > 1 ? 'Ex æquo' : 'Grand pilier'} (${hofLeaders[0] ? `${hofLeaders[0].totalCarres} carrés` : '0 carré'})`,
                                  },
                                  { term: 'Membres au palmarès', value: String(activeHofMembers.length) },
                                  {
                                      term: 'Saisons archivées',
                                      value: String(availableYears.length),
                                      hint: `Saisons (${availableYears[0]} – ${availableYears[availableYears.length - 1]})`,
                                  },
                              ]
                            : [
                                  {
                                      term: 'En tête de la saison',
                                      value: seasonalLeaders.map((e) => e.name).join(', ') || 'En cours',
                                      hint: `${seasonalLeaders.length > 1 ? 'Ex æquo' : 'Leader'} (${seasonalLeaders[0] ? `${seasonalLeaders[0].rides} ${seasonalLeaders[0].rides > 1 ? 'sorties' : 'sortie'}` : '0 sortie'})`,
                                  },
                                  { term: 'Membres classés', value: String(activeSeasonalEntries.length) },
                                  { term: 'Sorties éligibles', value: String(totalPossibleRides) },
                              ]
                    }
                >
                    <nav
                        aria-label="Sélection de la saison ou du Panthéon"
                        className="no-scrollbar inline-flex max-w-full items-center gap-1 overflow-x-auto whitespace-nowrap border border-white/40 p-1"
                    >
                        {availableYears.map((year) => {
                            const isSelected = !isHallOfFame && year === selectedYear;
                            return (
                                <Link
                                    key={year}
                                    href={`/leaderboard?year=${year}`}
                                    prefetch={true}
                                    aria-current={isSelected ? 'page' : undefined}
                                    className={`inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-sm px-3.5 font-narrow text-sm font-bold tabular-nums transition-colors duration-150 ${
                                        isSelected ? 'bg-white text-vert-strong' : 'text-white hover:bg-white/15'
                                    }`}
                                >
                                    {year}
                                </Link>
                            );
                        })}
                
                        <span className="mx-0.5 h-6 w-px bg-white/35" aria-hidden="true" />
                
                        <Link
                            href="/leaderboard?year=all"
                            prefetch={true}
                            aria-current={isHallOfFame ? 'page' : undefined}
                            className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-sm px-3.5 font-narrow text-sm font-bold uppercase tracking-[0.06em] transition-colors duration-150 ${
                                isHallOfFame ? 'bg-white text-ink' : 'text-white hover:bg-white/15'
                            }`}
                        >
                            <TrophySquareIcon className="size-4" aria-hidden="true" />
                            <span>Panthéon</span>
                        </Link>
                    </nav>
                </SheetHeader>

                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
                    {!isAuthed ? (
                        <div className="mx-auto max-w-2xl relative corner-ticks rounded-sm border border-line bg-white dark:border-night-line dark:bg-night-2 p-8 sm:p-12 text-center space-y-6 shadow-2xs dark:[--tick:var(--color-snow-3)]">
                            <div className="mx-auto flex size-14 items-center justify-center rounded-sm border border-ink text-ink dark:border-snow-3 dark:text-snow">
                                <LockClosedIcon className="size-7 text-brand-vif" aria-hidden="true" />
                            </div>
                            <div className="space-y-2">
                                <h3 className="font-semiwide text-xl font-extrabold uppercase text-ink dark:text-snow tracking-tight">
                                    Espace membres — données d&apos;assiduité réservées
                                </h3>
                                <p className="text-sm text-ink-2 dark:text-snow-2 leading-relaxed max-w-lg mx-auto">
                                    Pour préserver la vie privée et les données personnelles des cyclistes du club, le classement nominatif du Carré Vert, le détail des participations et l&apos;historique des sorties sont réservés aux membres connectés.
                                </p>
                            </div>
                            <div className="rounded-sm border border-line dark:border-night-line bg-paper-2/60 dark:bg-night-3/60 p-4 text-xs font-narrow uppercase tracking-wider text-ink-3 dark:text-snow-3 space-y-1">
                                <p className="font-bold text-ink dark:text-snow">
                                    {isHallOfFame ? 'Palmarès et Panthéon' : `Saison ${selectedYear} · ${totalPossibleRides} sorties éligibles`}
                                </p>
                                <p>
                                    {isHallOfFame ? `${hallOfFame.length} cyclistes classés dans l'histoire du club` : `${entries.length} membres inscrits au challenge cette saison`}
                                </p>
                            </div>
                            <div className="pt-2">
                                <Link
                                    href={`/login?redirect=/leaderboard${isHallOfFame ? '?year=hall-of-fame' : `?year=${selectedYear}`}`}
                                    className="inline-flex min-h-[48px] items-center gap-2 rounded-sm bg-brand hover:bg-brand-strong px-6 py-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white shadow-2xs transition-colors"
                                >
                                    <LockClosedIcon className="size-4" aria-hidden="true" />
                                    <span>Se connecter avec mon compte membre</span>
                                </Link>
                            </div>
                        </div>
                    ) : isHallOfFame ? (
                        <>
                            {activeHofMembers.length === 0 ? (
                                <div className="mx-auto mt-12 max-w-2xl rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-2 p-8 sm:p-12 text-center shadow-2xs">
                                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg bg-paper dark:bg-night-2 border border-line dark:border-night-line text-ambre-ink dark:text-ambre mb-5">
                                        <TrophySquareIcon className="h-7 w-7" aria-hidden="true" />
                                    </div>
                                    <h3 className="text-lg sm:text-xl font-bold uppercase tracking-tight text-ink dark:text-white">
                                        Aucun historique de présence répertorié
                                    </h3>
                                    <p className="mt-2 text-sm text-ink-3 dark:text-snow-3 max-w-md mx-auto leading-relaxed">
                                        Le Panthéon agrège les participations enregistrées sur toutes les saisons officielles.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    {/* Hall of Fame Podium */}
                                    {hofTop3.length > 0 && (
                                        <div className="mx-auto mt-6 sm:mt-8 grid max-w-2xl grid-cols-1 items-end gap-8 lg:mx-0 lg:max-w-none lg:grid-cols-3">
                                            {hofTop3.map((member, i) => (
                                                <div key={member.id} className={`${MOBILE_ORDER[i]} ${DESKTOP_ORDER[hofColumns[i]]}`}>
                                                    <HofPodiumCard
                                                        member={member}
                                                        rank={hofGlobalRanks[member.id]}
                                                        onSelect={handleSelectMember}
                                                        years={availableYears}
                                                        seasonMax={hofSeasonMax}
                                                    />
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Hall of Fame Table (from #4 onwards) */}
                                    {hofOthers.length > 0 && (
                                        <div className="mt-16 overflow-hidden border-t-2 border-ink bg-white transition-colors sm:mt-20 dark:border-snow-2 dark:bg-night-2">
                                            <div className="overflow-x-auto table-stack">
                                                <table className="min-w-full divide-y divide-line dark:divide-night-line">
                                                    <thead className="bg-paper-2 dark:bg-night-2">
                                                        <tr>
                                                            <th scope="col" className="py-3.5 pl-4 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3 sm:pl-6">
                                                                Rang
                                                            </th>
                                                            <th scope="col" className="py-3.5 pl-4 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                                Cycliste et titre
                                                            </th>
                                                            <th scope="col" className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                                Groupe
                                                            </th>
                                                            <th scope="col" className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                                Saisons
                                                            </th>
                                                            <th scope="col" className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                                Par saison
                                                            </th>
                                                            <th scope="col" className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                                Carrés Verts
                                                            </th>
                                                            <th scope="col" className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                                Sorties
                                                            </th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-line dark:divide-night-line bg-white dark:bg-night-2">
                                                        {hofOthers.map((member) => {
                                                            const rank = hofGlobalRanks[member.id];
                                                            return (
                                                                <tr
                                                                    key={member.id}
                                                                    tabIndex={0}
                                                                    role="button"
                                                                    aria-label={`Voir le palmarès de ${member.name}, rang ${rank}`}
                                                                    onClick={() => handleSelectMember(member.id)}
                                                                    onKeyDown={(e) => {
                                                                        if (e.key === 'Enter' || e.key === ' ') {
                                                                            e.preventDefault();
                                                                            handleSelectMember(member.id);
                                                                        }
                                                                    }}
                                                                    className="hover:bg-paper-2 dark:hover:bg-night-2 focus:outline-hidden focus-visible:bg-paper-2 dark:focus-visible:bg-night-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand transition-colors cursor-pointer"
                                                                >
                                                                    <td data-label="Rang" className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-bold text-ink dark:text-white tabular-nums sm:pl-6">
                                                                        #{rank}
                                                                    </td>
                                                                    <td data-label="Cycliste et titre" className="whitespace-nowrap py-4 pl-4 pr-3 text-sm">
                                                                        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                                                                            <span className="font-bold text-ink dark:text-white">
                                                                                {member.name}
                                                                            </span>
                                                                            <div className="flex items-center gap-1">
                                                                                <FidelityGradeBadge grade={member.fidelityGrade} label={member.fidelityGradeLabel} />
                                                                                {member.honors.map((h) => (
                                                                                    <HonorsBadge key={h} text={h} />
                                                                                ))}
                                                                            </div>
                                                                        </div>
                                                                    </td>
                                                                    <td data-label="Groupe" className="whitespace-nowrap px-3 py-4 text-sm">
                                                                        <GroupBadge group={member.group} />
                                                                    </td>
                                                                    <td data-label="Saisons" className="whitespace-nowrap px-3 py-4 text-sm">
                                                                        <div className="flex items-center gap-1 flex-wrap">
                                                                            {member.activeSeasons.map((y) => (
                                                                                <span
                                                                                    key={y}
                                                                                    className="inline-flex items-center rounded-sm bg-paper-2 dark:bg-night-3 px-1.5 py-0.5 text-legend font-semibold text-ink-2 dark:text-snow-3 tabular-nums"
                                                                                >
                                                                                    {y}
                                                                                </span>
                                                                            ))}
                                                                        </div>
                                                                    </td>
                                                                    <td data-label="Par saison" className="whitespace-nowrap px-3 py-4 text-sm">
                                                                        <SeasonSparkline
                                                                            series={seasonSeries(member.seasonBreakdown, availableYears)}
                                                                            max={hofSeasonMax}
                                                                        />
                                                                    </td>
                                                                    <td data-label="Carrés Verts" className="whitespace-nowrap px-3 py-4 text-sm font-extrabold text-vert-strong dark:text-vert-vif tabular-nums">
                                                                        {member.totalCarres}
                                                                    </td>
                                                                    <td data-label="Sorties" className="whitespace-nowrap px-3 py-4 text-sm font-medium text-ink-3 dark:text-snow-3 tabular-nums">
                                                                        {member.totalPhysicalRides}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}
                                </>
                            )}
                        </>
                    ) : (
                        /* ──── SEASONAL VIEW ──── */
                        <>
                            {/* Empty State when season has no recorded rides */}
                            {activeSeasonalEntries.length === 0 && (
                                <div className="mx-auto mt-12 max-w-2xl rounded-xl border border-line dark:border-night-line bg-white dark:bg-night-2 p-8 sm:p-12 text-center shadow-2xs">
                                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-lg bg-paper dark:bg-night-2 border border-line dark:border-night-line text-vert dark:text-vert-vif mb-5">
                                        <TrophySquareIcon className="h-7 w-7" aria-hidden="true" />
                                    </div>
                                    <h3 className="text-lg sm:text-xl font-bold uppercase tracking-tight text-ink dark:text-white">
                                        Aucun classement pour la saison {selectedYear}
                                    </h3>
                                    <p className="mt-2 text-sm text-ink-3 dark:text-snow-3 max-w-md mx-auto leading-relaxed">
                                        Les points du Carré Vert sont enregistrés à l&apos;issue de chaque sortie officielle du peloton. Consultez les saisons précédentes ou explorez le calendrier.
                                    </p>
                                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                                        <Link
                                            href="/calendrier"
                                            className="min-h-[44px] inline-flex items-center justify-center rounded-md bg-brand hover:bg-brand-strong px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-xs transition-[background-color,transform] duration-150 active:scale-95 motion-reduce:transition-none"
                                        >
                                            Voir le calendrier
                                        </Link>
                                        <Link
                                            href="/leaderboard?year=all"
                                            className="min-h-[44px] inline-flex items-center justify-center rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 hover:bg-paper-2 dark:hover:bg-night-3 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-ink dark:text-white shadow-2xs transition-[background-color,transform] duration-150 active:scale-95 motion-reduce:transition-none"
                                        >
                                            Consulter le Panthéon
                                        </Link>
                                        {availableYears.filter((y) => y !== selectedYear).slice(0, 1).map((fallbackYear) => (
                                            <Link
                                                key={fallbackYear}
                                                href={`/leaderboard?year=${fallbackYear}`}
                                                className="min-h-[44px] inline-flex items-center justify-center rounded-md border border-line dark:border-night-line bg-paper dark:bg-night-2 hover:bg-paper-2 dark:hover:bg-night-3 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-ink dark:text-white shadow-2xs transition-[background-color,transform] duration-150 active:scale-95 motion-reduce:transition-none"
                                            >
                                                Saison {fallbackYear}
                                            </Link>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Seasonal Podium Section */}
                            {seasonalTop3.length > 0 && (
                                <div className="mx-auto mt-6 sm:mt-8 grid max-w-2xl grid-cols-1 items-end gap-8 lg:mx-0 lg:max-w-none lg:grid-cols-3">
                                    {seasonalTop3.map((entry, i) => (
                                        <div key={entry.id} className={`${MOBILE_ORDER[i]} ${DESKTOP_ORDER[seasonalColumns[i]]}`}>
                                            <SeasonalPodiumCard
                                                entry={entry}
                                                rank={seasonalGlobalRanks[entry.id]}
                                                tied={seasonalTiedRanks.has(seasonalGlobalRanks[entry.id])}
                                                onSelect={handleSelectMember}
                                                totalPossibleRides={totalPossibleRides}
                                                selectedYear={selectedYear}
                                                move={movement.moves[entry.id]}
                                                since={movementSince}
                                            />
                                        </div>
                                    ))}
                                </div>
                            )}

                            {/* Seasonal Table (from #4 onwards) */}
                            {seasonalOthers.length > 0 && (
                                <div className="mt-16 sm:mt-20 overflow-hidden shadow-2xs ring-1 ring-line dark:ring-night-line sm:rounded-lg bg-white dark:bg-night-2 transition-colors">
                                    {/* Below 40rem of table width a row becomes two lines (rank, name, group / strip, count), without repeated labels (#306). */}
                                    <div className="@container overflow-x-auto">
                                        <table className="min-w-full divide-y divide-line @max-[40rem]:block @max-[40rem]:min-w-0 dark:divide-night-line">
                                            <thead className="bg-paper-2 @max-[40rem]:hidden dark:bg-night-2">
                                                <tr>
                                                    <th scope="col" className="py-3.5 pl-4 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3 sm:pl-6">
                                                        Rang
                                                    </th>
                                                    <th scope="col" className="py-3.5 pl-4 pr-3 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                        Nom
                                                    </th>
                                                    <th scope="col" className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                        Groupe
                                                    </th>
                                                    <th scope="col" className="px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 dark:text-snow-3">
                                                        Sorties
                                                    </th>
                                                    <th scope="col" className="hidden px-3 py-3.5 text-left text-xs font-semibold uppercase tracking-wider text-ink-3 md:table-cell dark:text-snow-3">
                                                        Carrés verts
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-line bg-white @max-[40rem]:block dark:divide-night-line dark:bg-night-2">
                                                {seasonalOthers.map((person) => {
                                                    const globalRank = seasonalGlobalRanks[person.id];
                                                    const moveLabel = rankMovementLabel(movement.moves[person.id], movementSince);

                                                    return (
                                                        <tr
                                                            key={person.id}
                                                            tabIndex={0}
                                                            role="button"
                                                            aria-label={`Voir les présences de ${person.name}, rang ${globalRank}${moveLabel ? `, ${moveLabel.charAt(0).toLowerCase()}${moveLabel.slice(1)}` : ''}`}
                                                            onClick={() => handleSelectMember(person.id)}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter' || e.key === ' ') {
                                                                    e.preventDefault();
                                                                    handleSelectMember(person.id);
                                                                }
                                                            }}
                                                            className="@max-[40rem]:grid @max-[40rem]:grid-cols-[2.75rem_minmax(0,1fr)_auto] @max-[40rem]:items-center @max-[40rem]:gap-x-3 @max-[40rem]:gap-y-1.5 @max-[40rem]:px-4 @max-[40rem]:py-3 hover:bg-paper-2 dark:hover:bg-night-2 focus:outline-hidden focus-visible:bg-paper-2 dark:focus-visible:bg-night-2 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand transition-colors cursor-pointer"
                                                        >
                                                            <td data-label="Rang" className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-bold text-ink dark:text-white tabular-nums sm:pl-6 @max-[40rem]:col-start-1 @max-[40rem]:row-start-1 @max-[40rem]:p-0">
                                                                <span className="inline-flex items-baseline gap-1.5">
                                                                    #{globalRank}
                                                                    <RankMovement move={movement.moves[person.id]} since={movementSince} />
                                                                </span>
                                                            </td>
                                                            <td data-label="Nom" className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-medium text-ink dark:text-white @max-[40rem]:col-start-2 @max-[40rem]:row-start-1 @max-[40rem]:truncate @max-[40rem]:p-0">
                                                                {person.name}
                                                            </td>
                                                            <td data-label="Groupe" className="whitespace-nowrap px-3 py-4 text-sm @max-[40rem]:col-start-3 @max-[40rem]:row-start-1 @max-[40rem]:p-0">
                                                                <GroupBadge group={person.group} />
                                                            </td>
                                                            <td data-label="Sorties" className="whitespace-nowrap px-3 py-4 text-sm @max-[40rem]:col-start-3 @max-[40rem]:row-start-2 @max-[40rem]:p-0 @max-[40rem]:text-right">
                                                                <div className="font-bold tabular-nums text-ink dark:text-white">
                                                                    {person.rides}
                                                                    <span className="ml-1 hidden text-xs font-semibold text-ink-3 @max-[40rem]:inline dark:text-snow-3">
                                                                        {person.rides > 1 ? 'sorties' : 'sortie'}
                                                                    </span>
                                                                </div>
                                                            </td>
                                                            <td data-label="Carrés verts" className="hidden px-3 py-4 md:table-cell @max-[40rem]:col-start-2 @max-[40rem]:row-start-2 @max-[40rem]:block @max-[40rem]:p-0">
                                                                <CarreStrip rides={person.rides} possible={totalPossibleRides} />
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>
            </main>

            {/* ──── Slide-over Drawer for Member Details ──── */}
            {isAuthed && open && (selectedSeasonalEntry || selectedHofMember) && (
                <div
                    className="fixed inset-0 z-50 overflow-hidden"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="drawer-title"
                >
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-black/70 transition-opacity animate-in fade-in duration-200 motion-reduce:transition-none motion-reduce:animate-none"
                        onClick={handleClose}
                        aria-hidden="true"
                    />

                    {/* Wrapper = 40px backdrop strip (pl-10) + panel (max 448px). Never wider than the viewport. */}
                    <div className="fixed inset-y-0 right-0 flex w-full max-w-[30.5rem] pl-10">
                        <div
                            ref={drawerRef}
                            className="w-full min-w-0 max-w-md bg-white dark:bg-night-2 border-l border-line dark:border-night-line shadow-2xl flex flex-col animate-in slide-in-from-right duration-300 motion-reduce:animate-none transition-colors"
                        >
                            {/* Header: Editorial Dark Panel */}
                            <div className="bg-night-2 border-b border-night-line text-white p-6">
                                <div className="flex items-center justify-between mb-4">
                                    <span className="text-xs font-semibold uppercase tracking-wider text-snow-3">
                                        {isHallOfFame ? 'Dossier palmarès' : `Saison ${selectedYear}`}
                                    </span>
                                    <button
                                        ref={closeButtonRef}
                                        onClick={handleClose}
                                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-md text-snow-3 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                                        aria-label="Fermer le panneau de détails"
                                    >
                                        <XMarkIcon className="h-5 w-5" />
                                    </button>
                                </div>
                                <h2 id="drawer-title" className="text-2xl font-bold tracking-tight text-white truncate">
                                    {selectedHofMember?.name || selectedSeasonalEntry?.name}
                                </h2>
                                <div className="mt-2 flex items-center gap-2 flex-wrap">
                                    {selectedHofMember && (
                                        <FidelityGradeBadge
                                            grade={selectedHofMember.fidelityGrade}
                                            label={selectedHofMember.fidelityGradeLabel}
                                        />
                                    )}
                                    {isHallOfFame ? (
                                        <p className="text-xs font-medium text-snow-3">
                                            Rang historique :{' '}
                                            <span className="text-ambre font-bold tabular-nums">
                                                #{selectedMemberId ? hofGlobalRanks[selectedMemberId] || '—' : '—'}
                                            </span>
                                            {selectedMemberId && hofTiedRanks.has(hofGlobalRanks[selectedMemberId]) && ' (ex æquo)'}
                                        </p>
                                    ) : (
                                        <p className="text-xs font-medium text-snow-3">
                                            Rang saison {selectedYear} :{' '}
                                            <span className="text-vert-vif font-bold tabular-nums">
                                                #{selectedMemberId ? seasonalGlobalRanks[selectedMemberId] || '—' : '—'}
                                            </span>
                                            {selectedMemberId && seasonalTiedRanks.has(seasonalGlobalRanks[selectedMemberId]) && ' (ex æquo)'}
                                            {selectedMemberId && (
                                                <>
                                                    {' '}
                                                    <RankMovement move={movement.moves[selectedMemberId]} since={movementSince} onDark />
                                                </>
                                            )}
                                        </p>
                                    )}
                                </div>
                            </div>

                            {/* Content */}
                            <div className="p-6 flex-1 overflow-y-auto space-y-6">
                                {isHallOfFame && selectedHofMember ? (
                                    /* ──── Hall of Fame Details ──── */
                                    <>
                                        <div className="grid grid-cols-2 gap-3">
                                            <div className="rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-2 p-4">
                                                <div className="text-xs font-medium text-ink-3 dark:text-snow-3">Groupe habituel</div>
                                                <div className="mt-1">
                                                    <GroupBadge group={selectedHofMember.group} />
                                                </div>
                                            </div>
                                            <div className="rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-2 p-4">
                                                <div className="text-xs font-medium text-ink-3 dark:text-snow-3">Carrés Verts cumulés</div>
                                                <div className="mt-1 text-xl font-extrabold text-ambre-ink dark:text-ambre tabular-nums">
                                                    {selectedHofMember.totalCarres}
                                                </div>
                                            </div>
                                            <div className="rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-2 p-4">
                                                <div className="text-xs font-medium text-ink-3 dark:text-snow-3">Saisons actives</div>
                                                <div className="mt-1 text-xl font-extrabold text-ink dark:text-white tabular-nums">
                                                    {selectedHofMember.activeSeasons.length}
                                                </div>
                                            </div>
                                            <div className="rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-2 p-4">
                                                <div className="text-xs font-medium text-ink-3 dark:text-snow-3">Sorties physiques</div>
                                                <div className="mt-1 text-xl font-extrabold text-ink dark:text-white tabular-nums">
                                                    {selectedHofMember.totalPhysicalRides}
                                                </div>
                                            </div>
                                        </div>

                                        {selectedHofMember.honors.length > 0 && (
                                            <div className="rounded-md border border-ambre/40 dark:border-ambre/40 bg-ambre/50 dark:bg-ambre-ink/20 p-4">
                                                <div className="text-xs font-bold uppercase tracking-wider text-ambre-ink dark:text-ambre mb-2">
                                                    Palmarès & Titres
                                                </div>
                                                <div className="flex flex-wrap gap-1.5">
                                                    {selectedHofMember.honors.map((h) => (
                                                        <HonorsBadge key={h} text={h} />
                                                    ))}
                                                </div>
                                            </div>
                                        )}

                                        {/* Multi-Season Breakdown Cards */}
                                        <div className="border-t border-line dark:border-night-line pt-6 space-y-4">
                                            <h3 className="text-sm font-bold text-ink dark:text-white">
                                                Ventilation par saison
                                            </h3>

                                            <div className="space-y-3">
                                                {availableYears.map((year) => {
                                                    const s = selectedHofMember.seasonBreakdown[year];
                                                    const hasRides = s && s.carres > 0;

                                                    return (
                                                        <div
                                                            key={year}
                                                            className="rounded-lg border border-line dark:border-night-line bg-paper dark:bg-night-2 p-3.5"
                                                        >
                                                            <div className="flex items-center justify-between">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-xs font-bold uppercase tracking-wider text-ink dark:text-white tabular-nums">
                                                                        Saison {year}
                                                                    </span>
                                                                    {s?.isChampion && (
                                                                        <span className="inline-flex items-center gap-1 rounded-full bg-ambre/10 dark:bg-ambre-ink/60 text-ambre-ink dark:text-ambre px-2.5 py-0.5 text-micro font-bold ring-1 ring-ambre/20">
                                                                            <CrownIcon className="h-3 w-3 shrink-0 text-ambre-ink dark:text-ambre" aria-hidden="true" />
                                                                            <span>Champion</span>
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <span className="text-xs font-extrabold text-vert dark:text-vert-vif tabular-nums">
                                                                    {hasRides ? `${s.carres} Carrés Verts` : '0 sortie'}
                                                                </span>
                                                            </div>

                                                            {hasRides && s.dates.length > 0 && (
                                                                <div className="mt-3 flex flex-wrap gap-1.5 pt-2 border-t border-line/60 dark:border-night-line">
                                                                    {s.dates.map((date) => {
                                                                        const parsed = parseDateInfo(date, year);
                                                                        const isoDate = parsed ? parsed.isoDate : date;
                                                                        const formattedDate = formatFrenchDate(date, year);
                                                                        const event = eventsByIsoDate.get(isoDate);

                                                                        return (
                                                                            <Link
                                                                                key={date}
                                                                                href={`/calendrier?date=${isoDate}${event ? `&event=${event.id}` : ''}`}
                                                                                className="inline-flex items-center gap-1 rounded-md bg-vert-tint dark:bg-vert-strong/40 px-2.5 py-1 text-legend font-medium text-vert-strong dark:text-vert-vif border border-vert/30 dark:border-vert/40 hover:bg-vert hover:text-white transition-colors"
                                                                            >
                                                                                <span className="tabular-nums">{formattedDate}</span>
                                                                                <ArrowTopRightOnSquareIcon className="h-3 w-3 opacity-60" />
                                                                            </Link>
                                                                        );
                                                                    })}
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </>
                                ) : (
                                    /* ──── Seasonal Details ──── */
                                    selectedSeasonalEntry && (
                                        <>
                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-2 p-4">
                                                    <div className="text-xs font-medium text-ink-3 dark:text-snow-3">Groupe</div>
                                                    <div className="mt-1">
                                                        <GroupBadge group={selectedSeasonalEntry.group} />
                                                    </div>
                                                </div>
                                                <div className="rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-2 p-4">
                                                    <div className="text-xs font-medium text-ink-3 dark:text-snow-3">Sorties {selectedYear}</div>
                                                    <div className="mt-1 text-xl font-extrabold text-ink dark:text-white tabular-nums">
                                                        {selectedSeasonalEntry.rides}
                                                    </div>
                                                </div>
                                                <div className="rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-2 p-4">
                                                    <div className="text-xs font-medium text-ink-3 dark:text-snow-3">Taux de fidélité</div>
                                                    <div className="mt-1 text-xl font-extrabold text-vert dark:text-vert-vif tabular-nums">
                                                        {totalPossibleRides > 0 ? Math.round((selectedSeasonalEntry.rides / totalPossibleRides) * 100) : 0}&nbsp;%
                                                    </div>
                                                </div>
                                                <div className="rounded-md border border-line dark:border-night-line bg-paper-2/70 dark:bg-night-2 p-4">
                                                    <div className="text-xs font-medium text-ink-3 dark:text-snow-3">Dernière sortie</div>
                                                    <div className="mt-1 text-xs font-bold text-ink dark:text-white">
                                                        {lastRideLink(selectedSeasonalEntry.dates)}
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Link to view this member in Hall of Fame */}
                                            {selectedHofMember && (
                                                <Link
                                                    href={`/leaderboard?year=all&member=${selectedSeasonalEntry.id}`}
                                                    className="min-h-[44px] flex items-center justify-between rounded-lg border border-ambre/40 dark:border-ambre/40 bg-ambre/50 dark:bg-ambre-ink/20 px-4 py-2.5 text-xs font-bold text-ambre-ink dark:text-ambre hover:bg-ambre/10 dark:hover:bg-ambre-ink/40 transition-colors"
                                                >
                                                    <span className="flex items-center gap-2">
                                                        <TrophySquareIcon className="h-4 w-4 text-ambre-ink dark:text-ambre" />
                                                        <span>Voir le palmarès de carrière au Panthéon</span>
                                                    </span>
                                                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 opacity-70" />
                                                </Link>
                                            )}

                                            {/* Season attendance strip: one tick per club ride, filled when present (same strip as the admin statistics). */}
                                            <div className="border-t border-line dark:border-night-line pt-6 space-y-3">
                                                <h3 className="text-sm font-bold text-ink dark:text-white">
                                                    Présences {selectedYear}{' '}
                                                    <span className="font-narrow font-semibold text-ink-3 dark:text-snow-3 tabular-nums">
                                                        {attendedRideCount(seasonRides, selectedSeasonalEntry.dates)} / {seasonRides.length} sorties
                                                    </span>
                                                </h3>
                                                {seasonRides.length > 0 ? (
                                                    <>
                                                        <AttendanceStrip rideDates={seasonRides} dates={selectedSeasonalEntry.dates} size="md" />
                                                        <div className="flex justify-between font-narrow text-xs text-ink-3 dark:text-snow-3 tabular-nums">
                                                            <span>{formatFrenchDate(seasonRides[0], selectedYear)}</span>
                                                            {seasonRides.length > 1 && (
                                                                <span>{formatFrenchDate(seasonRides[seasonRides.length - 1], selectedYear)}</span>
                                                            )}
                                                        </div>
                                                    </>
                                                ) : (
                                                    <div className="w-full rounded-md border border-dashed border-line dark:border-night-line p-4 text-center">
                                                        <p className="text-xs italic text-ink-3 dark:text-snow-3">
                                                            Aucune sortie enregistrée pour cette saison.
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        </>
                                    )
                                )}
                            </div>

                            {/* Footer */}
                            <div className="p-4 border-t border-line dark:border-night-line flex justify-end">
                                <button
                                    onClick={handleClose}
                                    className="min-h-[44px] px-6 py-2.5 rounded-md border border-line dark:border-night-line bg-white dark:bg-night-2 text-xs font-semibold text-ink-2 dark:text-snow hover:bg-paper-2 dark:hover:bg-night-3 transition-colors cursor-pointer motion-reduce:transition-none"
                                >
                                    Fermer
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
