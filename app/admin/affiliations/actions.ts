'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { recordActivity } from '@/app/lib/logging/activityLogger';
import {
  convertAffiliationRequest,
  deleteAffiliationRequest,
  saveAffiliationConfig,
  setAffiliationRequestStatus,
  updateAffiliationRequest,
  type ConvertedPerson,
} from '@/app/lib/firebase/affiliation';
import type { AffiliationConfigInput } from '@/app/lib/affiliation/config';
import { AFFILIATION_STATUS_IDS } from '@/app/lib/affiliation/status';
import type { AffiliationConfig, AffiliationRequestStatus } from '@/app/types/affiliation';

type Result<T = object> = ({ success: true } & T) | { success: false; error: string };

const ID = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/, 'Identifiant invalide');

function failure(error: unknown, fallback: string): { success: false; error: string } {
  if (error instanceof z.ZodError) return { success: false, error: error.issues[0]?.message ?? fallback };
  if (error instanceof Error && /Accès refusé|Non authentifié/.test(error.message)) {
    return { success: false, error: error.message };
  }
  console.error(fallback, error);
  return { success: false, error: fallback };
}

function refresh(id?: string): void {
  revalidatePath('/admin/affiliations');
  if (id) revalidatePath(`/admin/affiliations/${id}`);
}

/** Saves the whole bulletin setup; the public page reads it on its next request. */
export async function saveAffiliationConfigAction(input: AffiliationConfigInput): Promise<Result<{ config: AffiliationConfig }>> {
  try {
    const session = await requireSectionAccess('affiliations');
    const config = await saveAffiliationConfig(input, session.name);
    void recordActivity({
      category: 'admin',
      action: 'admin:affiliation_config_save',
      title: 'Configuration du formulaire d’affiliation mise à jour',
      user: { isAuthenticated: true, userId: session.id, userName: session.name, role: session.role },
      metadata: { season: config.season, open: config.open },
    }).catch(() => {});
    revalidatePath('/admin/affiliations/formulaire');
    revalidatePath('/affiliation');
    return { success: true, config };
  } catch (error) {
    return failure(error, 'Impossible d’enregistrer le formulaire.');
  }
}

export async function setAffiliationStatusAction(id: string, status: AffiliationRequestStatus): Promise<Result> {
  try {
    const session = await requireSectionAccess('affiliations');
    ID.parse(id);
    z.enum(AFFILIATION_STATUS_IDS).parse(status);
    if (status === 'converted') return { success: false, error: 'Créez les membres pour passer la demande en « Membres créés ».' };
    if (!(await setAffiliationRequestStatus(id, status))) return { success: false, error: 'Demande introuvable.' };
    void recordActivity({
      category: 'admin',
      action: 'admin:affiliation_status_change',
      title: 'Statut d’un bulletin d’affiliation modifié',
      user: { isAuthenticated: true, userId: session.id, userName: session.name, role: session.role },
      metadata: { requestId: id, status },
    }).catch(() => {});
    refresh(id);
    return { success: true };
  } catch (error) {
    return failure(error, 'Impossible de changer le statut.');
  }
}

const DetailsSchema = z.object({
  adminNotes: z.string().trim().max(2000, 'Notes : 2 000 caractères maximum'),
  /** Euros as typed by the treasurer; empty clears the confirmed total. */
  confirmedTotal: z.union([z.literal(''), z.coerce.number().min(0, 'Total positif').max(10_000, 'Total : 10 000 € maximum')]),
});

/** Internal notes and the total confirmed by the treasurer. Confirming a total of a new request moves it to « Total confirmé ». */
export async function updateAffiliationDetailsAction(
  id: string,
  input: { adminNotes: string; confirmedTotal: string | number },
  currentStatus: AffiliationRequestStatus
): Promise<Result<{ status: AffiliationRequestStatus }>> {
  try {
    const session = await requireSectionAccess('affiliations');
    ID.parse(id);
    const { adminNotes, confirmedTotal } = DetailsSchema.parse(input);
    const cents = confirmedTotal === '' ? undefined : Math.round(confirmedTotal * 100);
    const status: AffiliationRequestStatus = cents !== undefined && currentStatus === 'new' ? 'confirmed' : currentStatus;
    const ok = await updateAffiliationRequest(id, {
      adminNotes: adminNotes || undefined,
      confirmedTotal: cents,
      ...(status !== currentStatus ? { status } : {}),
    });
    if (!ok) return { success: false, error: 'Demande introuvable.' };
    void recordActivity({
      category: 'admin',
      action: 'admin:affiliation_details_update',
      title: 'Détails internes d’un bulletin d’affiliation mis à jour',
      user: { isAuthenticated: true, userId: session.id, userName: session.name, role: session.role },
      metadata: { requestId: id, status, hasConfirmedTotal: cents !== undefined },
    }).catch(() => {});
    refresh(id);
    return { success: true, status };
  } catch (error) {
    return failure(error, 'Impossible d’enregistrer.');
  }
}

/** Creates the members of the chosen people (`p0` applicant, `p1`… family). */
export async function convertAffiliationAction(id: string, keys: string[]): Promise<Result<{ people: ConvertedPerson[] }>> {
  try {
    const session = await requireSectionAccess('affiliations');
    ID.parse(id);
    const parsedKeys = z.array(z.string().regex(/^p\d{1,2}$/)).min(1, 'Choisissez au moins une personne').max(20).parse(keys);
    const res = await convertAffiliationRequest(id, parsedKeys);
    if (!res.success) {
      const reason = res.error ?? res.people.find((p) => p.error)?.error ?? 'Aucun membre créé.';
      return { success: false, error: reason };
    }
    void recordActivity({
      category: 'admin',
      action: 'admin:affiliation_convert',
      title: 'Bulletin d’affiliation converti en membres',
      user: { isAuthenticated: true, userId: session.id, userName: session.name, role: session.role },
      metadata: { requestId: id, createdCount: res.people.length },
    }).catch(() => {});
    refresh(id);
    revalidatePath('/admin/members');
    revalidatePath('/admin');
    return { success: true, people: res.people };
  } catch (error) {
    return failure(error, 'Impossible de créer les membres.');
  }
}

export async function deleteAffiliationAction(id: string): Promise<Result> {
  try {
    const session = await requireSectionAccess('affiliations');
    ID.parse(id);
    if (!(await deleteAffiliationRequest(id))) return { success: false, error: 'Demande introuvable.' };
    void recordActivity({
      category: 'admin',
      action: 'admin:affiliation_delete',
      title: 'Bulletin d’affiliation supprimé',
      severity: 'warn',
      user: { isAuthenticated: true, userId: session.id, userName: session.name, role: session.role },
      metadata: { requestId: id },
    }).catch(() => {});
    refresh();
    return { success: true };
  } catch (error) {
    return failure(error, 'Impossible de supprimer la demande.');
  }
}
