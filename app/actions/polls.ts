'use server';

import { revalidatePath } from 'next/cache';
import {
  submitPollResponse,
  deletePollResponse,
  createWeekendPoll,
  updateWeekendPoll,
  deleteWeekendPoll,
  getAllWeekendPolls,
  getPollResponses,
} from '../lib/firebase/polls';
import { getSaturdaySortieDetails, type SaturdaySortieInfo } from '../lib/sondage-helpers';
import { autoCreateUpcomingWeekendPoll, type AutoCreatePollResult } from '../lib/sondage-automation';
import { getSessionUser } from '../lib/auth/session';
import { canAccessSection, requireSectionAccess } from '../lib/auth/admin-access';
import type { WeekendPoll, PollSlot, CyclingGroupChoice, PollGroupVariant, PollResponse } from '../types';
import { POLL_SLOT_IDS } from '../lib/poll-slots';
import { CYCLING_GROUP_CHOICES } from '../constants/cycling';
import { recordActivity } from '../lib/logging/activityLogger';
import { memberAnsweredPollForRide } from '../lib/poll-attendance-loader';
import { RecordIdSchema } from '../lib/validation';

function sanitizeCustomAnswers(
  raw: Record<string, string | string[]> | undefined
): Record<string, string | string[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw).slice(0, 20);
  if (entries.length === 0) return undefined;
  const result: Record<string, string | string[]> = {};
  for (const [k, v] of entries) {
    const key = String(k).slice(0, 100);
    if (Array.isArray(v)) {
      result[key] = v.slice(0, 20).map((item) => String(item).slice(0, 500));
    } else if (v !== undefined && v !== null) {
      result[key] = String(v).slice(0, 500);
    }
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

function safePollPhotoUrl(raw: string | undefined): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (/^\/(?!\/)/.test(trimmed)) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? trimmed : undefined;
  } catch {
    return undefined;
  }
}

/** Pages that print poll answers: the poll itself, and the calendar's "Peloton au départ". */
function revalidatePollPages(): void {
  revalidatePath('/sondage');
  revalidatePath('/calendrier');
}

/**
 * Server Action to submit or update a member's response for the weekend poll.
 */
export async function submitWeekendPollResponseAction(payload: {
  pollId: string;
  memberId: string;
  memberName: string;
  memberPhotoUrl?: string;
  /** Ticked slots; empty means absent this weekend. */
  slots: PollSlot[];
  groupChoice?: CyclingGroupChoice;
  groupVariant?: PollGroupVariant;
  customAnswers?: Record<string, string | string[]>;
  comment?: string;
}) {
  const session = await getSessionUser();
  if (!session) throw new Error('Connectez-vous pour répondre au sondage.');
  if (!RecordIdSchema.safeParse(payload.pollId).success || !RecordIdSchema.safeParse(payload.memberId).success) {
    throw new Error('Identifiant invalide.');
  }
  if (session.id !== payload.memberId && !(await canAccessSection(session, 'sondages'))) {
    throw new Error('Action non autorisée pour ce membre.');
  }

  const slots = POLL_SLOT_IDS.filter((s) => payload.slots?.includes(s));
  if (!Array.isArray(payload.slots) || slots.length !== payload.slots.length) {
    throw new Error('Créneau inconnu.');
  }
  const groupChoice = payload.groupChoice;
  if (groupChoice !== undefined && !CYCLING_GROUP_CHOICES.includes(groupChoice)) {
    throw new Error('Groupe inconnu.');
  }
  if (slots.length > 0 && !groupChoice) {
    throw new Error('Choisissez votre groupe.');
  }

  const effectiveName =
    session.id === payload.memberId && !session.isAdmin
      ? (session.name || payload.memberName || 'Membre').trim().slice(0, 120)
      : (payload.memberName || 'Membre').trim().slice(0, 120);
  const effectivePhotoUrl =
    session.id === payload.memberId && !session.isAdmin
      ? safePollPhotoUrl(session.photoUrl || payload.memberPhotoUrl)
      : safePollPhotoUrl(payload.memberPhotoUrl);
  const sanitizedCustomAnswers = sanitizeCustomAnswers(payload.customAnswers);

  // RTDB rejects undefined values: only set what is present.
  const response: Omit<PollResponse, 'id' | 'updatedAt'> = {
    pollId: payload.pollId,
    memberId: payload.memberId,
    memberName: effectiveName,
    slots,
    ...(effectivePhotoUrl ? { memberPhotoUrl: effectivePhotoUrl } : {}),
    ...(groupChoice ? { groupChoice } : {}),
    ...(groupChoice === 'Groupe B' && (payload.groupVariant === 'plus' || payload.groupVariant === 'moins')
      ? { groupVariant: payload.groupVariant }
      : {}),
    ...(sanitizedCustomAnswers ? { customAnswers: sanitizedCustomAnswers } : {}),
    ...(payload.comment?.trim() ? { comment: payload.comment.trim().slice(0, 500) } : {}),
  };

  const result = await submitPollResponse(response);
  if (!result.success) {
    throw new Error(result.error || 'Erreur lors de l’enregistrement du vote.');
  }

  await recordActivity({
    category: 'participation',
    action: 'participation:weekend_poll_answered',
    title: `Réponse au sondage week-end : ${payload.memberName}`,
    severity: 'info',
    user: {
      isAuthenticated: true,
      userId: session.id,
      userName: payload.memberName,
      userEmail: session.email || null,
      role: session.role || ['Member'],
    },
    metadata: {
      pollId: payload.pollId,
      slots,
      groupChoice: groupChoice ?? null,
      groupVariant: response.groupVariant ?? null,
    },
  });

  revalidatePollPages();
  revalidatePath(`/admin/sondages/${payload.pollId}`);
  return { success: true };
}

