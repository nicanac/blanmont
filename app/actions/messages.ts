'use server';

import { revalidatePath } from 'next/cache';
import { getSessionUser } from '../lib/auth/session';
import { getMember, getTrace } from '../lib/firebase';
import {
  countUnread,
  getThread,
  markConversationRead,
  sendDirectMessage,
} from '../lib/firebase/messages';
import {
  SendMessageSchema,
  isValidMemberId,
  previewOf,
  type DirectMessage,
} from '../lib/messages/model';
import { notifyMemberInBackground } from '../lib/push/send';
import { safeValidate } from '../lib/validation';
import { SIMULATION_DRY_RUN_MESSAGE, isSimulationDryRunError } from '../lib/auth/simulation-guard';

export type SendMessageResult = { ok: true; message: DirectMessage } | { ok: false; error: string };
export type ThreadResult = { ok: true; messages: DirectMessage[] } | { ok: false; error: string };

/**
 * Sends a private message from the session member. The sender is always the session, never a
 * field of the form; the recipient must be a club member other than the sender, and a trace
 * reference must point to an existing trace (its name is copied from the catalogue).
 */
export async function sendMessageAction(formData: FormData): Promise<SendMessageResult> {
  const session = await getSessionUser();
  if (!session) return { ok: false, error: 'Connectez-vous pour envoyer un message.' };

  const validation = safeValidate(SendMessageSchema, {
    recipientId: String(formData.get('recipientId') ?? ''),
    text: String(formData.get('text') ?? ''),
    traceId: formData.get('traceId') ? String(formData.get('traceId')) : undefined,
  });
  if (!validation.success) {
    return { ok: false, error: validation.errors[0]?.message ?? 'Message invalide.' };
  }
  const { recipientId, text, traceId } = validation.data;
  if (recipientId === session.id)
    return { ok: false, error: 'Vous ne pouvez pas vous écrire à vous-même.' };

  const recipient = await getMember(recipientId);
  if (!recipient) return { ok: false, error: 'Ce membre n’existe plus.' };

  let trace: { id: string; name: string } | undefined;
  if (traceId) {
    const found = await getTrace(traceId);
    if (!found) return { ok: false, error: 'Ce parcours n’existe plus.' };
    trace = { id: found.id, name: found.name };
  }

  try {
    const message = await sendDirectMessage({ senderId: session.id, recipientId, text, trace });
    notifyMemberInBackground(recipientId, 'prive', {
      title: session.name,
      body: previewOf(trace ? `${trace.name} · ${text}` : text),
      url: `/messages/${session.id}`,
    });
    revalidatePath('/messages');
    return { ok: true, message };
  } catch (error) {
    // « Voir en tant que… »: the admin sees the send succeed as the member would, nothing is stored.
    if (isSimulationDryRunError(error)) return { ok: false, error: SIMULATION_DRY_RUN_MESSAGE };
    console.error('Failed to send a private message:', error);
    return { ok: false, error: 'Votre message n’a pas pu être envoyé. Réessayez dans un instant.' };
  }
}

/**
 * The conversation with `otherId`, read by the session member (the thread page polls it).
 * Opening it clears the member's unread count for that conversation.
 */
export async function getThreadAction(otherId: unknown): Promise<ThreadResult> {
  const session = await getSessionUser();
  if (!session) return { ok: false, error: 'Connectez-vous pour lire vos messages.' };
  if (session.simulatedBy) {
    return { ok: false, error: 'Les messages privés ne sont pas visibles en mode simulation.' };
  }
  if (!isValidMemberId(otherId) || otherId === session.id)
    return { ok: false, error: 'Conversation inconnue.' };

  try {
    // Marking read never stops the reading (it is refused while an admin simulates the member).
    const [messages] = await Promise.all([
      getThread(session.id, otherId),
      markConversationRead(session.id, otherId).catch(() => false),
    ]);
    return { ok: true, messages };
  } catch (error) {
    console.error('Failed to load a conversation:', error);
    return { ok: false, error: 'La conversation n’a pas pu être chargée.' };
  }
}

/** Unread private messages of the session member; 0 for a visitor (the navbar badge). */
export async function getUnreadCountAction(): Promise<number> {
  const session = await getSessionUser();
  if (!session || session.simulatedBy) return 0;
  try {
    return await countUnread(session.id);
  } catch {
    return 0;
  }
}
