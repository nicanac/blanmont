import { PACE_GROUPS } from '@/app/constants/cycling';
import type { GroupSettings } from '@/app/constants/groups';
import { canonicalGroup, groupKey, groupLabel } from './groupLabels';

export interface GroupChip {
  /** Configured group name with its pace ("GR1 (> 30 km/h)"), or the name alone for VTT and Gravel. */
  label: string;
  /** Tailwind classes of the chip: spot inks of the map legend (RoadSwatch), day/night pairs. */
  classes: string;
}

/** Ink of each group, the same road classes the home legend prints: A red, B and BC amber, C bistre. */
const CHIP_INKS: Record<string, string> = {
  A: 'bg-brand-tint text-brand-strong border-brand/30 dark:bg-brand/15 dark:text-brand-soft dark:border-brand/30',
  B: 'bg-ambre/15 text-ambre-ink border-ambre/30 dark:text-ambre',
  BC: 'bg-ambre/15 text-ambre-ink border-ambre/30 dark:text-ambre',
  C: 'bg-bistre/10 text-bistre-ink border-bistre/30 dark:bg-bistre/15 dark:text-bistre-soft dark:border-bistre/30',
};

const NEUTRAL_INK =
  'bg-paper-2 text-ink border-line dark:bg-night-3 dark:text-snow dark:border-night-line';

/**
 * Chip of a pace group (admin candidates table): the name comes from the group settings, the
 * pace from PACE_GROUPS and the ink from the group's road class, for every code (BC included),
 * so the chip agrees with the home legend and /admin/groupes (#328).
 */
export function groupChip(code: string | null | undefined, settings: GroupSettings): GroupChip {
  const label = groupLabel(code, settings);
  const key = groupKey(canonicalGroup(code, settings) || code || '');
  const pace = PACE_GROUPS.find((g) => g.id === key)?.speed;
  return {
    label: pace && pace.includes('km/h') ? `${label} (${pace})` : label,
    classes: CHIP_INKS[key] ?? NEUTRAL_INK,
  };
}
