/**
 * Private messages between members (docs/messaging.md). Client-safe: no server imports.
 *
 * RTDB layout (Admin SDK only, the rules deny every client):
 * - `messages/{conversationId}/{messageId}`: one message, keys are RTDB push ids (chronological).
 * - `inbox/{memberId}/{otherMemberId}`: the member's side of a conversation (last message, unread count).
 */
import { z } from 'zod';

/** Longest message a member can send. */
export const MESSAGE_MAX_LENGTH = 2000;
/** Messages loaded when a conversation opens (the newest ones). */
export const THREAD_PAGE_SIZE = 100;
/** Length of the last-message preview stored in the inbox. */
export const PREVIEW_LENGTH = 140;

/** A trace a message is about (« Répondre en privé » under a review). Name copied at send time. */
export interface MessageTraceRef {
  id: string;
  name: string;
}

export interface DirectMessage {
  id: string;
  senderId: string;
  text: string;
  /** ISO timestamp. */
  createdAt: string;
  trace?: MessageTraceRef;
}

/** One line of a member's inbox: the other member and the state of the conversation. */
export interface InboxEntry {
  otherId: string;
  lastText: string;
  lastSenderId: string;
  /** ISO timestamp of the last message. */
  lastAt: string;
  unread: number;
}

/** Inbox line as the pages show it, with the other member's public face. */
export interface ConversationSummary extends InboxEntry {
  otherName: string;
  otherPhotoUrl?: string;
}

/** What the messaging pages may show of a member: never the rest of the member record. */
export interface MessageContact {
  id: string;
  name: string;
  photoUrl?: string;
}

/** RTDB keys may not hold `. # $ [ ] /`; member ids never do, but a forged id must not escape its node. */
const MEMBER_ID = /^[A-Za-z0-9_-]{1,128}$/;

export const isValidMemberId = (id: unknown): id is string => typeof id === 'string' && MEMBER_ID.test(id);

/** Same rule for any record id taken from a URL or a form (a trace id). */
export const isValidRecordId = isValidMemberId;

/** Same id for both members, whoever writes first. */
export function conversationId(a: string, b: string): string {
  if (!isValidMemberId(a) || !isValidMemberId(b)) throw new Error('Invalid member id.');
  if (a === b) throw new Error('A conversation needs two different members.');
  return a < b ? `${a}__${b}` : `${b}__${a}`;
}

/** One line, at most PREVIEW_LENGTH characters, for the inbox. */
export function previewOf(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > PREVIEW_LENGTH ? `${line.slice(0, PREVIEW_LENGTH - 1).trimEnd()}…` : line;
}

export const SendMessageSchema = z.object({
  recipientId: z.string().refine(isValidMemberId, 'Destinataire inconnu.'),
  text: z
    .string()
    .trim()
    .min(1, 'Écrivez votre message.')
    .max(MESSAGE_MAX_LENGTH, `Votre message dépasse ${MESSAGE_MAX_LENGTH.toLocaleString('fr-BE')} caractères.`),
  traceId: z.string().refine(isValidRecordId, 'Parcours inconnu.').optional(),
});

export type SendMessageInput = z.infer<typeof SendMessageSchema>;
