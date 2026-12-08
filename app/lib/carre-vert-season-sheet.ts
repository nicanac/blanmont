/**
 * Reads the club's yearly « SORTIES » workbook export (the Excel sheet that kept the Carré Vert
 * before the Google Sheet), so an old season can be loaded into the leaderboard.
 *
 * Layout of the CSV (2023 file):
 *   line 1  `SORTIES SAISONS 2023`
 *   line 2  `CYCLOS,,07/01,08/01,…`            header: one `DD/MM` column per ride, no year
 *   line 3+ `Niset Dany,54,1,2,,1,…`           `Last First`, the sheet's own ∑, then one cell per ride
 *   then    `PARTICIPATION` and the totals rows (ignored)
 *
 * What a cell says:
 *   `1`  the ride that scores (first ride of a weekend)
 *   `2`  a second ride the same weekend: attended, no extra Carré Vert
 *   `3`  a bank-holiday ride: attended, one Carré Vert (when it falls on a weekday)
 *
 * Pure: no Firebase import, so it is tested without a database.
 */
import { calculateMemberCarres } from './carreVert';
import { belgianHolidays } from './belgian-holidays';

export type SeasonCellCode = '1' | '2' | '3';

export interface SeasonColumn {
  /** The label as typed in the sheet header (`22/02`). */
  label: string;
  /** The date once the header typos are fixed, `YYYY-MM-DD`. */
  isoDate: string;
  /** Index of the column in the CSV row. */
  index: number;
}

export interface SeasonRow {
  /** `Van Wynsberghe Didier` as written in the sheet. */
  rawName: string;
  /** Surname, the sheet writes it first (`Van Wynsberghe`). */
  lastName: string;
  /** First name, the last word of the sheet's name (`Didier`). */
  firstName: string;
  /** The sheet's own total (column ∑). */
  sheetTotal: number;
  /** Every ride the member attended, with the cell's code. */
  rides: { isoDate: string; code: SeasonCellCode }[];
}

/** Why a header column looks wrong: shown to the admin, who can read it as another date. */
export type ColumnIssueReason = 'out-of-order' | 'duplicate' | 'weekday';

export interface ColumnIssue {
  /** The label as typed in the sheet header. */
  label: string;
  reasons: ColumnIssueReason[];
  /** A likely correction, `DD/MM`, when the neighbours tell (the Sunday after a Saturday column). */
  suggestion?: string;
}

export interface ParsedSeasonSheet {
  year: number;
  columns: SeasonColumn[];
  /** Header columns that look mistyped (back in time, twice the same date, a plain weekday). */
  columnIssues: ColumnIssue[];
  rows: SeasonRow[];
  warnings: string[];
  /** The season the workbook names on its title line (`SORTIES SAISONS 2023`), or null when it names none. */
  declaredYear: number | null;
  /**
   * Set when the sheet cannot be this season: it names another year, or a large share of its dates
   * fall on plain weekdays (the weekday pattern of another year). Loading it would write the wrong
   * season, so the admin screen and the script both refuse it.
   */
  yearProblem: string | null;
}

export interface ParseSeasonOptions {
  /**
   * Header labels to read as another date, `{ '22/02': '22/01' }`: the sheet has typos in its header
   * (a Saturday labelled as the Sunday after it, a month typed twice…). Applied to the labels as
   * typed, all at once, so `19/03 → 18/03` and `20/03 → 19/03` can be given together.
   */
  headerFixes?: Record<string, string>;
}

const DATE_LABEL = /^(\d{1,2})\/(\d{1,2})$/;

/** Excel in a French locale exports with « ; », the rest of the world with « , »: the commoner one wins. */
export function detectDelimiter(csv: string): ',' | ';' {
  const sample = csv.split('\n').slice(0, 6).join('\n');
  const commas = sample.split(',').length - 1;
  const semicolons = sample.split(';').length - 1;
  return semicolons > commas ? ';' : ',';
}

/** Splits one CSV line, keeping quoted cells whole. */
export function splitCsvLine(line: string, delimiter: ',' | ';' = ','): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        quoted = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === delimiter) {
      cells.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current);
  return cells.map((c) => c.trim());
}

/** `Van Wynsberghe Didier` → surname `Van Wynsberghe`, first name `Didier` (the last word). */
export function splitSheetName(rawName: string): { lastName: string; firstName: string } {
  const words = rawName.trim().split(/\s+/).filter(Boolean);
  if (words.length < 2) return { lastName: words[0] ?? '', firstName: '' };
  return { lastName: words.slice(0, -1).join(' '), firstName: words[words.length - 1] };
}

