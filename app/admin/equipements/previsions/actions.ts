'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { readEquipment, revalidateEquipmentCache } from '@/app/lib/firebase/equipment';
import { setCampaignCounted } from '@/app/lib/firebase/equipment-campaigns';
import { clubToday } from '@/app/lib/firebase/equipment-orders';
import {
  createEquipmentPurchase,
  deleteEquipmentPurchase,
  receiveEquipmentPurchase,
  saveForecastSettings,
} from '@/app/lib/firebase/equipment-purchases';
import { parseDay } from '@/app/lib/shop/purchase-import';
import { StockForecastSettingsSchema } from '@/app/lib/shop/stock-forecast';
import { RecordIdSchema } from '@/app/lib/validation';

const PAGE = '/admin/equipements/previsions';

const DaySchema = z
  .string()
  .refine((day) => parseDay(day) === day, 'Date invalide')
  .refine((day) => day <= clubToday(), 'La date ne peut pas être dans le futur');

const PurchaseSchema = z
  .object({
    orderedAt: DaySchema,
    reference: z.string().trim().max(60, 'Référence trop longue').optional(),
    status: z.enum(['ordered', 'received']),
    receivedAt: DaySchema.optional(),
    lines: z
      .array(
        z.object({
          equipmentId: RecordIdSchema,
          size: z.string().min(1).max(20),
          quantity: z.number().int().min(1).max(999),
        })
      )
      .min(1, 'Indiquez au moins une quantité')
      .max(500, 'Commande trop longue'),
  })
  .refine((p) => !p.receivedAt || p.receivedAt >= p.orderedAt, 'La réception précède la commande');

const PurchasesSchema = z.array(PurchaseSchema).min(1, 'Aucune commande à enregistrer').max(300, 'Trop de commandes');

type Failure = { success: false; error: string };

function fail(name: string, error: unknown): Failure {
  console.error(`Error in ${name}:`, error);
  return { success: false, error: error instanceof Error ? error.message : 'Erreur' };
}

/** Records one or several supplier orders (typed, imported or taken from the forecast). Never touches the stock. */
export async function savePurchasesAction(
  input: unknown
): Promise<{ success: true; added: number; known: number } | Failure> {
  try {
    await requireSectionAccess('equipements');
    const parsed = PurchasesSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? 'Données invalides' };

    // Names and sizes come from the catalogue, never from the browser.
    const catalogue = new Map((await readEquipment()).map((item) => [item.id, item]));
    const purchases = [];
    for (const purchase of parsed.data) {
      const lines = [];
      for (const line of purchase.lines) {
        const item = catalogue.get(line.equipmentId);
        if (!item?.sizes.includes(line.size)) {
          return { success: false, error: 'Un article ou une taille n’est plus au catalogue : rechargez la page.' };
        }
        lines.push({ ...line, equipmentName: item.name });
      }
      purchases.push({
        ...purchase,
        reference: purchase.reference || undefined,
        receivedAt: purchase.status === 'received' ? purchase.receivedAt : undefined,
        lines,
      });
    }

    let added = 0;
    for (const purchase of purchases) if (await createEquipmentPurchase(purchase)) added += 1;
    revalidatePath(PAGE);
    return { success: true, added, known: purchases.length - added };
  } catch (error) {
    return fail('savePurchasesAction', error);
  }
}

/** The order has arrived: its units join the club stock. */
export async function receivePurchaseAction(id: string): Promise<{ success: true; missed: string[] } | Failure> {
  try {
    await requireSectionAccess('equipements');
    const missed = await receiveEquipmentPurchase(RecordIdSchema.parse(id));
    await revalidateEquipmentCache();
    revalidatePath(PAGE);
    return { success: true, missed };
  } catch (error) {
    return fail('receivePurchaseAction', error);
  }
}

export async function deletePurchaseAction(id: string): Promise<{ success: true } | Failure> {
  try {
    await requireSectionAccess('equipements');
    await deleteEquipmentPurchase(RecordIdSchema.parse(id));
    revalidatePath(PAGE);
    return { success: true };
  } catch (error) {
    return fail('deletePurchaseAction', error);
  }
}

/** A test or a mistake among the group orders: its pieces stop weighing on the forecast. The stock does not change. */
export async function setCampaignCountedAction(id: string, counted: boolean): Promise<{ success: true } | Failure> {
  try {
    await requireSectionAccess('equipements');
    await setCampaignCounted(RecordIdSchema.parse(id), z.boolean().parse(counted));
    revalidatePath(PAGE);
    return { success: true };
  } catch (error) {
    return fail('setCampaignCountedAction', error);
  }
}

export async function saveForecastSettingsAction(input: unknown): Promise<{ success: true } | Failure> {
  try {
    await requireSectionAccess('equipements');
    const parsed = StockForecastSettingsSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? 'Réglages invalides' };
    await saveForecastSettings(parsed.data);
    revalidatePath(PAGE);
    return { success: true };
  } catch (error) {
    return fail('saveForecastSettingsAction', error);
  }
}
