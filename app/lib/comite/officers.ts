/** The table of the officers, for the administrators: who opens which pages, and how far they are in the course. */
import type { MyAdminAccess } from '@/app/constants/admin-sections';
import type { BrevetProgress, StampLevel } from '@/app/lib/brevet/progress';
import { cardsFor, type PetalId } from './cards';

export interface OfficerRow {
  id: string;
  name: string;
  /** Roles as written on the member's record. */
  roles: string;
  /** One entry per stage of this officer, in order; 0 when it is not stamped. */
  stages: { id: string; petal: PetalId; level: StampLevel | 0 }[];
  score: number | null;
  /** Last stamp or exam, ISO. */
  last: string | null;
}

/** Everybody with at least a page of the back office; those who have not begun come first: they are who to write to. */
export function officerRows(
  officers: readonly { id: string; name: string; roles: readonly string[]; access: MyAdminAccess }[],
  progress: Record<string, BrevetProgress>
): OfficerRow[] {
  return officers
    .map(({ id, name, roles, access }) => {
      const mine = progress[id]?.committee;
      const stages = cardsFor(access).map((m) => ({ id: m.id, petal: m.petal, level: mine?.stamps[m.id]?.level ?? (0 as const) }));
      const days = [...Object.values(mine?.stamps ?? {}).map((s) => s.doneAt), ...(mine?.exam ? [mine.exam.passedAt] : [])].sort();
      return { id, name, roles: roles.join(', '), stages, score: mine?.exam?.score ?? null, last: days.at(-1) ?? null };
    })
    .filter((row) => row.stages.length > 0)
    .sort((a, b) => (a.last ?? '').localeCompare(b.last ?? '') || a.name.localeCompare(b.name, 'fr'));
}

/** The stages no officer has stamped yet: pages that would stop the day their only connoisseur leaves. */
export const orphanStages = (rows: readonly OfficerRow[]): string[] => {
  const known = new Set(rows.flatMap((r) => r.stages.filter((s) => s.level > 0).map((s) => s.id)));
  return [...new Set(rows.flatMap((r) => r.stages.map((s) => s.id)))].filter((id) => !known.has(id));
};
