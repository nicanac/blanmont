/**
 * The server actions of the member screens, answered from the practice data (gate.ts). Same inputs, same answers, same
 * refusals as the real ones for what a learner can do; nothing leaves the browser.
 */
import type { SendMessageResult, ThreadResult } from '@/app/actions/messages';
import type { SubmitRideKudosResult } from '@/app/actions/ride-kudos';
import type { SubmitOrderResult } from '@/app/checkout/actions';
import type { DirectMessage } from '@/app/lib/messages/model';
import { makePaymentReference } from '@/app/lib/payments/ogm';
import { PHONE_ERROR, isPhoneNumber } from '@/app/lib/phone';
import { pollWeekendFor } from '@/app/lib/poll-attendance';
import { rideKudosView, type RideKudosReason, type RideKudosView, type RideKudosVote, type RideRider } from '@/app/lib/ride-kudos';
import type { RideReviewTrace } from '@/app/lib/ride-review';
import { rideTraces } from '@/app/lib/ride-traces';
import type { MyAdminAccess } from '@/app/constants/admin-sections';
import type { CyclingGroupChoice, Feedback, PollGroupVariant, PollResponse, PollSlot } from '@/app/types';
import type { PracticeActions } from './gate';
import { eventOf, personOf, type PracticeProfile, type World } from './world';

/** Reads and changes the practice data; every change goes through `update`. */
export interface PracticeData {
  read: () => World;
  update: (change: (world: World) => World) => void;
}

/** A server answers after a moment: the screens show their waiting state as they really do. */
const LATENCY_MS = 220;
const pause = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
const now = (): string => new Date().toISOString();

