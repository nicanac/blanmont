/**
 * The name proposed for an imported trace. Device exports carry ids, not names
 * (« COURSE_440063455 », « activity_123 », « Morning Ride »): those are replaced by a name built
 * from the trace itself, which the admin can still edit in the preview.
 */
import { parseDirection } from '@/app/utils/direction';

const GENERIC_NAMES: RegExp[] = [
    // Device / platform ids: « COURSE_440063455 », « activity_123 », « Track », « 12345 », empty
    /^(course|activity|activit[ée]|track|trace|route|tour|ride|sortie|parcours|itin[ée]raire|untitled|sans titre|new route|nouveau parcours)?[\s_-]*\d*$/i,
    // Dates and timestamps: « 2026-11-30 », « 20261130_081245 »
    /^[\d\s_:.-]+$/,
    // The fallbacks of our own link import
    /^(garmin|komoot|strava) (activity|tour|course) \d+$/i,
    /^parcours (garmin|komoot) import[ée]$/i,
    // Strava's automatic titles
    /^(morning|lunch|afternoon|evening|night) ride$/i,
    /^sortie v[ée]lo (le matin|le midi|l['’]apr[èe]s-midi|le soir|la nuit|en soir[ée]e|du matin|du soir)$/i,
];

/** True when a name says nothing about the route (an id, a date, an automatic title). */
export function isGenericTraceName(name: string | null | undefined): boolean {
    const value = (name ?? '').trim();
    return GENERIC_NAMES.some((pattern) => pattern.test(value));
}

/**
 * The name a meaningful import keeps, or one built from direction and distance:
 * « Parcours Sud-Est · 116 km ». `direction` is any form parseDirection reads ('South-East', 'Sud-Est').
 */
export function suggestTraceName(
    name: string | null | undefined,
    { distanceKm, direction }: { distanceKm: number; direction?: string | null },
): string {
    const value = (name ?? '').trim();
    if (!isGenericTraceName(value)) return value;
    const km = Math.round(distanceKm);
    const heading = parseDirection(direction)?.label;
    if (heading) return km > 0 ? `Parcours ${heading} · ${km} km` : `Parcours ${heading}`;
    return km > 0 ? `Parcours de ${km} km` : 'Nouveau parcours';
}
