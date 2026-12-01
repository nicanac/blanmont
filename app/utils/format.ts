/**
 * French (Belgium) number formatting for everything the club reads: decimal comma,
 * narrow no-break space between thousands, an en dash in ranges.
 */

const formatters = new Map<number, Intl.NumberFormat>();

function formatter(maxFractionDigits: number): Intl.NumberFormat {
  let fmt = formatters.get(maxFractionDigits);
  if (!fmt) {
    fmt = new Intl.NumberFormat('fr-BE', { maximumFractionDigits: maxFractionDigits });
    formatters.set(maxFractionDigits, fmt);
  }
  return fmt;
}

/** "72,4", "1 209" (narrow no-break space), "148,7" from 148.6574. */
export function formatNumber(value: number, maxFractionDigits = 0): string {
  return formatter(maxFractionDigits).format(value);
}

/** A positive measured value, or null when it is missing, zero or not a number. */
export function measured(value: number | string | null | undefined): number | null {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : null;
}

/** Distance value in km, one decimal at most ("72,4"), or null when unknown. */
export function formatKm(km: number | string | null | undefined): string | null {
  const n = measured(km);
  return n === null ? null : formatNumber(n, 1);
}

/** Elevation gain in metres, whole metres ("1 209"), or null when unknown. */
export function formatMeters(m: number | string | null | undefined): string | null {
  const n = measured(m);
  return n === null ? null : formatNumber(Math.round(n), 0);
}

/** "10–321" with an en dash; a single value when both ends round to the same figure. */
export function formatRange(min: number, max: number, maxFractionDigits = 0): string {
  const a = formatNumber(min, maxFractionDigits);
  const b = formatNumber(max, maxFractionDigits);
  return a === b ? a : `${a}–${b}`;
}

// ---------------------------------------------------------------------------
// Dates, money, plurals and ride distances (fr-BE, Europe/Brussels)
// One helper per shape so every admin list prints the same thing.
// ---------------------------------------------------------------------------

const BRUSSELS = 'Europe/Brussels';
const DAY_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T/;

const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function dateFormatter(key: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let fmt = dateFormatters.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('fr-BE', { timeZone: BRUSSELS, ...options });
    dateFormatters.set(key, fmt);
  }
  return fmt;
}

/** A bare YYYY-MM-DD day is read at noon UTC so no timezone moves it; a timestamp is read as is. */
function toDate(value: string | number | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  // Free text ("Semaine 3") must stay invalid: Date would read it as a day in 2001.
  if (typeof value === 'string' && !DAY_ONLY.test(value) && !ISO_TIMESTAMP.test(value)) return null;
  const date =
    typeof value === 'string' && DAY_ONLY.test(value) ? new Date(`${value}T12:00:00Z`) : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "20 nov. 2026": the one date shape for admin lists. Empty string when the date is missing or invalid. */
export function formatDateShort(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  return date ? dateFormatter('short', { day: 'numeric', month: 'short', year: 'numeric' }).format(date) : '';
}

/** "sam. 28 nov. 2026": same shape as the public pages. */
export function formatDateWeekday(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  return date
    ? dateFormatter('weekday', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(date)
    : '';
}

/** "samedi 28 novembre": how a ride day reads, no year. */
export function formatRideDay(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  return date ? dateFormatter('ride', { weekday: 'long', day: 'numeric', month: 'long' }).format(date) : '';
}

/** "20 nov. 2026, 14:05": a timestamp with its hour. */
export function formatDateTimeShort(value: string | number | Date | null | undefined): string {
  const date = toDate(value);
  return date
    ? dateFormatter('datetime', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date)
    : '';
}

const euroFormatter = new Intl.NumberFormat('fr-BE', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** "83,00 €" (decimal comma, no-break space before the sign). */
export function formatEuro(value: number): string {
  return euroFormatter.format(value);
}

/** Euro cents to "83,00 €". */
export function formatCents(cents: number): string {
  return formatEuro(cents / 100);
}

/** "1 pièce", "2 pièces": zero and one take the singular, as in French. */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${formatNumber(count)} ${Math.abs(count) < 2 ? singular : plural}`;
}

/**
 * A ride's announced distances as stored ("75-95", "65-85-105", "70 km / 95 km") printed with an en dash
 * and its unit: "75–95 km". Null when nothing is announced.
 */
export function formatDistances(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const dashed = trimmed.replace(/(\d)\s*-\s*(?=\d)/g, '$1–');
  // A no-break space keeps the figure and its unit on one line.
  return /km/i.test(dashed) ? dashed.replace(/(\d)\s+km\b/gi, '$1\u00a0km') : `${dashed}\u00a0km`;
}

/** A ratio such as "1,16 ×": fr-BE decimal comma, a no-break space and the multiplication sign. */
export function formatMultiple(value: number, maxFractionDigits = 2): string {
  return `${formatNumber(value, maxFractionDigits)} ×`;
}

/** An average rating out of 5 with a decimal comma: "4,5". Callers append "/5" or " sur 5". */
export function formatRating(value: number): string {
  return formatNumber(value, 1);
}

/**
 * French typography for a displayed title: a no-break space before « : ; ? ! % » and inside « … »,
 * so a line never starts with its punctuation. Only a space before the sign is replaced, so
 * "https://" and "12:30" are left alone.
 */
export function frenchTypography(text: string): string {
  return text
    .replace(/[ \t]+([:;?!%»])/g, '\u00a0$1')
    .replace(/(«)[ \t]+/g, '$1\u00a0');
}

/** A trace label: formatted as distances when it is only numbers ("75-95"), left alone when it is a name ("GR1"). */
export function formatDistanceLabel(label: string | null | undefined): string | null {
  const trimmed = label?.trim();
  if (!trimmed) return null;
  return /^[\d\s\-–/,.]+$/.test(trimmed) ? formatDistances(trimmed) : trimmed;
}

const SLASH_DATE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

/**
 * Date of unknown shape ("4/4/2026" display strings stored by the importers, "2026-11-28" days,
 * ISO timestamps) printed as "4 avr. 2026". Anything else comes back unchanged.
 */
export function formatLooseDate(value: string | null | undefined): string {
  const raw = value?.trim();
  if (!raw) return '';
  const slash = SLASH_DATE.exec(raw);
  if (slash) {
    const [, day, month, year] = slash;
    return formatDateShort(`${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`) || raw;
  }
  return formatDateShort(raw) || raw;
}

const EMOJI = /[\p{Extended_Pictographic}‍️]/gu;

/** On-screen copy carries no emoji: strips pictographs (and the leftover space) from a stored answer or label. */
export function withoutEmoji(text: string): string {
  return text.replace(EMOJI, '').replace(/\s{2,}/g, ' ').trim();
}

/** "83,00 €": a shop price. Same output as formatEuro; kept as the name the public shop and checkout use. */
export function formatPriceEur(value: number): string {
  return formatEuro(value);
}
