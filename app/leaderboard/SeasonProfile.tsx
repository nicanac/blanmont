'use client';

import Link from 'next/link';
import type { CalendarEvent } from '../types';
import { monthTicks, profileSummary } from './season-profile';

type CSSVars = React.CSSProperties & Record<`--${string}`, string>;

/** "sam. 4 avr." from an ISO date, in UTC so the day never shifts. */
function rideDayLabel(iso: string): string {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('fr-FR', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        timeZone: 'UTC',
    });
}

const riders = (n: number): string => `${n} cycliste${n > 1 ? 's' : ''}`;

/**
 * The season read like the elevation profile printed on a route sheet: one bar per club
 * ride, as high as the number of riders who came. A native range input lies over the
 * profile, so a pointer (hover or drag) and the arrow keys pick a ride; the chosen ride is
 * the crosshair the ranking matrix below follows.
 */
export function SeasonProfile({
    rideDates,
    counts,
    active,
    onActiveChange,
    eventsByIsoDate,
}: {
    rideDates: string[];
    counts: number[];
    /** Index of the chosen ride in `rideDates`. */
    active: number;
    onActiveChange: (index: number) => void;
    eventsByIsoDate: Map<string, CalendarEvent>;
}): React.ReactElement | null {
    if (rideDates.length === 0) return null;

    const max = Math.max(1, ...counts);
    const { average, peak } = profileSummary(counts);
    const ticks = monthTicks(rideDates);
    const n = rideDates.length;
    const activeIso = rideDates[active];
    const event = eventsByIsoDate.get(activeIso);
    const present = counts[active] ?? 0;

    // Pointer position → ride under it (bars share the width equally).
    const pick = (e: React.PointerEvent<HTMLInputElement>): void => {
        const rect = e.currentTarget.getBoundingClientRect();
        if (rect.width === 0) return;
        const index = Math.min(n - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * n)));
        if (index !== active) onActiveChange(index);
    };

    return (
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,1fr)_17rem]">
            <div>
                <div className="relative">
                    {/* Relief: bistre like the hill shading of the map, the chosen ride in route green. */}
                    <div
                        aria-hidden="true"
                        className="flex h-36 items-end gap-px border-b border-ink sm:h-44 dark:border-snow-2"
                    >
                        {counts.map((c, i) => (
                            <span
                                key={rideDates[i]}
                                style={{ '--h': `${Math.max(2, (c / max) * 100)}%` } as CSSVars}
                                className={`h-(--h) min-w-0 flex-1 rounded-t-[1px] transition-colors duration-150 ${
                                    i === active ? 'bg-vert dark:bg-vert-vif' : 'bg-bistre-soft/70 dark:bg-bistre/60'
                                }`}
                            />
                        ))}
                    </div>

                    {/* Average turnout: a dashed contour across the profile. */}
                    <div
                        aria-hidden="true"
                        style={{ '--avg': `${(average / max) * 100}%` } as CSSVars}
                        className="pointer-events-none absolute inset-x-0 bottom-(--avg) border-t border-dashed border-ink-3/70 dark:border-snow-3/70"
                    >
                        <span className="absolute -top-5 right-0 bg-paper px-1 font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-3 tabular-nums dark:bg-night dark:text-snow-3">
                            moy. {average}
                        </span>
                    </div>

                    <input
                        type="range"
                        min={0}
                        max={n - 1}
                        step={1}
                        value={active}
                        onChange={(e) => onActiveChange(Number(e.target.value))}
                        onPointerMove={pick}
                        aria-label="Choisir une sortie de la saison"
                        aria-valuetext={`Sortie du ${rideDayLabel(activeIso)}${event?.location ? `, ${event.location}` : ''} : ${riders(present)}`}
                        className="peer absolute inset-0 h-full w-full cursor-crosshair touch-pan-y appearance-none opacity-0"
                    />
                    {/* The input is invisible: its keyboard focus is drawn around the whole profile. */}
                    <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -inset-2 rounded-sm outline-2 outline-transparent peer-focus-visible:outline-brand"
                    />
                </div>

                {/* Month axis: each label sits under the first ride of its month. */}
                <div aria-hidden="true" className="relative mt-2 h-4">
                    {ticks.map((t) => (
                        <span
                            key={t.index}
                            style={{ '--x': `${(t.index / n) * 100}%` } as CSSVars}
                            className="absolute left-(--x) border-l border-line-strong pl-1 font-narrow text-legend font-bold uppercase tracking-[0.08em] text-ink-3 dark:border-night-line-strong dark:text-snow-3"
                        >
                            {/* A month is about 19 px wide on a phone: one letter fits, three overlap. */}
                            <span className="sm:hidden">{t.label.charAt(0)}</span>
                            <span className="max-sm:hidden">{t.label}</span>
                        </span>
                    ))}
                </div>
            </div>

            {/* Readout of the chosen ride. */}
            <div className="border-t-2 border-ink pt-4 dark:border-snow-2">
                <dl className="grid content-start grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-1">
                    <div className="col-span-2 lg:col-span-1">
                        <dt className="font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                            Sortie choisie
                        </dt>
                        <dd className="mt-1 font-semiwide text-xl font-extrabold capitalize text-ink tabular-nums dark:text-snow">
                            {rideDayLabel(activeIso)}
                        </dd>
                        {event?.location ? (
                            <dd className="mt-0.5 text-sm text-ink-2 dark:text-snow-2">
                                {event.location}
                                {event.distances ? <span className="tabular-nums"> · {event.distances} km</span> : null}
                            </dd>
                        ) : null}
                    </div>
                    <div>
                        <dt className="font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                            Présents
                        </dt>
                        <dd className="mt-1 font-narrow text-3xl font-extrabold text-vert-strong tabular-nums dark:text-vert-vif">
                            {present}
                        </dd>
                    </div>
                    {peak ? (
                        <div>
                            <dt className="font-narrow text-legend font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                                Record
                            </dt>
                            <dd className="mt-1">
                                <button
                                    type="button"
                                    onClick={() => onActiveChange(peak.index)}
                                    className="font-narrow text-3xl font-extrabold text-ink tabular-nums underline decoration-line-strong decoration-1 underline-offset-4 transition-colors duration-150 hover:decoration-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-snow dark:decoration-night-line-strong dark:hover:decoration-snow"
                                    aria-label={`Record : ${riders(peak.count)} le ${rideDayLabel(rideDates[peak.index])}, choisir cette sortie`}
                                >
                                    {peak.count}
                                </button>
                            </dd>
                        </div>
                    ) : null}
                </dl>
                <div className="mt-4">
                    <Link
                        href={`/calendrier?date=${activeIso}${event ? `&event=${event.id}` : ''}`}
                        className="inline-flex min-h-11 items-center gap-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink underline decoration-1 underline-offset-4 hover:text-brand dark:text-snow dark:hover:text-brand-vif"
                    >
                        Ouvrir dans le calendrier
                    </Link>
                </div>
            </div>
        </div>
    );
}
