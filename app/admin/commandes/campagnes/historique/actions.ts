'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { requireSectionAccess } from '@/app/lib/auth/admin-access';
import { readEquipment, revalidateEquipmentCache } from '@/app/lib/firebase/equipment';
import { clubToday } from '@/app/lib/firebase/equipment-orders';
import {
  applyHistory,
  readHistoryState,
  removeHistory,
  type HistoryResult,
  type HistoryState,
} from '@/app/lib/firebase/history-import';
import { getMembers } from '@/app/lib/firebase/members';
import { ValidationError } from '@/app/lib/errors';
import {
  parseHistory,
  planHistory,
  type HistoryArticle,
  type HistoryChoices,
  type HistoryFile,
  type HistoryPerson,
  type HistoryPlan,
} from '@/app/lib/shop/history-import';
import { parseDay } from '@/app/lib/shop/purchase-import';
import { RecordIdSchema } from '@/app/lib/validation';
import type { EquipmentOrder } from '@/app/types/equipment';

const DaySchema = z
  .string()
  .refine((day) => parseDay(day) === day && day <= clubToday(), 'Date invalide ou dans le futur');

const InputSchema = z.object({
  text: z.string().min(1, 'Fichier vide').max(500_000, 'Fichier trop lourd'),
  choices: z
    .object({
      members: z.record(z.string().max(100), z.union([z.literal(''), RecordIdSchema])).optional(),
      articles: z.record(z.string().max(60), RecordIdSchema).optional(),
      days: z
        .record(z.string().max(100), z.object({ orderedAt: DaySchema, receivedAt: z.union([z.literal(''), DaySchema]) }))
        .optional(),
    })
    .default({}),
});

export interface HistoryCampaignPreview {
  title: string;
  orderedAt: string;
  receivedAt: string;
  received: boolean;
  /** Already recreated by an earlier import: left as it is. */
  known: boolean;
  members: number;
  memberPieces: number;
  stockPieces: number;
  total: number;
}

export interface HistoryPreview {
  campaigns: HistoryCampaignPreview[];
  fromStock: { orders: number; pieces: number };
  articles: HistoryArticle[];
  newSizes: HistoryPlan['newSizes'];
  people: HistoryPerson[];
  problems: HistoryFile['problems'];
  members: { id: string; name: string }[];
  /** Group orders placed through the site: importing one of them again would count it twice. */
  siteCampaigns: { title: string; day: string }[];
}

type Failure = { success: false; error: string };

function fail(name: string, error: unknown): Failure {
  console.error(`Error in ${name}:`, error);
  return { success: false, error: error instanceof Error ? error.message : 'Erreur' };
}

const piecesOf = (orders: EquipmentOrder[]): number =>
  orders.flatMap((o) => o.items).reduce((sum, item) => sum + item.quantity, 0);

/** Articles and sizes may be added, so both sections are needed. */
async function guard(): Promise<void> {
  await requireSectionAccess('commandes');
  await requireSectionAccess('equipements');
}

async function build(input: unknown): Promise<{ file: HistoryFile; plan: HistoryPlan; preview: HistoryPreview; state: HistoryState }> {
  const parsed = InputSchema.safeParse(input);
  if (!parsed.success) throw new ValidationError(parsed.error.issues[0]?.message ?? 'Paramètres invalides');
  const { text, choices } = parsed.data as { text: string; choices: HistoryChoices };
  const file = parseHistory(text, clubToday());
  if (file.error) throw new ValidationError(file.error);

  const [equipment, members, state] = await Promise.all([readEquipment(), getMembers(), readHistoryState()]);
  // getMembers answers an empty list when the read fails: every order would lose its member.
  if (members.length === 0) throw new ValidationError('Impossible de lire la liste des membres. Réessayez plus tard.');

  const plan = planHistory(file.rows, equipment, members, choices);
  for (const c of plan.campaigns) {
    if (c.receivedAt && c.receivedAt < (c.supplierOrderedAt ?? '')) {
      throw new ValidationError(`${c.title} : l’arrivée est avant la commande`);
    }
  }
  const known = new Set(state.campaigns.map((c) => c.id));
  const shelf = plan.orders.filter((o) => o.source === 'stock');
  return {
    file,
    plan,
    state,
    preview: {
      campaigns: plan.campaigns.map((c) => {
        const own = plan.orders.filter((o) => o.campaignId === c.id && o.status !== 'cancelled');
        return {
          title: c.title,
          orderedAt: c.createdAt.slice(0, 10),
          receivedAt: c.receivedAt?.slice(0, 10) ?? '',
          received: c.status === 'received',
          known: known.has(c.id),
          members: new Set(own.map((o) => o.memberName)).size,
          memberPieces: piecesOf(own),
          stockPieces: Object.values(c.extraStock ?? {}).flatMap((s) => Object.values(s)).reduce((a, b) => a + b, 0),
          total: own.reduce((sum, o) => sum + o.totalPrice, 0),
        };
      }),
      fromStock: { orders: shelf.length, pieces: piecesOf(shelf) },
      articles: plan.articles,
      newSizes: plan.newSizes,
      people: plan.people,
      problems: file.problems,
      members: members.map((m) => ({ id: m.id, name: m.name })),
      siteCampaigns: state.siteCampaigns.map((c) => ({ title: c.title, day: (c.supplierOrderedAt ?? c.createdAt).slice(0, 10) })),
    },
  };
}

function revalidateAll(): void {
  revalidatePath('/admin/commandes');
  revalidatePath('/admin/commandes/campagnes');
  revalidatePath('/admin/equipements/previsions');
  revalidatePath('/profile/commandes');
}

export async function previewHistoryAction(input: unknown): Promise<{ success: true; preview: HistoryPreview } | Failure> {
  try {
    await guard();
    return { success: true, preview: (await build(input)).preview };
  } catch (error) {
    return fail('previewHistoryAction', error);
  }
}

export async function applyHistoryAction(input: unknown): Promise<({ success: true } & HistoryResult) | Failure> {
  try {
    await guard();
    const { plan } = await build(input);
    const open = plan.articles.find((a) => a.id === null);
    if (open) throw new ValidationError(`Choisissez l’article du catalogue pour « ${open.name} »`);
    const result = await applyHistory(plan);
    await revalidateEquipmentCache();
    revalidateAll();
    return { success: true, ...result };
  } catch (error) {
    return fail('applyHistoryAction', error);
  }
}

export async function removeHistoryAction(): Promise<{ success: true; campaigns: number; orders: number; kept: number } | Failure> {
  try {
    await guard();
    const result = await removeHistory();
    revalidateAll();
    return { success: true, ...result };
  } catch (error) {
    return fail('removeHistoryAction', error);
  }
}