/**
 * Server Action to delete a member's response from a poll.
 */
export async function deleteWeekendPollResponseAction(pollId: string, memberId: string) {
  const session = await getSessionUser();
  if (!session) throw new Error('Connectez-vous pour modifier votre réponse.');
  if (!RecordIdSchema.safeParse(pollId).success || !RecordIdSchema.safeParse(memberId).success) {
    throw new Error('Identifiant invalide.');
  }
  // A member deletes only their own answer; the sondages section (admin page) may delete any.
  if (session.id !== memberId && !(await canAccessSection(session, 'sondages'))) {
    throw new Error('Action non autorisée.');
  }

  const result = await deletePollResponse(pollId, memberId);
  if (!result.success) {
    throw new Error(result.error || 'Erreur lors de la suppression.');
  }

  revalidatePollPages();
  revalidatePath(`/admin/sondages/${pollId}`);
  return { success: true };
}

/**
 * Admin Server Action to create a new weekend poll.
 */
export async function createWeekendPollAction(data: Omit<WeekendPoll, 'id' | 'createdAt'>) {
  await requireSectionAccess('sondages');
  const result = await createWeekendPoll(data);
  if (!result.success) {
    throw new Error(result.error || 'Échec de la création du sondage.');
  }
  revalidatePollPages();
  revalidatePath('/admin/sondages');
  return result;
}

export interface ReplacedPoll {
  id: string;
  title: string;
  /** Members who already answered it: their answers leave the public page when it closes. */
  answers: number;
}

/**
 * Admin Server Action: the open polls a new active poll of this weekend would close, with how many
 * members answered each. The form warns before it creates.
 */
export async function getPollsReplacedAction(weekendIsoDate: string): Promise<ReplacedPoll[]> {
  await requireSectionAccess('sondages');
  const open = (await getAllWeekendPolls()).filter(
    (p) => p.status === 'active' && p.weekendIsoDate === weekendIsoDate
  );
  return Promise.all(
    open.map(async (p) => ({ id: p.id, title: p.title, answers: (await getPollResponses(p.id)).length }))
  );
}

/**
 * Admin Server Action to update a weekend poll.
 */
export async function updateWeekendPollAction(id: string, updates: Partial<WeekendPoll>) {
  await requireSectionAccess('sondages');
  if (!RecordIdSchema.safeParse(id).success) throw new Error('Identifiant de sondage invalide.');
  const result = await updateWeekendPoll(id, updates);
  if (!result.success) {
    throw new Error(result.error || 'Échec de la mise à jour du sondage.');
  }
  revalidatePollPages();
  revalidatePath('/admin/sondages');
  revalidatePath(`/admin/sondages/${id}`);
  return result;
}

/**
 * Admin Server Action to delete a weekend poll.
 */
export async function deleteWeekendPollAction(id: string) {
  await requireSectionAccess('sondages');
  if (!RecordIdSchema.safeParse(id).success) throw new Error('Identifiant de sondage invalide.');
  const result = await deleteWeekendPoll(id);
  if (!result.success) {
    throw new Error(result.error || 'Échec de la suppression du sondage.');
  }
  revalidatePollPages();
  revalidatePath('/admin/sondages');
  return result;
}

/**
 * Server Action: has the signed-in member already answered the weekend poll of this ride's
 * weekend? Read per member, so it can't live in the cached calendar page. False for guests.
 */
export async function hasAnsweredPollForRideAction(isoDate: string): Promise<boolean> {
  const session = await getSessionUser();
  if (!session) return false;
  try {
    return await memberAnsweredPollForRide(session.id, isoDate);
  } catch (error) {
    console.error('Failed to check the poll answer of the member:', error);
    return false;
  }
}

/**
 * Server Action to fetch Saturday ride details and precalculated poll suggestions.
 */
export async function getSaturdaySortieInfoAction(isoDate?: string): Promise<SaturdaySortieInfo> {
  await requireSectionAccess('sondages');
  return getSaturdaySortieDetails(isoDate);
}

/**
 * Admin Server Action to manually trigger the automated weekend poll creation workflow.
 */
export async function triggerAutoCreateWeekendPollAction(
  options?: { force?: boolean }
): Promise<AutoCreatePollResult> {
  await requireSectionAccess('sondages');
  const result = await autoCreateUpcomingWeekendPoll(options);
  if (!result.success) {
    throw new Error(result.error || result.message || 'Échec de la génération automatique.');
  }
  revalidatePollPages();
  revalidatePath('/admin/sondages');
  return result;
}
