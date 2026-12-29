'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { readEquipment, revalidateEquipmentCache, setCountedStock } from '@/app/lib/firebase/equipment';
import { RecordIdSchema } from '@/app/lib/validation';

const pieces = z.number().int().min(0, 'Une quantité ne peut pas être négative').max(999, 'Quantité trop grande');

const CountSchema = z
  .array(
    z.object({
      equipmentId: RecordIdSchema,
      // The stock may hold anything (an old import left negative values): it is only compared.
      changes: z.array(z.object({ size: z.string().min(1).max(20), from: z.number(), to: pieces })).min(1).max(40),
    })
  )
  .min(1, 'Aucune quantité à changer')
  .max(200, 'Trop d’articles');

/** Saves a count of the shelf. `moved` names the articles whose stock changed since the page was opened. */
export async function saveCountAction(
  input: unknown
): Promise<{ success: true; saved: number; moved: string[] } | { success: false; error: string }> {
  try {
    await requireSectionAccess('equipements');
    const parsed = CountSchema.safeParse(input);
    if (!parsed.success) return { success: false, error: parsed.error.issues[0]?.message ?? 'Données invalides' };

    const catalogue = new Map((await readEquipment()).map((item) => [item.id, item]));
    for (const { equipmentId, changes } of parsed.data) {
      const sizes = catalogue.get(equipmentId)?.sizes ?? [];
      if (changes.some((c) => !sizes.includes(c.size))) {
        return { success: false, error: 'Un article ou une taille n’est plus au catalogue : rechargez la page.' };
      }
    }

    const moved: string[] = [];
    for (const { equipmentId, changes } of parsed.data) {
      if (!(await setCountedStock(equipmentId, changes))) moved.push(catalogue.get(equipmentId)?.name ?? equipmentId);
    }
    await revalidateEquipmentCache();
    revalidatePath('/admin/equipements/inventaire');
    revalidatePath('/admin/equipements/previsions');
    return { success: true, saved: parsed.data.length - moved.length, moved };
  } catch (error) {
    console.error('Error in saveCountAction:', error);
    return { success: false, error: error instanceof Error ? error.message : 'Erreur' };
  }
}
