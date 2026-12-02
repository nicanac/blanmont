'use server';

import { revalidatePath } from 'next/cache';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { deleteContactRequest, updateContactRequest } from '@/app/lib/firebase/contact-requests';
import { RecordIdSchema, UpdateContactRequestSchema } from '@/app/lib/validation';
import type { ContactRequestStatus } from '@/app/types';

export async function updateContactStatusAction(
  id: string,
  status: ContactRequestStatus
): Promise<{ success: boolean; error?: string; repliedAt?: string; repliedBy?: string }> {
  try {
    const session = await requireSectionAccess('contacts');
    const idCheck = RecordIdSchema.safeParse(id);
    if (!idCheck.success) {
      return { success: false, error: 'Identifiant de message invalide.' };
    }

    const bodyCheck = UpdateContactRequestSchema.safeParse({ status });
    if (!bodyCheck.success || !bodyCheck.data.status) {
      return { success: false, error: 'Statut invalide.' };
    }

    const repliedAt = status === 'replied' ? new Date().toISOString() : undefined;
    const repliedBy = status === 'replied' ? session.name || 'Administration' : undefined;

    const ok = await updateContactRequest(idCheck.data, {
      status: bodyCheck.data.status,
      ...(repliedAt ? { repliedAt, repliedBy } : {}),
    });

    if (!ok) {
      return { success: false, error: 'Impossible de mettre à jour le statut.' };
    }

    revalidatePath('/admin/contacts');
    revalidatePath('/admin');
    return { success: true, repliedAt, repliedBy };
  } catch (error) {
    console.error('Error in updateContactStatusAction:', error);
    return { success: false, error: 'Accès refusé ou erreur serveur.' };
  }
}

export async function updateContactNotesAction(
  id: string,
  data: { adminNotes?: string; status?: ContactRequestStatus }
): Promise<{ success: boolean; error?: string }> {
  try {
    const session = await requireSectionAccess('contacts');
    const idCheck = RecordIdSchema.safeParse(id);
    if (!idCheck.success) {
      return { success: false, error: 'Identifiant de message invalide.' };
    }

    const bodyCheck = UpdateContactRequestSchema.safeParse(data);
    if (!bodyCheck.success) {
      return {
        success: false,
        error: bodyCheck.error.issues[0]?.message || 'Données invalides.',
      };
    }

    const updates: {
      adminNotes?: string;
      status?: ContactRequestStatus;
      repliedAt?: string;
      repliedBy?: string;
    } = {
      ...(bodyCheck.data.adminNotes !== undefined
        ? { adminNotes: bodyCheck.data.adminNotes }
        : {}),
      ...(bodyCheck.data.status !== undefined ? { status: bodyCheck.data.status } : {}),
    };

    if (bodyCheck.data.status === 'replied') {
      updates.repliedAt = new Date().toISOString();
      updates.repliedBy = session.name || 'Administration';
    }

    const ok = await updateContactRequest(idCheck.data, updates);
    if (!ok) {
      return { success: false, error: 'Échec de l’enregistrement des notes.' };
    }

    revalidatePath('/admin/contacts');
    return { success: true };
  } catch (error) {
    console.error('Error in updateContactNotesAction:', error);
    return { success: false, error: 'Accès refusé ou erreur serveur.' };
  }
}

export async function deleteContactRequestAction(
  id: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await requireSectionAccess('contacts');
    const idCheck = RecordIdSchema.safeParse(id);
    if (!idCheck.success) {
      return { success: false, error: 'Identifiant de message invalide.' };
    }

    const ok = await deleteContactRequest(idCheck.data);
    if (!ok) {
      return { success: false, error: 'Échec de la suppression du message.' };
    }

    revalidatePath('/admin/contacts');
    revalidatePath('/admin');
    return { success: true };
  } catch (error) {
    console.error('Error in deleteContactRequestAction:', error);
    return { success: false, error: 'Accès refusé ou erreur serveur.' };
  }
}
