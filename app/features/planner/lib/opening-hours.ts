/**
 * Reads the everyday part of OpenStreetMap `opening_hours` ("Mo-Fr 07:00-18:00; Sa 08:00-12:00;
 * Su off"), enough to know whether a bakery is open when the group rides by. Anything richer
 * (months, sunrise, week numbers) answers null, « unknown », never a guess.
 */
const DAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const DAY = '(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)';
const RULE = new RegExp(`^(${DAY}(?:\\s*-\\s*${DAY})?(?:\\s*,\\s*${DAY}(?:\\s*-\\s*${DAY})?)*)?\\s*:?\\s*(.*)$`);
const RANGE = /^(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\+?$/;

/** Whether a day selector ("Mo-Fr,Su") covers `weekday` (0 = Sunday). Holidays (PH, SH) never match. */
function covers(selector: string, weekday: number): boolean {
  return selector.split(',').some((part) => {
    const [a, b] = part.split('-').map((s) => DAYS.indexOf(s.trim()));
    if (a < 0) return false;
    if (b === undefined) return a === weekday;
    if (b < 0) return false;
    return a <= b ? weekday >= a && weekday <= b : weekday >= a || weekday <= b;
  });
}

/** Open on `weekday` (0 = Sunday) at `minute` of the day? Null when the hours are absent or not understood. */
export function isOpenAt(hours: string | null | undefined, weekday: number, minute: number): boolean | null {
  const text = hours?.trim();
  if (!text) return null;
  if (text === '24/7') return true;
  let open = false;
  for (const raw of text.split(';')) {
    const rule = raw.trim();
    if (!rule) continue;
    const [, days, times] = RULE.exec(rule) ?? [];
    if (times === undefined) return null;
    let openNow = false;
    if (!/^(off|closed)$/i.test(times)) {
      for (const range of times.split(',')) {
        const m = RANGE.exec(range.trim());
        if (!m) return null;
        const from = Number(m[1]) * 60 + Number(m[2]);
        const to = Number(m[3]) * 60 + Number(m[4]);
        // Past midnight ("18:00-02:00"): open until the end of this day.
        if (minute >= from && (minute < to || to <= from)) openNow = true;
      }
    }
    // A later rule replaces the earlier ones for the days it names.
    if (!days || covers(days, weekday)) open = openNow;
  }
  return open;
}
