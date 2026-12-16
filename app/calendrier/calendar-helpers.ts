import type { CalendarEvent } from '../types';
import { parseDateInfo } from '../lib/carreVert';

/**
 * Pure helpers of the /calendrier view: month and weekday names, the month grid cells and
 * the season-wide search. No React, so the toolbar, the grid and the search share them.
 */

export const MONTH_NAMES = [
  'Janvier',
  'Février',
  'Mars',
  'Avril',
  'Mai',
  'Juin',
  'Juillet',
  'Août',
  'Septembre',
  'Octobre',
  'Novembre',
  'Décembre',
];

export const WEEKDAY_NAMES = [
  { short: 'Lun', full: 'Lundi' },
  { short: 'Mar', full: 'Mardi' },
  { short: 'Mer', full: 'Mercredi' },
  { short: 'Jeu', full: 'Jeudi' },
  { short: 'Ven', full: 'Vendredi' },
  { short: 'Sam', full: 'Samedi', isWeekend: true },
  { short: 'Dim', full: 'Dimanche', isWeekend: true },
];

export type ViewMode = 'grid' | 'agenda';
export type FilterType = 'all' | 'saturday' | 'sunday' | 'gpx';

export function getDaysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

export function getFirstDayOfMonth(year: number, month: number): number {
  const day = new Date(year, month, 1).getDay();
  // Monday start: Sun(0) -> 6, Mon(1) -> 0
  return day === 0 ? 6 : day - 1;
}

export const normalizeText = (str: string): string =>
  str
    ? str
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .toLowerCase()
        .trim()
    : '';

/** Local `YYYY-MM-DD` of a date. */
export function localIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Does a ride match a normalized search query? Place, address, remarks, distances, shortcut,
 * group, ISO date or the French month name, accents ignored.
 */
export function eventMatchesQuery(e: CalendarEvent, query: string): boolean {
  const dateInfo = parseDateInfo(e.isoDate);
  const monthName = dateInfo ? normalizeText(MONTH_NAMES[dateInfo.month - 1] || '') : '';
  return (
    normalizeText(e.location || '').includes(query) ||
    normalizeText(e.address || '').includes(query) ||
    normalizeText(e.remarks || '').includes(query) ||
    normalizeText(e.distances || '').includes(query) ||
    normalizeText(e.alternative || '').includes(query) ||
    normalizeText(e.group || '').includes(query) ||
    (e.isoDate || '').toLowerCase().includes(query) ||
    monthName.includes(query)
  );
}

export interface MonthCell {
  day: number;
  currentMonth: boolean;
  dateStr: string;
  isWeekend: boolean;
}

/** The 35 or 42 cells of a Monday-first month grid, padded with the neighbouring months. */
export function monthCells(year: number, month: number): MonthCell[] {
  const daysInMonth = getDaysInMonth(year, month);
  const firstDayOfWeek = getFirstDayOfMonth(year, month);
  const daysInPrevMonth = getDaysInMonth(year, month - 1);

  const prevMonthPadding = Array.from({ length: firstDayOfWeek }, (_, i) => {
    const day = daysInPrevMonth - firstDayOfWeek + i + 1;
    return { day, currentMonth: false, dateStr: localIso(new Date(year, month - 1, day)), isWeekend: false };
  });

  const currentMonthDays = Array.from({ length: daysInMonth }, (_, i) => {
    const day = i + 1;
    const dayOfWeek = new Date(year, month, day).getDay(); // 0 = Sun, 6 = Sat
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    return { day, currentMonth: true, dateStr, isWeekend: dayOfWeek === 0 || dayOfWeek === 6 };
  });

  const totalSlotsNeeded = prevMonthPadding.length + currentMonthDays.length > 35 ? 42 : 35;
  const remainingSlots = totalSlotsNeeded - (prevMonthPadding.length + currentMonthDays.length);
  const nextMonthPadding = Array.from({ length: remainingSlots }, (_, i) => {
    const day = i + 1;
    return { day, currentMonth: false, dateStr: localIso(new Date(year, month + 1, day)), isWeekend: false };
  });

  return [...prevMonthPadding, ...currentMonthDays, ...nextMonthPadding];
}

/** Category filter of the toolbar chips. */
export function passesFilter(e: CalendarEvent, filterType: FilterType, hasTrace: (e: CalendarEvent) => boolean): boolean {
  const dateInfo = parseDateInfo(e.isoDate);
  if (filterType === 'saturday') return Boolean(dateInfo && dateInfo.dayOfWeek === 6);
  if (filterType === 'sunday') return Boolean(dateInfo && dateInfo.dayOfWeek === 0);
  if (filterType === 'gpx') return hasTrace(e);
  return true;
}

/** Rides of one calendar year (`isoDate` starting with `YYYY-`): the season count of the header (#565). */
export function ridesInYear(events: ReadonlyArray<Pick<CalendarEvent, 'isoDate'>>, year: number): number {
  const prefix = `${year}-`;
  return events.filter((e) => e.isoDate?.startsWith(prefix)).length;
}