function isoOf(label: string, year: number): string | null {
  const match = DATE_LABEL.exec(label);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const date = new Date(Date.UTC(year, month - 1, day));
  // Rejects 31/02 and the like: Date rolls them over to the next month.
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const dayOfWeek = (isoDate: string): number => new Date(`${isoDate}T00:00:00Z`).getUTCDay();

/** `2023-01-22` → `22/01`. */
const labelOf = (isoDate: string): string => `${isoDate.slice(8, 10)}/${isoDate.slice(5, 7)}`;

/**
 * Header columns that look mistyped. The club rides on Saturdays, Sundays and public holidays, so a
 * column on any other weekday is suspect, as is one that goes back in time or repeats a date.
 * `byDate` holds the dates the header reads, to keep a suggestion off a date already there.
 */
function findColumnIssues(
  columns: readonly SeasonColumn[],
  year: number,
  byDate: ReadonlyMap<string, string>
): ColumnIssue[] {
  const holidays = new Set(belgianHolidays(year).map((h) => h.iso));
  const reasons = new Map<number, Set<ColumnIssueReason>>();
  const flag = (index: number, reason: ColumnIssueReason): void => {
    if (!reasons.has(index)) reasons.set(index, new Set());
    reasons.get(index)!.add(reason);
  };

  const seenAt = new Map<string, number>();
  columns.forEach((col, i) => {
    const dow = dayOfWeek(col.isoDate);
    if (dow !== 0 && dow !== 6 && !holidays.has(col.isoDate)) flag(i, 'weekday');
    const first = seenAt.get(col.isoDate);
    if (first !== undefined) {
      flag(i, 'duplicate');
      flag(first, 'duplicate');
    } else {
      seenAt.set(col.isoDate, i);
    }
    if (i > 0 && col.isoDate < columns[i - 1].isoDate) {
      // The column that broke the order is the one that does not fit its neighbours.
      const culprit = i < 2 || columns[i - 2].isoDate <= col.isoDate ? i - 1 : i;
      flag(culprit, 'out-of-order');
    }
  });

  return Array.from(reasons.entries())
    .sort(([a], [b]) => a - b)
    .map(([index, set]) => {
      const col = columns[index];
      const issue: ColumnIssue = { label: col.label, reasons: Array.from(set) };
      // A flagged column right after a Saturday column is most likely that weekend's Sunday.
      const previous = columns[index - 1];
      if (previous && dayOfWeek(previous.isoDate) === 6) {
        const next = new Date(`${previous.isoDate}T00:00:00Z`);
        next.setUTCDate(next.getUTCDate() + 1);
        const nextIso = next.toISOString().slice(0, 10);
        if (nextIso !== col.isoDate && !byDate.has(nextIso)) issue.suggestion = labelOf(nextIso);
      }
      return issue;
    });
}

/** A sheet with this share of weekday columns (not holidays) was typed for another year's calendar. */
const WEEKDAY_SHARE_LIMIT = 0.25;

/** The year of the title line, before the date header: `SORTIES SAISONS 2023,,,` → 2023. */
function declaredYearOf(lines: readonly string[], headerAt: number): number | null {
  for (const line of lines.slice(0, headerAt)) {
    const match = /(?:^|\D)(20\d{2})(?:\D|$)/.exec(line);
    if (match) return Number(match[1]);
  }
  return null;
}

/** Why this sheet cannot be loaded as `year`, or null. Pure: the same rule for the admin screen and the script. */
function findYearProblem(
  year: number,
  declaredYear: number | null,
  columns: readonly SeasonColumn[],
  columnIssues: readonly ColumnIssue[]
): string | null {
  if (declaredYear !== null && declaredYear !== year) {
    return `Ce tableau est celui de la saison ${declaredYear}, pas ${year} : le charger en ${year} écrirait de fausses sorties.`;
  }
  const weekdays = columnIssues.filter((c) => c.reasons.includes('weekday')).length;
  if (columns.length > 0 && weekdays / columns.length >= WEEKDAY_SHARE_LIMIT) {
    return `${weekdays} colonnes sur ${columns.length} tombent un jour de semaine non férié en ${year} : ce tableau est celui d'une autre saison.`;
  }
  return null;
}

/** Parses the workbook export of one season. Throws when no header row of dates is found. */
export function parseSeasonSheet(
  csv: string,
  year: number,
  options: ParseSeasonOptions = {}
): ParsedSeasonSheet {
  const warnings: string[] = [];
  const fixes = options.headerFixes ?? {};
  const lines = csv.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const delimiter = detectDelimiter(csv);

  const headerAt = lines.findIndex(
    (line) => splitCsvLine(line, delimiter).filter((cell) => DATE_LABEL.test(cell)).length >= 10
  );
  if (headerAt === -1) throw new Error('No header row of DD/MM dates found in the CSV.');

  const header = splitCsvLine(lines[headerAt], delimiter);
  const columns: SeasonColumn[] = [];
  const seen = new Map<string, string>();
  header.forEach((cell, index) => {
    if (!DATE_LABEL.test(cell)) return;
    const label = cell;
    const wanted = fixes[label] ?? label;
    const isoDate = isoOf(wanted, year);
    if (!isoDate) {
      warnings.push(`Header « ${label} » is not a valid date in ${year}: column ignored.`);
      return;
    }
    const clash = seen.get(isoDate);
    if (clash) {
      warnings.push(`Header « ${label} » and « ${clash} » are both ${isoDate}: fix one of them.`);
    }
    seen.set(isoDate, label);
    columns.push({ label, isoDate, index });
  });

  // Dates must climb: a column that goes back in time is a typo to fix with `headerFixes`.
  columns.forEach((col, i) => {
    if (i > 0 && col.isoDate < columns[i - 1].isoDate) {
      warnings.push(
        `Column « ${col.label} » (${col.isoDate}) comes after « ${columns[i - 1].label} » (${columns[i - 1].isoDate}): header typo?`
      );
    }
  });

  const columnIssues = findColumnIssues(columns, year, seen);

  const rows: SeasonRow[] = [];
  for (const line of lines.slice(headerAt + 1)) {
    const cells = splitCsvLine(line, delimiter);
    const rawName = cells[0] ?? '';
    if (/^participation/i.test(rawName)) break;
    if (!rawName) continue;
    const sheetTotal = Number(cells[1]);
    if (cells[1] === '' || Number.isNaN(sheetTotal)) continue;

    const rides: SeasonRow['rides'] = [];
    for (const col of columns) {
      const value = cells[col.index] ?? '';
      if (value === '') continue;
      if (value === '1' || value === '2' || value === '3') {
        rides.push({ isoDate: col.isoDate, code: value });
      } else if (value !== '0') {
        warnings.push(`${rawName}: unexpected cell « ${value} » on ${col.label}: ignored.`);
      }
    }

    const { lastName, firstName } = splitSheetName(rawName);
    rows.push({ rawName, lastName, firstName, sheetTotal, rides });
  }

  rows.forEach((row) => {
    const computed = calculateMemberCarres(row.rides.map((r) => r.isoDate), year).carres;
    if (computed !== row.sheetTotal) {
      warnings.push(
        `${row.rawName}: the sheet says ∑ ${row.sheetTotal}, the Carré Vert rule (1 per weekend, 1 per weekday) gives ${computed}.`
      );
    }
  });

  const declaredYear = declaredYearOf(lines, headerAt);
  const yearProblem = findYearProblem(year, declaredYear, columns, columnIssues);
  if (yearProblem) warnings.unshift(yearProblem);

  return { year, columns, columnIssues, rows, warnings, declaredYear, yearProblem };
}

/** Lower case, no accents, no spaces or hyphens: `Van Wynsberghe` → `vanwynsberghe`. */
export function nameKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Finds the leaderboard entry of a sheet row. The app stores `First Last`; the sheet `Last First`,
 * and a compound surname (`Van Belle`) may be written `Vanbelle` on one side. Tries both word
 * orders of the entry's name. Returns null when no entry, or more than one, fits.
 */
export function matchLeaderboardEntry<T extends { name: string }>(
  entries: readonly T[],
  row: Pick<SeasonRow, 'lastName' | 'firstName'>
): T | null {
  const wantedLast = nameKey(row.lastName);
  const wantedFirst = nameKey(row.firstName);
  if (!wantedLast || !wantedFirst) return null;

  const found = entries.filter((entry) => {
    const words = entry.name.trim().split(/\s+/).filter(Boolean);
    if (words.length < 2) return false;
    // `First Last…`: first word is the first name.
    const firstLast = nameKey(words[0]) === wantedFirst && nameKey(words.slice(1).join('')) === wantedLast;
    // `Last… First`: last word is the first name.
    const lastFirst =
      nameKey(words[words.length - 1]) === wantedFirst && nameKey(words.slice(0, -1).join('')) === wantedLast;
    return firstLast || lastFirst;
  });
  return found.length === 1 ? found[0] : null;
}

/** The distinct rides of a season sheet (a date at least one member attended), sorted. */
export function seasonRideDates(sheet: ParsedSeasonSheet): string[] {
  const dates = new Set<string>();
  sheet.rows.forEach((row) => row.rides.forEach((r) => dates.add(r.isoDate)));
  return Array.from(dates).sort();
}
