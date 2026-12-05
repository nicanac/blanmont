'use server';

import { z } from 'zod';
import type { CalendarEvent } from '@/app/types';
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { revalidateCalendarPages } from '@/app/lib/revalidate-calendar';
import {
  buildTemplates,
  isIsoDate,
  periodError,
  planSeed,
  type RideTemplate,
} from '@/app/lib/season-prefill';

/** One ride proposed by the prefill, editable in the preview before it is saved. */
export interface PrefillRide extends RideTemplate {
  isoDate: string;
}

export interface PrefillPreviewResult {
  success: boolean;
  message: string;
  /** Rides of the reference period that served as the model. */
  referenceCount?: number;
  /** The model of each weekday (most common value of the reference rides). */
  saturday?: RideTemplate;
  sunday?: RideTemplate;
  rides?: PrefillRide[];
  /** Dates not proposed because a ride already exists on them. */
  skipped?: string[];
}

export interface PrefillPeriodsInput {
  from: string;
  to: string;
  refFrom: string;
  refTo: string;
}

async function readCalendarEvents(): Promise<CalendarEvent[]> {
  const snapshot = await getAdminDatabase().ref('calendar-events').once('value');
  return Object.values((snapshot.val() ?? {}) as Record<string, CalendarEvent>);
}

/**
 * Step 1: builds the Saturday and Sunday models from the reference period and proposes a ride on
 * every Saturday and Sunday of the period to fill that has none yet. Writes nothing.
 */
export async function previewPrefillAction(input: PrefillPeriodsInput): Promise<PrefillPreviewResult> {
  await requireSectionAccess('events');

  const error =
    periodError('Période à préremplir', input?.from, input?.to) ??
    periodError('Période de référence', input?.refFrom, input?.refTo);
  if (error) return { success: false, message: error };

  try {
    const events = await readCalendarEvents();
    const reference = events.filter((e) => e.isoDate >= input.refFrom && e.isoDate <= input.refTo);
    const templates = buildTemplates(events, input.refFrom, input.refTo);
    if (!templates.has(6) || !templates.has(0)) {
      return {
        success: false,
        message: `La période de référence (${reference.length} sortie${reference.length > 1 ? 's' : ''}) doit contenir au moins un samedi et un dimanche.`,
      };
    }

    const plan = planSeed(
      templates,
      events.map((e) => e.isoDate),
      input.from,
      input.to
    );
    if (plan.create.length === 0) {
      return {
        success: false,
        message: 'Chaque samedi et dimanche de cette période a déjà une sortie : rien à préremplir.',
        skipped: plan.skipped,
      };
    }

    return {
      success: true,
      message: `${plan.create.length} sortie${plan.create.length > 1 ? 's' : ''} proposée${plan.create.length > 1 ? 's' : ''}.`,
      referenceCount: reference.length,
      saturday: templates.get(6),
      sunday: templates.get(0),
      rides: plan.create,
      skipped: plan.skipped,
    };
  } catch (error: unknown) {
    console.error('Error previewing calendar prefill:', error);
    return {
      success: false,
      message: 'Erreur lors de la lecture du calendrier : ' + (error instanceof Error ? error.message : String(error)),
    };
  }
}

const text = (max: number): z.ZodString => z.string().trim().max(max);

const PrefillRideSchema = z.object({
  isoDate: z.string().refine(isIsoDate, 'Date invalide'),
  departure: text(40),
  location: text(120),
  address: text(160),
  distances: text(60),
  group: text(60),
  remarks: text(500),
  alternative: text(300),
});

const SavePrefillSchema = z.array(PrefillRideSchema).min(1).max(200);

export interface PrefillSaveResult {
  success: boolean;
  message: string;
  created?: number;
  /** Dates left alone because a ride was added there since the preview. */
  skipped?: string[];
}

/**
 * Step 2: saves the checked rides, same shape as `POST /api/admin/events`. The calendar is read
 * again first: a date that got a ride since the preview is skipped, never overwritten.
 */
export async function savePrefillAction(rides: PrefillRide[]): Promise<PrefillSaveResult> {
  await requireSectionAccess('events');

  const parsed = SavePrefillSchema.safeParse(rides);
  if (!parsed.success) {
    return { success: false, message: 'Aucune sortie valide à enregistrer (200 au plus, avec une date valide).' };
  }

  try {
    const taken = new Set((await readCalendarEvents()).map((e) => e.isoDate));
    const seen = new Set<string>();
    const skipped: string[] = [];
    const toCreate = parsed.data.filter((ride) => {
      // One ride per date, whether it comes from the calendar or twice from the preview.
      if (taken.has(ride.isoDate) || seen.has(ride.isoDate)) {
        skipped.push(ride.isoDate);
        return false;
      }
      seen.add(ride.isoDate);
      return true;
    });
    if (toCreate.length === 0) {
      return { success: false, message: 'Toutes ces dates ont déjà une sortie : rien n’a été enregistré.', skipped };
    }

    const eventsRef = getAdminDatabase().ref('calendar-events');
    const createdAt = new Date().toISOString();
    for (const ride of toCreate) {
      await eventsRef.push().set({
        isoDate: ride.isoDate,
        location: ride.location,
        distances: ride.distances,
        departure: ride.departure,
        address: ride.address,
        remarks: ride.remarks,
        alternative: ride.alternative,
        group: ride.group || 'Blanmont',
        gpxUrl: '',
        createdAt,
      });
    }
    revalidateCalendarPages();

    return {
      success: true,
      message: `${toCreate.length} sortie${toCreate.length > 1 ? 's' : ''} ajoutée${toCreate.length > 1 ? 's' : ''} au calendrier.`,
      created: toCreate.length,
      skipped,
    };
  } catch (error: unknown) {
    console.error('Error saving calendar prefill:', error);
    return {
      success: false,
      message: 'Erreur lors de l’enregistrement : ' + (error instanceof Error ? error.message : String(error)),
    };
  }
}
