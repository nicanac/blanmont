import Link from 'next/link';
import type { RefObject } from 'react';
import { XMarkIcon, ArrowTopRightOnSquareIcon } from '@heroicons/react/24/outline';
import { TrophySquareIcon, CrownIcon } from '../components/ui/CyclingIcons';
import { CalendarEvent } from '../types';
import { parseDateInfo, HallOfFameMember } from '../lib/carreVert';
import { AttendanceStrip } from '../components/carte/AttendanceStrip';
import {
    attendedRideCount,
    FidelityGradeBadge,
    formatFrenchDate,
    GroupBadge,
    HonorsBadge,
    RankMovement,
} from './leaderboard-badges';
import type { LeaderboardEntry } from './leaderboard-types';

/**
 * Slide-over panel of one member: season figures, latest ride and attendance strip, or the
 * career record of the Panthéon. Focus trap, Escape and scroll lock stay with the page
 * (`LeaderboardView`), which owns `open` and hands the refs in.
 */
export interface MemberDrawerProps {
    drawerRef: RefObject<HTMLDivElement | null>;
    closeButtonRef: RefObject<HTMLButtonElement | null>;
    onClose: () => void;
    isHallOfFame: boolean;
    selectedYear: number;
    availableYears: number[];
    totalPossibleRides: number;
    selectedMemberId: string | null;
    selectedSeasonalEntry: LeaderboardEntry | null;
    selectedHofMember: HallOfFameMember | null;
    hofGlobalRanks: Record<string, number>;
    hofTiedRanks: Set<number>;
    seasonalGlobalRanks: Record<string, number>;
    seasonalTiedRanks: Set<number>;
    movement: { moves: Record<string, number | null | undefined> };
    movementSince: string;
    seasonRides: string[];
    eventsByIsoDate: Map<string, CalendarEvent>;
    lastRideLink: (dates: string[]) => React.ReactNode;
}

export default function MemberDrawer({
    drawerRef,
    closeButtonRef,
    onClose: handleClose,
    isHallOfFame,
    selectedYear,
    availableYears,
    totalPossibleRides,
    selectedMemberId,
    selectedSeasonalEntry,
    selectedHofMember,
    hofGlobalRanks,
    hofTiedRanks,
    seasonalGlobalRanks,
    seasonalTiedRanks,
    movement,
    movementSince,
    seasonRides,
    eventsByIsoDate,
    lastRideLink,
}: MemberDrawerProps): React.ReactElement {
    return (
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
    );
}
