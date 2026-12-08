'use client';

import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { ArrowTopRightOnSquareIcon, LockClosedIcon } from '@heroicons/react/24/outline';
import { TrophySquareIcon } from '../components/ui/CyclingIcons';
import { CalendarEvent } from '../types';
import { parseDateInfo, HallOfFameMember } from '../lib/carreVert';
import { SheetHeader } from '../components/carte/SheetHeader';
import { useAuthOptional } from '../context/AuthContext';
import { competitionRanks, podiumColumns, rankMovements, tiedRankSet } from './ranking';
import { seasonRideDates } from '../components/carte/AttendanceStrip';
import { SeasonSparkline, seasonSeries } from './SeasonSparkline';
import type { LeaderboardEntry } from './leaderboard-types';
import { FidelityGradeBadge, formatFrenchDate, GroupBadge, HonorsBadge } from './leaderboard-badges';
import { DESKTOP_ORDER, HofPodiumCard, MOBILE_ORDER, SeasonalPodiumCard } from './PodiumCards';
import MemberDrawer from './MemberDrawer';
import { SeasonProfile } from './SeasonProfile';
import { SeasonMatrix, type MatrixRow } from './SeasonMatrix';
import { attendanceRow, rideAttendance } from './season-profile';
import { useGroupLabels } from '../context/GroupLabelsContext';
import { ALL_GROUPS, filterByGroup, groupFilterOptions, resolveGroupKey } from './group-filter';
import { GroupFilter } from './GroupFilter';

/** Heading of a section of the sheet: the title as a legend line, one sentence beside it. */
function SectionHead({ id, title, children }: { id: string; title: string; children?: React.ReactNode }): React.ReactElement {
    return (
        <div className="mb-8 grid gap-x-10 gap-y-2 border-b border-line pb-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] sm:items-end dark:border-night-line">
            <h2 id={id} className="font-semiwide text-2xl font-extrabold uppercase tracking-tight text-ink sm:text-3xl dark:text-snow">
                {title}
            </h2>
            {children ? <p className="text-sm leading-relaxed text-ink-2 text-pretty dark:text-snow-2">{children}</p> : null}
        </div>
    );
}

type Props = {
    entries: LeaderboardEntry[];
    events?: CalendarEvent[];
    totalPossibleRides: number;
    selectedYear: number;
    availableYears: number[];
    initialMemberId?: string;
    /** Group asked in the URL (`?group=A`): the podium and the ranking of that group only. */
    initialGroup?: string;
    isHallOfFame?: boolean;
    hallOfFame?: HallOfFameMember[];
    isAuthenticated?: boolean;
};

