/** Years the planner accepts in `?annee=`: the club's records start in 2020. */
export const PLANNER_MIN_YEAR = 2020;
export const PLANNER_MAX_AHEAD = 5;

/**
 * Year shown by /admin/events/planning. `?annee=` wins when it is a sensible year; otherwise the
 * current club year, or the next one from November on, when the manager prepares the coming season.
 */
export function plannerYear(param: string | string[] | undefined, todayIso: string): number {
  const current = Number(todayIso.slice(0, 4));
  const raw = Array.isArray(param) ? param[0] : param;
  if (raw && /^\d{4}$/.test(raw)) {
    const asked = Number(raw);
    if (asked >= PLANNER_MIN_YEAR && asked <= current + PLANNER_MAX_AHEAD) return asked;
  }
  return Number(todayIso.slice(5, 7)) >= 11 ? current + 1 : current;
}
