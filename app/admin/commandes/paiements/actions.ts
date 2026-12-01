'use server';

import { revalidatePath } from 'next/cache';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { PaymentSettingsSchema, savePaymentSettings } from '@/app/lib/firebase/payment-settings';

/** Saves the whole club payment setup (account, QR, cash, deadline, pickup, contact). Section `commandes`: the Trésorier has it. */
export async function savePaymentSettingsAction(
  input: unknown
): Promise<{ success: boolean; error?: string; field?: string }> {
  try {
    await requireSectionAccess('commandes');
    const parsed = PaymentSettingsSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return { success: false, error: issue?.message || 'Données invalides', field: issue?.path[0]?.toString() };
    }
    await savePaymentSettings(parsed.data);
    for (const path of ['/admin/commandes/paiements', '/admin/commandes/banque', '/checkout', '/profile/commandes', '/le-club/equipement']) {
      revalidatePath(path);
    }
    return { success: true };
  } catch (error) {
    console.error('Error in savePaymentSettingsAction:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Erreur' };
  }
}
