'use server';

import { CalendarEvent } from '@/app/types';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { revalidateCalendarPages } from '@/app/lib/revalidate-calendar';
import { PDFParse } from 'pdf-parse';
import { linkRideToCatalog, validateManualRideTraceUrl } from '@/app/lib/event-trace-catalog';

const MONTHS: { [key: string]: string } = {
  janvier: '01',
  février: '02',
  mars: '03',
  avril: '04',
  mai: '05',
  juin: '06',
  juillet: '07',
  août: '08',
  septembre: '09',
  octobre: '10',
  novembre: '11',
  décembre: '12',
};

export interface ParsePdfPreviewResult {
  success: boolean;
  message: string;
  events?: CalendarEvent[];
}

/**
 * Step 1: Extracts calendar events from PDF and returns them for admin preview/editing.
 */
export async function parsePdfForPreviewAction(formData: FormData): Promise<ParsePdfPreviewResult> {
  await requireSectionAccess('events');

  const file = formData.get('file') as File;
  if (!file) {
    return { success: false, message: 'Aucun fichier fourni.' };
  }

  try {
    // pdf-parse v2 API. It must stay in serverExternalPackages (next.config.ts): bundled, pdf.js cannot load
    // @napi-rs/canvas and fails with "DOMMatrix is not defined".
    const parser = new PDFParse({ data: new Uint8Array(await file.arrayBuffer()) });
    let text: string;
    try {
      text = (await parser.getText()).text;
    } finally {
      await parser.destroy();
    }

    const events = parsePdfText(text);

    if (events.length === 0) {
      return {
        success: false,
        message: 'Aucun événement détecté dans le PDF. Vérifiez le format du document.',
      };
    }

    return {
      success: true,
      message: `${events.length} événements détectés avec succès.`,
      events,
    };
  } catch (error: unknown) {
    // The parser's own message can name server paths or library internals: it stays in the log.
    console.error('Error parsing PDF preview:', error);
    return {
      success: false,
      message: 'Erreur lors de l’extraction du PDF. Vérifiez que le fichier est bien le programme du club et réessayez.',
    };
  }
}

/** Id of an imported ride: one per date and place, so importing the same programme again updates it. */
function importedRideId(event: Pick<CalendarEvent, 'isoDate' | 'location'>): string {
  const safeLoc = event.location.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
  return `${event.isoDate.replace(/-/g, '')}-${safeLoc || 'blanmont'}`;
}

export interface SaveImportResult {
  success: boolean;
  message: string;
  count?: number;
  /** Dates left alone because the calendar already has another ride there (#587). */
  skipped?: string[];
}

/**
 * Step 2: Saves the confirmed and edited list of events into Firebase Realtime Database.
 * The calendar is read first: a date that already holds a ride (added by hand or by the season
 * prefill) is skipped, never doubled (#587). Only the import's own ride of that date is updated.
 */
