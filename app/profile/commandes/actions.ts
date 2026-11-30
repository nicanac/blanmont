'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '@/app/lib/auth/session';
import { cancelOrderForMember } from '@/app/lib/firebase/equipment-orders';
import { NotFoundError, ValidationError } from '@/app/lib/errors';
import { RecordIdSchema } from '@/app/lib/validation';

export type CancelMyOrderResult = { success: true } | { success: false; error: string };

/**
 * The logged-in member cancels one of their own orders while it is still unpaid.
 * Identity comes from the session; a paid order is refused (the club refunds outside the app).
 */
export async function cancelMyOrderAction(id: unknown): Promise<CancelMyOrderResult> {
  const session = await getSessionUser();
  if (!session) return { success: false, error: 'Connectez-vous pour annuler une commande' };

  const parsed = RecordIdSchema.safeParse(id);
  if (!parsed.success) return { success: false, error: 'Paramètres invalides' };

  try {
    await cancelOrderForMember(parsed.data, session.id);
  } catch (error) {
    if (error instanceof ValidationError || error instanceof NotFoundError) {
      return { success: false, error: error.message };
    }
    console.error('Error in cancelMyOrderAction:', error);
    return { success: false, error: 'Impossible d’annuler la commande. Réessayez plus tard.' };
  }

  revalidatePath('/profile/commandes');
  revalidatePath('/admin/commandes');
  revalidatePath('/admin/commandes/campagnes/[id]', 'page');
  revalidatePath('/le-club/equipement');
  return { success: true };
}
