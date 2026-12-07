/**
 * Belgian public holidays (jours fériés légaux), computed: nothing to maintain from year to year.
 *
 * Fixed days plus the three that follow Easter (Easter Monday, Ascension, Whit Monday). Easter
 * Sunday and Whit Sunday are always Sundays, not legal days off of their own, but the club
 * calendar names them, so they are listed too. Dates are plain `YYYY-MM-DD`
 * strings computed in UTC, so the server timezone never shifts a day.
 */

export interface BelgianHoliday {
  /** `YYYY-MM-DD`. */
  iso: string;
  /** French name, e.g. « Lundi de Pâques ». */
  name: string;
}

/** Easter Sunday of `year` (Gregorian computus, Meeus/Jones/Butcher). */
export function easterSunday(year: number): { month0: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month0: month - 1, day };
}

function iso(year: number, month0: number, day: number): string {
  const d = new Date(Date.UTC(year, month0, day));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/** The public holidays of `year`, in calendar order. */
export function belgianHolidays(year: number): BelgianHoliday[] {
  const { month0, day } = easterSunday(year);
  const afterEaster = (days: number): string => iso(year, month0, day + days);

  return [
    { iso: iso(year, 0, 1), name: 'Jour de l’an' },
    { iso: afterEaster(0), name: 'Pâques' },
    { iso: afterEaster(1), name: 'Lundi de Pâques' },
    { iso: iso(year, 4, 1), name: 'Fête du Travail' },
    { iso: afterEaster(39), name: 'Ascension' },
    { iso: afterEaster(49), name: 'Pentecôte' },
    { iso: afterEaster(50), name: 'Lundi de Pentecôte' },
    { iso: iso(year, 6, 21), name: 'Fête nationale' },
    { iso: iso(year, 7, 15), name: 'Assomption' },
    { iso: iso(year, 10, 1), name: 'Toussaint' },
    { iso: iso(year, 10, 11), name: 'Armistice' },
    { iso: iso(year, 11, 25), name: 'Noël' },
  ].sort((x, y) => x.iso.localeCompare(y.iso));
}

/** Name of the public holiday on `isoDate` (`YYYY-MM-DD`), or `undefined` on an ordinary day. */
export function holidayName(isoDate: string): string | undefined {
  return belgianHolidays(Number(isoDate.slice(0, 4))).find((h) => h.iso === isoDate)?.name;
}
