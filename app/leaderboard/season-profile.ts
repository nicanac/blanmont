/**
 * Data of the season profile on /leaderboard: how many riders came to each club ride
 * of the season (the relief of the profile) and where each month starts on its axis.
 */

import { attendedIsoDates } from '../components/carte/AttendanceStrip';

/** For each ride (ISO date), the number of ranked riders who were there. */
export function rideAttendance(
    entries: ReadonlyArray<{ dates: string[] }>,
    rideDates: readonly string[]
): number[] {
    const counts = new Map<string, number>(rideDates.map((d) => [d, 0]));
    for (const entry of entries) {
        for (const iso of attendedIsoDates(entry.dates)) {
            const n = counts.get(iso);
            if (n !== undefined) counts.set(iso, n + 1);
        }
    }
    return rideDates.map((d) => counts.get(d) ?? 0);
}

/** One flag per ride: was this rider there? Aligned with `rideDates`, column for column. */
export function attendanceRow(dates: string[], rideDates: readonly string[]): boolean[] {
    const attended = attendedIsoDates(dates);
    return rideDates.map((d) => attended.has(d));
}

const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** The first ride of each month, with the month's short French name, for the profile's axis. */
export function monthTicks(rideDates: readonly string[]): { index: number; label: string }[] {
    const ticks: { index: number; label: string }[] = [];
    let previous = '';
    rideDates.forEach((iso, index) => {
        const month = iso.slice(0, 7);
        if (month !== previous) {
            ticks.push({ index, label: MONTHS[Number(iso.slice(5, 7)) - 1] ?? month });
            previous = month;
        }
    });
    return ticks;
}

export interface ProfileSummary {
    /** Average riders per ride, rounded. */
    average: number;
    /** Highest turnout and the first ride that reached it; null for a season without rides. */
    peak: { count: number; index: number } | null;
}

export function profileSummary(counts: readonly number[]): ProfileSummary {
    if (counts.length === 0) return { average: 0, peak: null };
    let index = 0;
    counts.forEach((c, i) => {
        if (c > counts[index]) index = i;
    });
    const average = Math.round(counts.reduce((sum, c) => sum + c, 0) / counts.length);
    return { average, peak: { count: counts[index], index } };
}
