'use server';

import { CalendarEvent } from '@/app/types';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { revalidateCalendarPages } from '@/app/lib/revalidate-calendar';
import { parseCalendarPages, readPdfTextItems } from '@/app/lib/calendar-pdf';
import { linkRideToCatalog, validateManualRideTraceUrl } from '@/app/lib/event-trace-catalog';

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
    const events = parseCalendarPages(await readPdfTextItems(new Uint8Array(await file.arrayBuffer())));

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
    console.error('Error parsing PDF preview:', error);
    const msg = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      message: 'Erreur lors de l’extraction du PDF: ' + msg,
    };
  }
}

/**
 * Step 2: Saves the confirmed and edited list of events into Firebase Realtime Database.
 * With `replaceDates`, the rides still to come on the imported dates that the import does not
 * overwrite (a prefilled season, an earlier version of the programme) are deleted after the save.
 */
export async function saveImportedEventsAction(
  events: CalendarEvent[],
  options: { replaceDates?: boolean } = {}
): Promise<{ success: boolean; message: string; count?: number; removed?: number }> {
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

    let count = 0;
    const written = new Set<string>();
    for (const event of events) {
      if (!event.isoDate || !event.location) continue;

      const safeLoc = event.location.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12);
      const id = `${event.isoDate.replace(/-/g, '')}-${safeLoc || 'blanmont'}`;

      // A trace link read from the programme joins the club catalogue (#263).
      const linked = event.gpxUrl && !event.traceId ? await linkRideToCatalog(event) : null;
      await ref.child(id).set({
        ...event,
        ...(linked ? { traceId: linked.traceId, gpxUrl: linked.gpxUrl } : {}),
        id,
        createdAt: new Date().toISOString(),
      });
      written.add(id);
      count++;
    }

    let removed = 0;
    if (options.replaceDates === true && written.size > 0) {
      const dates = new Set(events.map((e) => e.isoDate));
      const today = new Date().toISOString().slice(0, 10);
      const existing = ((await ref.once('value')).val() ?? {}) as Record<string, CalendarEvent>;
      for (const [id, ride] of Object.entries(existing)) {
        // A past ride keeps its debrief, photos and attendance: only rides still to come are replaced.
        if (written.has(id) || !dates.has(ride.isoDate) || ride.isoDate < today) continue;
        await ref.child(id).remove();
        removed++;
      }
    }

    revalidateCalendarPages();

    return {
      success: true,
      message: `${count} événements importés et enregistrés avec succès !${
        removed > 0 ? ` ${removed} ancienne${removed > 1 ? 's' : ''} sortie${removed > 1 ? 's' : ''} remplacée${removed > 1 ? 's' : ''}.` : ''
      }`,
      count,
      removed,
    };
  } catch (error: unknown) {
    console.error('Error saving imported events:', error);
    const msg = error instanceof Error ? error.message : String(error);
    return {
      success: false,
      message: 'Erreur lors de l’enregistrement des événements: ' + msg,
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
