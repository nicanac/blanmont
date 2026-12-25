/**
 * The club's next scheduled ride, from the calendar events. Client-safe: no server imports.
 */
import type { CalendarEvent, RideTrace } from '../types';
import { standingDeparture } from './weekendSchedule';

export interface ScheduledRideInfo {
  isoDate: string;
  dateFormatted: string;
  location: string;
  departure: string;
  distances?: string;
  address?: string;
  remarks?: string;
  gpxUrl?: string;
  /** Group or distance of `gpxUrl` when the ride has several traces. */
  traceLabel?: string;
  /** The ride's other traces (app/lib/ride-traces). */
  extraTraces?: RideTrace[];
  group?: string;
  isCustomEvent: boolean;
}

/**
 * Calculates the next upcoming scheduled ride (prioritizing the next Saturday/Sunday).
 */
export function getNextScheduledRide(events: CalendarEvent[]): ScheduledRideInfo {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const todayIso = `${y}-${m}-${d}`;

  const currentDay = now.getDay(); // 0 = Sun, 1 = Mon, ..., 6 = Sat
  const daysUntilSaturday = (6 - currentDay + 7) % 7;
  const nextSaturdayDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysUntilSaturday
  );
  const nextSatIso = `${nextSaturdayDate.getFullYear()}-${String(nextSaturdayDate.getMonth() + 1).padStart(2, '0')}-${String(nextSaturdayDate.getDate()).padStart(2, '0')}`;

  const nextSundayDate = new Date(
    nextSaturdayDate.getFullYear(),
    nextSaturdayDate.getMonth(),
    nextSaturdayDate.getDate() + 1
  );
  const nextSunIso = `${nextSundayDate.getFullYear()}-${String(nextSundayDate.getMonth() + 1).padStart(2, '0')}-${String(nextSundayDate.getDate()).padStart(2, '0')}`;

  // Helper to format ISO date to readable French (e.g., "Samedi 29 août")
  const formatFrenchDate = (iso: string): string => {
    const [yr, mo, dy] = iso.split('-');
    const dateObj = new Date(Number(yr), Number(mo) - 1, Number(dy));
    const formatted = dateObj.toLocaleDateString('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });
    return formatted.charAt(0).toUpperCase() + formatted.slice(1);
  };

  const formatDistances = (dist?: string): string | undefined => {
    if (!dist) return undefined;
    return dist.toLowerCase().includes('km') ? dist : `${dist} km`;
  };

  // 1. Exact match on next Saturday
  const satEvent = events.find((e) => e.isoDate === nextSatIso);
  if (satEvent) {
    return {
      isoDate: satEvent.isoDate,
      dateFormatted: formatFrenchDate(satEvent.isoDate),
      location: satEvent.location || 'Place de Blanmont',
      departure: satEvent.departure || standingDeparture(satEvent.isoDate),
      distances: formatDistances(satEvent.distances),
      address: satEvent.address,
      remarks: satEvent.remarks,
      gpxUrl: satEvent.gpxUrl,
      traceLabel: satEvent.traceLabel,
      extraTraces: satEvent.extraTraces,
      group: satEvent.group,
      isCustomEvent: true,
    };
  }

  // 2. Exact match on next Sunday (if no Saturday event)
  const sunEvent = events.find((e) => e.isoDate === nextSunIso);
  if (sunEvent) {
    return {
      isoDate: sunEvent.isoDate,
      dateFormatted: formatFrenchDate(sunEvent.isoDate),
      location: sunEvent.location || 'Place de Blanmont',
      departure: sunEvent.departure || standingDeparture(sunEvent.isoDate),
      distances: formatDistances(sunEvent.distances),
      address: sunEvent.address,
      remarks: sunEvent.remarks,
      gpxUrl: sunEvent.gpxUrl,
      traceLabel: sunEvent.traceLabel,
      extraTraces: sunEvent.extraTraces,
      group: sunEvent.group,
      isCustomEvent: true,
    };
  }

  // 3. Closest future event >= today
  const futureEvents = events
    .filter((e) => e.isoDate >= todayIso)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate));
  if (futureEvents.length > 0) {
    const nextEvent = futureEvents[0];
    return {
      isoDate: nextEvent.isoDate,
      dateFormatted: formatFrenchDate(nextEvent.isoDate),
      location: nextEvent.location || 'Place de Blanmont',
      departure: nextEvent.departure || standingDeparture(nextEvent.isoDate),
      distances: formatDistances(nextEvent.distances),
      address: nextEvent.address,
      remarks: nextEvent.remarks,
      gpxUrl: nextEvent.gpxUrl,
      traceLabel: nextEvent.traceLabel,
      extraTraces: nextEvent.extraTraces,
      group: nextEvent.group,
      isCustomEvent: true,
    };
  }

  // 4. Default weekly club ride at Blanmont
  return {
    isoDate: nextSatIso,
    dateFormatted: formatFrenchDate(nextSatIso),
    location: 'Place de Blanmont (Chastre)',
    departure: standingDeparture(nextSatIso),
    distances: 'Groupes A, B, C, VTT & Gravel',
    isCustomEvent: false,
  };
}