export async function saveImportedEventsAction(events: CalendarEvent[]): Promise<SaveImportResult> {
  await requireSectionAccess('events');

  if (!events || events.length === 0) {
    return { success: false, message: 'Aucun événement à enregistrer.' };
  }

  try {
    for (const event of events) {
      if (!event.isoDate || !event.location) continue;
      if (event.gpxUrl && !event.traceId) {
        const linkError = await validateManualRideTraceUrl(event.gpxUrl);
        if (linkError) {
          return {
            success: false,
            message: `${event.location} (${event.isoDate}) : ${linkError}`,
          };
        }
      }
    }

    const db = getAdminDatabase();
    const ref = db.ref('calendar-events');

    // Dates that hold a ride, with the ids of those rides.
    const existing = ((await ref.once('value')).val() ?? {}) as Record<string, CalendarEvent>;
    const idsByDate = new Map<string, Set<string>>();
    for (const [key, ride] of Object.entries(existing)) {
      if (!ride?.isoDate) continue;
      const ids = idsByDate.get(ride.isoDate) ?? new Set<string>();
      ids.add(key);
      idsByDate.set(ride.isoDate, ids);
    }

    let count = 0;
    const skipped: string[] = [];
    for (const event of events) {
      if (!event.isoDate || !event.location) continue;

      const id = importedRideId(event);
      const ridesThatDay = idsByDate.get(event.isoDate);
      if (ridesThatDay && !ridesThatDay.has(id)) {
        skipped.push(event.isoDate);
        continue;
      }

      // A trace link read from the programme joins the club catalogue (#263).
      const linked = event.gpxUrl && !event.traceId ? await linkRideToCatalog(event) : null;
      await ref.child(id).set({
        ...event,
        ...(linked ? { traceId: linked.traceId, gpxUrl: linked.gpxUrl } : {}),
        id,
        createdAt: new Date().toISOString(),
      });
      count++;
    }

    if (count > 0) revalidateCalendarPages();

    if (count === 0 && skipped.length > 0) {
      return {
        success: false,
        message: 'Toutes ces dates ont déjà une sortie au calendrier : rien n’a été importé.',
        count,
        skipped,
      };
    }

    return {
      success: true,
      message: `${count} événements importés et enregistrés avec succès !`,
      count,
      skipped,
    };
  } catch (error: unknown) {
    console.error('Error saving imported events:', error);
    return {
      success: false,
      message: 'Erreur lors de l’enregistrement des événements. Réessayez dans un instant.',
    };
  }
}

/**
 * Legacy direct import method (kept for backward compatibility if needed).
 */
export async function processPdf(formData: FormData) {
  const preview = await parsePdfForPreviewAction(formData);
  if (!preview.success || !preview.events) {
    return preview;
  }
  return await saveImportedEventsAction(preview.events);
}

function parsePdfText(text: string): CalendarEvent[] {
  const lines = text.split('\n');
  const events: CalendarEvent[] = [];

  const dateRegex =
    /^(Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche)\s*(\d{1,2})\s+(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\s+(20\d{2})(.*)$/i;

  let tempCounter = 1;

  for (const line of lines) {
    const match = line.match(dateRegex);
    if (match) {
      const dayNum = match[2].padStart(2, '0');
      const monthName = match[3].toLowerCase();
      const year = match[4];
      const rest = match[5];

      const monthNum = MONTHS[monthName];
      const isoDate = `${year}-${monthNum}-${dayNum}`;

      const workString = rest.trim();
      let location = '';
      let distances = '';
      let departure = '';
      let address = '';
      const remarks = '';

      const distMatch = workString.match(/(\d{2,3}(?:-\d{2,3})+)/);
      let distIndex = -1;

      if (distMatch) {
        distances = distMatch[1];
        distIndex = workString.indexOf(distances);
      }

      if (distIndex > 0) {
        const prefix = workString.substring(0, distIndex);
        if (prefix.startsWith('Club')) {
          location = 'Blanmont';
          const plain = prefix.replace(/^Club/, '').trim();
          if (plain) location = plain;
        } else {
          location = prefix.trim();
        }

        const suffix = workString.substring(distIndex + distances.length);
        const timeMatch = suffix.match(/(\d{1,2}h(?:\d{2})?)/);
        if (timeMatch) {
          departure = timeMatch[1];
          const timeIndex = suffix.indexOf(departure);
          address = suffix.substring(timeIndex + departure.length).trim();
          if (address.startsWith('FECHERE')) {
            address = 'Place de Féchère';
          }
        } else {
          address = suffix.trim();
        }
      } else {
        location = workString;
      }

      events.push({
        id: `temp-${tempCounter++}`,
        isoDate,
        location: location || 'Blanmont',
        distances: distances || '70-90',
        departure: departure || '8h30',
        address: address || 'Place de Blanmont',
        remarks: remarks || '',
        alternative: '',
        group: 'Blanmont',
        gpxUrl: '',
      });
    }
  }

  return events;
}
