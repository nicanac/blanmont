/**
 * Group filter of the Carré Vert season: the podium and the full ranking of one group only.
 *
 * Groups are bucketed by their configured code, so merged codes (A and A- shown as « GR1 »)
 * filter together. A rider with no group, or a code no admin configured, is only in « Tous ».
 */
import type { GroupSettings } from '@/app/constants/groups';
import { canonicalGroup, findGroup } from '@/app/lib/groupLabels';

/** The value of the filter that keeps every rider. */
export const ALL_GROUPS = '';

export interface GroupFilterOption {
    /** Configured group code (the bucket key), e.g. `A`. */
    key: string;
    /** Riders of that group ranked this season. */
    count: number;
}

/** Configured groups with at least one ranked rider, in the admin-defined order. */
export function groupFilterOptions(
    entries: ReadonlyArray<{ group: string; rides: number }>,
    settings: GroupSettings
): GroupFilterOption[] {
    const counts = new Map<string, number>();
    for (const entry of entries) {
        if (entry.rides <= 0) continue;
        const group = findGroup(entry.group, settings);
        if (!group) continue;
        counts.set(group.code, (counts.get(group.code) ?? 0) + 1);
    }
    return settings.groups
        .filter((g) => counts.has(g.code))
        .map((g) => ({ key: g.code, count: counts.get(g.code) ?? 0 }));
}

/** The riders of one group (every rider for `ALL_GROUPS`), order kept. */
export function filterByGroup<T extends { group: string }>(
    entries: ReadonlyArray<T>,
    key: string,
    settings: GroupSettings
): T[] {
    if (key === ALL_GROUPS) return [...entries];
    return entries.filter((e) => canonicalGroup(e.group, settings) === key);
}

/** The group asked in the URL when it is one of the options, else `ALL_GROUPS`. */
export function resolveGroupKey(requested: string | null | undefined, options: ReadonlyArray<GroupFilterOption>): string {
    if (!requested) return ALL_GROUPS;
    const wanted = requested.trim().toUpperCase();
    return options.find((o) => o.key.toUpperCase() === wanted)?.key ?? ALL_GROUPS;
}
