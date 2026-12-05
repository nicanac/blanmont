/**
 * Linking a gallery album to a calendar ride (`eventId`) and/or a catalogue trace (`traceId`):
 * the options the album wizard offers and how the gallery API reads the two fields. A linked album
 * shows on the route sheet of the trace and of every trace of the ride (app/lib/trace-links).
 *
 * Client-safe: no server imports.
 */
import type { CalendarEvent, Trace } from '../types';
import { rideTraces } from './ride-traces';

/** A calendar ride as the album wizard lists it. */
export interface AlbumRideOption {
  id: string;
  isoDate: string;
  location: string;
  group: string;
  /** Catalogue traces the ride follows: the album shows on their route sheets. */
  traceIds: string[];
}

/** A catalogue trace as the album wizard lists it. */
export interface AlbumTraceOption {
  id: string;
  name: string;
  /** Kilometres, rounded (0 when unknown). */
  distance: number;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The rides an album can be linked to: those already ridden (up to `todayIso`, YYYY-MM-DD),
 * latest first, since an album follows a ride.
 */
export function albumRideOptions(events: readonly CalendarEvent[], todayIso: string): AlbumRideOption[] {
  return events
    .filter((e) => e?.id && /^\d{4}-\d{2}-\d{2}/.test(text(e.isoDate)) && text(e.isoDate).slice(0, 10) <= todayIso)
    .map((e) => ({
      id: e.id,
      isoDate: text(e.isoDate).slice(0, 10),
      location: text(e.location),
      group: text(e.group),
      traceIds: [...new Set(rideTraces(e).flatMap((t) => (t.traceId ? [t.traceId] : [])))],
    }))
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate) || a.location.localeCompare(b.location, 'fr'));
}

/** The traces an album can be linked to, sorted by name; `displayName` cleans the stored name. */
export function albumTraceOptions(
  traces: readonly Pick<Trace, 'id' | 'name' | 'distance'>[],
  displayName: (name: string) => string = (name) => text(name) || 'Parcours sans nom'
): AlbumTraceOption[] {
  return traces
    .filter((t) => t?.id)
    .map((t) => ({ id: t.id, name: displayName(t.name), distance: Math.round(Number(t.distance) || 0) }))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}

/** An RTDB record id sent by the admin (no '/', '.', '#', '$', '[' or ']'). */
const RECORD_ID = /^[\w-]{1,128}$/;

export type AlbumLinkField = 'eventId' | 'traceId';

/**
 * What the gallery API stores for one link field:
 * - `undefined` (field not sent): `{ ok: true }` without value, the stored link is kept;
 * - `''` or `null`: `value: null`, the link is removed (an RTDB update drops a null key);
 * - a record id: `value: <id>`;
 * - anything else: an error for the admin.
 */
export function readAlbumLink(
  raw: unknown,
  field: AlbumLinkField
): { ok: true; value?: string | null } | { ok: false; error: string } {
  if (raw === undefined) return { ok: true };
  if (raw === null || raw === '') return { ok: true, value: null };
  if (typeof raw === 'string' && RECORD_ID.test(raw.trim())) return { ok: true, value: raw.trim() };
  return {
    ok: false,
    error: field === 'eventId' ? 'Identifiant de sortie invalide.' : 'Identifiant de parcours invalide.',
  };
}