export default function LeaderboardView({
    entries,
    events = [],
    totalPossibleRides,
    selectedYear,
    availableYears,
    initialMemberId,
    initialGroup,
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

    // Seasonal computations (only members with rides > 0). The club ranking feeds the sheet header
    // and the member drawer; the podium, the profile and the matrix follow the chosen group.
    const sortedSeasonalEntries = useMemo(() => {
        return [...entries].sort((a, b) => b.rides - a.rides);
    }, [entries]);

    const clubSeasonalEntries = useMemo(() => {
        return sortedSeasonalEntries.filter((e) => e.rides > 0);
    }, [sortedSeasonalEntries]);

    // Competition ranking (1, 1, 3, 4...) for active seasonal members of the whole club
    const seasonalGlobalRanks = useMemo(
        () => competitionRanks(clubSeasonalEntries.map((e) => ({ id: e.id, score: e.rides }))),
        [clubSeasonalEntries]
    );
    const seasonalTiedRanks = useMemo(() => tiedRankSet(seasonalGlobalRanks), [seasonalGlobalRanks]);

    // Group filter: « Tous » or one configured group, kept in the URL so the view can be shared.
    const { settings: groupSettings, label: groupLabel } = useGroupLabels();
    const groupOptions = useMemo(() => groupFilterOptions(entries, groupSettings), [entries, groupSettings]);
    const [groupChoice, setGroupChoice] = useState<string>(() => initialGroup ?? ALL_GROUPS);
    const groupKey = resolveGroupKey(groupChoice, groupOptions);
    const chooseGroup = useCallback((key: string) => {
        setGroupChoice(key);
        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            if (key === ALL_GROUPS) url.searchParams.delete('group');
            else url.searchParams.set('group', key);
            window.history.replaceState({}, '', url.toString());
        }
    }, []);
    const groupEntries = useMemo(() => filterByGroup(entries, groupKey, groupSettings), [entries, groupKey, groupSettings]);
    const activeSeasonalEntries = useMemo(
        () => filterByGroup(clubSeasonalEntries, groupKey, groupSettings),
        [clubSeasonalEntries, groupKey, groupSettings]
    );
    const groupRanks = useMemo(
        () =>
            groupKey === ALL_GROUPS
                ? seasonalGlobalRanks
                : competitionRanks(activeSeasonalEntries.map((e) => ({ id: e.id, score: e.rides }))),
        [groupKey, seasonalGlobalRanks, activeSeasonalEntries]
    );
    const groupTiedRanks = useMemo(() => tiedRankSet(groupRanks), [groupRanks]);
    const groupName = groupKey === ALL_GROUPS ? null : groupLabel(groupKey);

    // Every club ride of the season (one tick each in the drawer strip) and the rank movement at the latest one.
    const seasonRides = useMemo(() => seasonRideDates(entries.map((e) => e.dates), selectedYear), [entries, selectedYear]);
    const movement = useMemo(() => rankMovements(entries, selectedYear), [entries, selectedYear]);
    const groupMovement = useMemo(
        () => (groupKey === ALL_GROUPS ? movement : rankMovements(groupEntries, selectedYear)),
        [groupKey, movement, groupEntries, selectedYear]
    );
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
    const seasonalColumns = podiumColumns(seasonalTop3.map((e) => groupRanks[e.id]));
    // Everyone sharing first place of the club: the legend names them all.
    const seasonalLeaders = clubSeasonalEntries.filter((e) => seasonalGlobalRanks[e.id] === 1);

    // Season profile and matrix: riders per ride, one row of ticks per rider, and the chosen
    // ride (the crosshair both follow). It starts on the latest ride, and on a new season.
    const rideCounts = useMemo(() => rideAttendance(activeSeasonalEntries, seasonRides), [activeSeasonalEntries, seasonRides]);
    const matrixRows = useMemo<MatrixRow[]>(
        () =>
            activeSeasonalEntries.map((entry) => ({
                entry,
                rank: groupRanks[entry.id],
                move: groupMovement.moves[entry.id],
                attended: attendanceRow(entry.dates, seasonRides),
            })),
        [activeSeasonalEntries, groupRanks, groupMovement, seasonRides]
    );
    const [chosenRide, setChosenRide] = useState<string | null>(null);
    const activeRideIndex = chosenRide && seasonRides.includes(chosenRide) ? seasonRides.indexOf(chosenRide) : seasonRides.length - 1;
    const chooseRide = useCallback((index: number) => setChosenRide(seasonRides[index] ?? null), [seasonRides]);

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
                                  { term: 'Membres classés', value: String(clubSeasonalEntries.length) },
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
                                    href={`/leaderboard?year=${year}${groupKey !== ALL_GROUPS ? `&group=${encodeURIComponent(groupKey)}` : ''}`}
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
                                    Espace membres : données d&apos;assiduité réservées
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
                                        <section aria-labelledby="pantheon-podium-title">
                                        <SectionHead id="pantheon-podium-title" title="Les piliers du club">
                                            Les Carrés Verts de toutes les saisons depuis {availableYears[0]}, additionnés. Les titres viennent des saisons gagnées ou finies sur le podium.
                                        </SectionHead>
                                        <div className="mx-auto grid max-w-2xl grid-cols-1 items-end gap-6 lg:mx-0 lg:max-w-none lg:grid-cols-3">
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
                                        </section>
                                    )}

                                    {/* Hall of Fame Table (from #4 onwards) */}
                                    {hofOthers.length > 0 && (
                                        <section aria-labelledby="pantheon-table-title" className="mt-20 sm:mt-24">
                                        <SectionHead id="pantheon-table-title" title="Suite du palmarès" />
                                        <div className="overflow-hidden border-t-2 border-ink bg-white transition-colors dark:border-snow-2 dark:bg-night-2">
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
                                                                    className="relative transition-colors hover:bg-paper-2 has-[button:focus-visible]:bg-paper-2 has-[button:focus-visible]:ring-2 has-[button:focus-visible]:ring-inset has-[button:focus-visible]:ring-brand dark:hover:bg-night-3 dark:has-[button:focus-visible]:bg-night-3"
                                                                >
                                                                    <td data-label="Rang" className="whitespace-nowrap py-4 pl-4 pr-3 text-sm font-bold text-ink dark:text-white tabular-nums sm:pl-6">
                                                                        #{rank}
                                                                    </td>
                                                                    <td data-label="Cycliste et titre" className="whitespace-nowrap py-4 pl-4 pr-3 text-sm">
                                                                        <div className="flex flex-col sm:flex-row sm:items-center gap-1.5">
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleSelectMember(member.id)}
                                                                                aria-label={`Voir le palmarès de ${member.name}, rang ${rank}`}
                                                                                className="cursor-pointer text-left font-bold text-ink after:absolute after:inset-0 after:content-[''] focus-visible:outline-none dark:text-white"
                                                                            >
                                                                                {member.name}
                                                                            </button>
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
                                        </section>
                                    )}
                                </>
                            )}
                        </>
                    ) : (
                        /* ──── SEASONAL VIEW ──── */
                        <>
                            {/* Empty State when season has no recorded rides */}
                            {clubSeasonalEntries.length === 0 && (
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

                            <GroupFilter
                                options={groupOptions}
                                value={groupKey}
                                total={clubSeasonalEntries.length}
                                onChange={chooseGroup}
                            />

                            {/* Podium: three plates standing like steps */}
                            {seasonalTop3.length > 0 && (
                                <section aria-labelledby="podium-title">
                                <SectionHead id="podium-title" title={groupName ? `Tableau d'honneur · ${groupName}` : "Tableau d'honneur"}>
                                    Les trois cyclistes les plus assidus {groupName ? `du groupe ${groupName} ` : ''}de la saison {selectedYear}. Le nombre est celui des sorties du club où ils ont roulé.
                                </SectionHead>
                                <div className="mx-auto grid max-w-2xl grid-cols-1 items-end gap-6 lg:mx-0 lg:max-w-none lg:grid-cols-3">
                                    {seasonalTop3.map((entry, i) => (
                                        <div key={entry.id} className={`${MOBILE_ORDER[i]} ${DESKTOP_ORDER[seasonalColumns[i]]}`}>
                                            <SeasonalPodiumCard
                                                entry={entry}
                                                rank={groupRanks[entry.id]}
                                                tied={groupTiedRanks.has(groupRanks[entry.id])}
                                                onSelect={handleSelectMember}
                                                totalPossibleRides={totalPossibleRides}
                                                selectedYear={selectedYear}
                                                move={groupMovement.moves[entry.id]}
                                                since={movementSince}
                                            />
                                        </div>
                                    ))}
                                </div>
                                </section>
                            )}

                            {/* Season profile: the club's turnout ride by ride; it picks the ride the matrix brackets */}
                            {activeSeasonalEntries.length > 0 && seasonRides.length > 0 && (
                                <section aria-labelledby="profil-title" className="mt-20 sm:mt-24">
                                    <SectionHead id="profil-title" title="Profil de la saison">
                                        Une barre par sortie du club, haute comme le nombre de présents. Choisissez une sortie sur le profil, du doigt, à la souris ou aux flèches du clavier : elle est encadrée dans le classement.
                                    </SectionHead>
                                    <SeasonProfile
                                        rideDates={seasonRides}
                                        counts={rideCounts}
                                        active={activeRideIndex}
                                        onActiveChange={chooseRide}
                                        eventsByIsoDate={eventsByIsoDate}
                                    />
                                </section>
                            )}

                            {/* Full ranking as an attendance matrix (every ranked rider, the podium included) */}
                            {activeSeasonalEntries.length > 0 && (
                                <section aria-labelledby="classement-title" className="mt-20 sm:mt-24">
                                    <SectionHead id="classement-title" title={groupName ? `Classement · ${groupName}` : 'Classement complet'}>
                                        Chaque case est une sortie du club, verte quand le cycliste y était. Les lignes du haut forment le bois le plus dense.
                                    </SectionHead>
                                    <SeasonMatrix
                                        rows={matrixRows}
                                        rideCount={seasonRides.length}
                                        active={activeRideIndex}
                                        since={movementSince}
                                        year={selectedYear}
                                        onSelect={handleSelectMember}
                                    />
                                </section>
                            )}
                        </>
                    )}
                </div>
            </main>

            {/* ──── Slide-over Drawer for Member Details ──── */}
            {isAuthed && open && (selectedSeasonalEntry || selectedHofMember) && (
                <MemberDrawer
                    drawerRef={drawerRef}
                    closeButtonRef={closeButtonRef}
                    onClose={handleClose}
                    isHallOfFame={isHallOfFame}
                    selectedYear={selectedYear}
                    availableYears={availableYears}
                    totalPossibleRides={totalPossibleRides}
                    selectedMemberId={selectedMemberId}
                    selectedSeasonalEntry={selectedSeasonalEntry}
                    selectedHofMember={selectedHofMember}
                    hofGlobalRanks={hofGlobalRanks}
                    hofTiedRanks={hofTiedRanks}
                    seasonalGlobalRanks={seasonalGlobalRanks}
                    seasonalTiedRanks={seasonalTiedRanks}
                    movement={movement}
                    movementSince={movementSince}
                    seasonRides={seasonRides}
                    eventsByIsoDate={eventsByIsoDate}
                    lastRideLink={lastRideLink}
                />
            )}
        </>
    );
}