export const ridersOf = (world: World, rideId: string): RideRider[] =>
  (world.attendance[rideId] ?? [])
    .flatMap((id) => {
      const person = personOf(world, id);
      return person ? [{ memberId: id, name: person.name, group: person.group }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));

export const kudosViewOf = (world: World, rideId: string): RideKudosView =>
  rideKudosView(world.me.id, ridersOf(world, rideId), world.kudos[rideId] ?? [], rideId === world.lastRideId);

export function reviewTracesOf(world: World, rideId: string): RideReviewTrace[] {
  const event = eventOf(world, rideId);
  return rideTraces(event).flatMap((t) => {
    const trace = world.traces.find((x) => x.id === t.traceId);
    if (!trace) return [];
    return [
      {
        traceId: trace.id,
        name: trace.name,
        distanceKm: trace.distance,
        elevationM: trace.elevation,
        existing: world.reviews.find((r) => r.traceId === trace.id && r.memberId === world.me.id) ?? null,
      },
    ];
  });
}

let lastId = 0;
const newId = (prefix: string): string => `${prefix}-${Date.now()}-${(lastId += 1)}`;

export function addMessage(world: World, otherId: string, message: DirectMessage, unread = 0): World {
  return {
    ...world,
    threads: { ...world.threads, [otherId]: [...(world.threads[otherId] ?? []), message] },
    unread: { ...world.unread, [otherId]: unread },
  };
}

export const messageFrom = (senderId: string, text: string): DirectMessage => ({
  id: newId('m'),
  senderId,
  text,
  createdAt: now(),
});

export function practiceActions({ read, update }: PracticeData): PracticeActions {
  const actions = {
    /* Profile and pass */
    getMemberProfileAction: async (): Promise<PracticeProfile & { id: string }> => ({ id: read().me.id, ...read().profile }),
    getMemberPointageTagAction: async (): Promise<{ memberId: string; sig: string }> => ({ memberId: read().me.id, sig: 'entrainement' }),
    updateMemberEmergencyAction: async (
      payload: PracticeProfile
    ): Promise<{ success: true } | { success: false; error: string }> => {
      const wrong = (['phone', 'iceContactPhone'] as const).find((k) => payload[k]?.trim() && !isPhoneNumber(payload[k] ?? ''));
      if (wrong) {
        return {
          success: false,
          error: `${wrong === 'phone' ? 'Votre GSM' : 'Contact d’urgence'} : ${PHONE_ERROR}`,
        };
      }
      update((w) => ({ ...w, profile: { ...w.profile, ...payload, updatedAt: now() } }));
      return { success: true };
    },
    // The invented member has no password: nothing to change, and nothing is sent.
    changePasswordAction: async (): Promise<{ success: false; error: string }> => ({ success: false, error: 'Pas de mot de passe pendant l’entraînement.' }),
    requestAccountActivationAction: async (): Promise<{ success: false; message: string }> => ({ success: false, message: 'Aucun e-mail pendant l’entraînement.' }),
    updateProfilePhotoAction: async (form: FormData): Promise<string | null> => {
      const file = form.get('file');
      return file instanceof Blob ? URL.createObjectURL(file) : null;
    },
    updateAppDashboardAction: async (): Promise<{ success: true }> => ({ success: true }),
    getBadgeInfoAction: async (): Promise<{ success: false; error: string }> => ({ success: false, error: 'Pas de badge pendant l’entraînement.' }),
    markBadgeIssuedAction: async (): Promise<{ success: true }> => ({ success: true }),
    revokeBadgeAction: async (): Promise<{ success: true }> => ({ success: true }),
    getMyAdminAccessAction: async (): Promise<MyAdminAccess> => ({ isAdmin: false, isOwner: false, sections: [] }),

    /* Poll */
    submitWeekendPollResponseAction: async (payload: {
      pollId: string;
      slots: PollSlot[];
      groupChoice?: CyclingGroupChoice;
      groupVariant?: PollGroupVariant;
      comment?: string;
    }): Promise<{ success: true }> => {
      update((w) => {
        const response: PollResponse = {
          id: w.me.id,
          pollId: payload.pollId,
          memberId: w.me.id,
          memberName: w.me.name,
          slots: payload.slots,
          ...(payload.groupChoice ? { groupChoice: payload.groupChoice } : {}),
          ...(payload.groupChoice === 'Groupe B' && payload.groupVariant ? { groupVariant: payload.groupVariant } : {}),
          ...(payload.comment?.trim() ? { comment: payload.comment.trim().slice(0, 500) } : {}),
          updatedAt: now(),
        };
        return { ...w, responses: [...w.responses.filter((r) => r.memberId !== w.me.id), response] };
      });
      return { success: true };
    },
    deleteWeekendPollResponseAction: async (): Promise<{ success: true }> => {
      update((w) => ({ ...w, responses: w.responses.filter((r) => r.memberId !== w.me.id) }));
      return { success: true };
    },
    hasAnsweredPollForRideAction: async (isoDate: string): Promise<boolean> => {
      const w = read();
      return pollWeekendFor(isoDate) === w.saturday && w.responses.some((r) => r.memberId === w.me.id);
    },

    /* After the ride */
    getRideTraceReviewsAction: async (rideId: string): Promise<RideReviewTrace[]> => reviewTracesOf(read(), rideId),
    getRideKudosAction: async (rideId: string): Promise<RideKudosView> => kudosViewOf(read(), rideId),
    submitRideKudosAction: async (input: {
      eventId: string;
      nomineeId: string;
      reasons: RideKudosReason[];
      note?: string;
    }): Promise<SubmitRideKudosResult> => {
      const w = read();
      const nominee = personOf(w, input.nomineeId);
      if (!nominee || nominee.id === w.me.id) return { ok: false, message: 'Votez pour un autre coureur que vous.' };
      const updated = (w.kudos[input.eventId] ?? []).some((v) => v.voterId === w.me.id);
      const vote: RideKudosVote = {
        voterId: w.me.id,
        nomineeId: nominee.id,
        nomineeName: nominee.name,
        reasons: input.reasons,
        ...(input.note ? { note: input.note } : {}),
        createdAt: now(),
      };
      update((x) => ({
        ...x,
        kudos: { ...x.kudos, [input.eventId]: [...(x.kudos[input.eventId] ?? []).filter((v) => v.voterId !== x.me.id), vote] },
      }));
      return { ok: true, updated, view: kudosViewOf(read(), input.eventId) };
    },
    submitTraceReview: async (form: FormData): Promise<{ ok: true; updated: boolean } | { ok: false; message: string }> => {
      const w = read();
      const traceId = String(form.get('traceId') ?? '');
      const rating = Number(form.get('rating'));
      const comment = String(form.get('comment') ?? '').trim();
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) return { ok: false, message: 'Choisissez une note de 1 à 5 étoiles.' };
      if (!comment) return { ok: false, message: 'Écrivez quelques mots sur le parcours.' };
      const mine = w.reviews.find((r) => r.traceId === traceId && r.memberId === w.me.id);
      const review: Feedback = {
        id: mine?.id ?? newId('avis'),
        traceId,
        memberId: w.me.id,
        memberName: w.me.name,
        rating,
        comment,
        createdAt: mine?.createdAt ?? now(),
        updatedAt: now(),
      };
      update((x) => ({ ...x, reviews: [review, ...x.reviews.filter((r) => r.id !== review.id)] }));
      return { ok: true, updated: Boolean(mine) };
    },
    skipRideReviewAction: async (question: string): Promise<void> => update((w) => ({ ...w, skipped: [question, ...w.skipped] })),
    deleteEventReviewAction: async (): Promise<{ success: true }> => ({ success: true }),

    /* Messages */
    getUnreadCountAction: async (): Promise<number> => Object.values(read().unread).reduce((sum, n) => sum + n, 0),
    getThreadAction: async (otherId: string): Promise<ThreadResult> => {
      if (read().unread[otherId]) update((w) => ({ ...w, unread: { ...w.unread, [otherId]: 0 } }));
      return { ok: true, messages: read().threads[otherId] ?? [] };
    },
    sendMessageAction: async (form: FormData): Promise<SendMessageResult> => {
      const w = read();
      const otherId = String(form.get('recipientId') ?? '');
      const text = String(form.get('text') ?? '').trim();
      if (!personOf(w, otherId)) return { ok: false, error: 'Destinataire inconnu.' };
      if (!text) return { ok: false, error: 'Écrivez votre message.' };
      const traceId = form.get('traceId');
      const trace = traceId ? w.traces.find((t) => t.id === traceId) : undefined;
      const message: DirectMessage = {
        ...messageFrom(w.me.id, text),
        ...(trace ? { trace: { id: trace.id, name: trace.name } } : {}),
      };
      update((x) => addMessage(x, otherId, message));
      return { ok: true, message };
    },

    /* Shop */
    submitEquipmentOrderAction: async (input: {
      items: { productId: string; size: string; quantity: number }[];
    }): Promise<SubmitOrderResult> => {
      const w = read();
      const cents = input.items.reduce((sum, line) => {
        const product = w.equipment.find((e) => e.id === line.productId);
        return sum + Math.round((product?.price ?? 0) * 100) * line.quantity;
      }, 0);
      // Sequence 0 is the club's test reference: no real order can ever carry it (payments/ogm.ts).
      const order = { id: newId('commande'), reference: makePaymentReference(0), total: cents / 100, lines: input.items };
      update((x) => ({ ...x, orders: [...x.orders, order] }));
      return { success: true, orderId: order.id, total: order.total, paymentReference: order.reference, epcPayload: 'Entraînement du Brevet : rien à payer.' };
    },
  } satisfies PracticeActions;

  return Object.fromEntries(
    Object.entries(actions as PracticeActions).map(([name, run]) => [
      name,
      async (...args: unknown[]) => {
        await pause();
        return run(...args);
      },
    ])
  );
}
