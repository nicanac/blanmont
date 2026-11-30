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

/** "83,00 €": a price in euros, fr-BE decimal comma, two decimals, no-break space before the sign. */
export function formatPriceEur(value: number): string {
  const amount = new Intl.NumberFormat('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
  return `${amount} €`;
}
