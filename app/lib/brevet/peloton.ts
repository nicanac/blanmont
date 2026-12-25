import { CATALOGUE } from './catalogue';
import type { BrevetProgress, StampLevel } from './progress';

export interface PelotonRow {
  id: string;
  name: string;
  stamps: number;
  levels: Record<string, StampLevel>;
  score: number | null;
  /** Day of the last stamp or of the exam, ISO. */
  last: string | null;
}

/** The administrators' table: members who started, the last active first. A deleted member is left out. */
export function pelotonRows(
  progress: Record<string, BrevetProgress>,
  names: ReadonlyMap<string, string>
): { rows: PelotonRow[]; arrived: number; hardest: string | null } {
  const rows = Object.entries(progress).flatMap(([id, p]): PelotonRow[] => {
    const name = names.get(id);
    const stamps = CATALOGUE.filter((m) => p.stamps[m.id]);
    if (!name || (stamps.length === 0 && !p.exam)) return [];
    const days = [...stamps.map((m) => p.stamps[m.id].doneAt), ...(p.exam ? [p.exam.passedAt] : [])].sort();
    return [
      {
        id,
        name,
        stamps: stamps.length,
        levels: Object.fromEntries(stamps.map((m) => [m.id, p.stamps[m.id].level])),
        score: p.exam?.score ?? null,
        last: days.at(-1) ?? null,
      },
    ];
  });
  rows.sort((a, b) => (b.last ?? '').localeCompare(a.last ?? '') || a.name.localeCompare(b.name, 'fr'));
  // The control most often shown rather than done: the lesson, or the page itself, is not clear enough.
  const helped = CATALOGUE.map((m) => ({ title: m.title, n: rows.filter((r) => (r.levels[m.id] ?? 3) < 3).length })).sort((a, b) => b.n - a.n)[0];
  return { rows, arrived: rows.filter((r) => r.score !== null).length, hardest: helped && helped.n > 0 ? helped.title : null };
}
