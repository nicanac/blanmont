/**
 * Private messages between members: storage (docs/messaging.md). Server only, Admin SDK:
 * the RTDB rules deny every client, so a member reads and writes only through the server
 * actions in app/actions/messages.ts, which always act as the session member.
 */
import { ServerValue } from 'firebase-admin/database';
import { getAdminDatabase } from './admin';
import { isMockMode } from './client';
import { createMemoryRtdb, type MemoryRtdb } from './memory-rtdb';
import {
  THREAD_PAGE_SIZE,
  conversationId,
  previewOf,
  type DirectMessage,
  type InboxEntry,
  type MessageTraceRef,
} from '../messages/model';

const MESSAGES = 'messages';
const INBOX = 'inbox';

const memoryKey = Symbol.for('blanmont.messages.memory-rtdb');

/**
 * The Admin RTDB, or in mock mode (no Firebase configured: local dev) an in-memory tree kept
 * across hot reloads, so the pages work without touching any real data.
 */
function db(): Pick<MemoryRtdb, 'ref'> {
  if (!isMockMode) return getAdminDatabase() as unknown as Pick<MemoryRtdb, 'ref'>;
  const store = globalThis as typeof globalThis & { [memoryKey]?: MemoryRtdb };
  return (store[memoryKey] ??= createMemoryRtdb());
}

interface StoredMessage {
  senderId: string;
  text: string;
  createdAt: string;
  traceId?: string;
  traceName?: string;
}

function toMessage(id: string, raw: StoredMessage): DirectMessage {
  const message: DirectMessage = { id, senderId: raw.senderId, text: raw.text, createdAt: raw.createdAt };
  if (raw.traceId) message.trace = { id: raw.traceId, name: raw.traceName || 'Parcours' };
  return message;
}

export interface SendDirectMessageInput {
  senderId: string;
  recipientId: string;
  text: string;
  trace?: MessageTraceRef;
  /** For tests. */
  now?: Date;
}

/**
 * Writes the message and both inbox lines in one multi-path update, so a reader never sees a
 * message without its inbox line. The recipient's unread count goes up by one; the sender's
 * stays at zero (they just read the conversation).
 */
export async function sendDirectMessage(input: SendDirectMessageInput): Promise<DirectMessage> {
  const { senderId, recipientId, text, trace } = input;
  const cid = conversationId(senderId, recipientId);
  const database = db();
  const id = database.ref(`${MESSAGES}/${cid}`).push().key;
  if (!id) throw new Error('Could not allocate a message id.');

  const createdAt = (input.now ?? new Date()).toISOString();
  const stored: StoredMessage = { senderId, text, createdAt };
  if (trace) {
    stored.traceId = trace.id;
    stored.traceName = trace.name;
  }

  const lastText = previewOf(trace && !text ? trace.name : text);
  const senderSide = `${INBOX}/${senderId}/${recipientId}`;
  const recipientSide = `${INBOX}/${recipientId}/${senderId}`;

  await database.ref().update({
    [`${MESSAGES}/${cid}/${id}`]: stored,
    [`${senderSide}/lastText`]: lastText,
    [`${senderSide}/lastSenderId`]: senderId,
    [`${senderSide}/lastAt`]: createdAt,
    [`${senderSide}/unread`]: 0,
    [`${recipientSide}/lastText`]: lastText,
    [`${recipientSide}/lastSenderId`]: senderId,
    [`${recipientSide}/lastAt`]: createdAt,
    [`${recipientSide}/unread`]: ServerValue.increment(1),
  });

  return toMessage(id, stored);
}

/** The member's conversations, most recent first. */
export async function listInbox(memberId: string): Promise<InboxEntry[]> {
  const snap = await db().ref(`${INBOX}/${memberId}`).once('value');
  const raw = (snap.val() ?? {}) as Record<string, Partial<InboxEntry>>;
  return Object.entries(raw)
    .filter(([, entry]) => entry && typeof entry.lastAt === 'string')
    .map(([otherId, entry]) => ({
      otherId,
      lastText: String(entry.lastText ?? ''),
      lastSenderId: String(entry.lastSenderId ?? ''),
      lastAt: entry.lastAt as string,
      unread: Math.max(0, Number(entry.unread) || 0),
    }))
    .sort((a, b) => b.lastAt.localeCompare(a.lastAt));
}

/** Unread messages across all of the member's conversations (the navbar badge). */
export async function countUnread(memberId: string): Promise<number> {
  const inbox = await listInbox(memberId);
  return inbox.reduce((sum, entry) => sum + entry.unread, 0);
}

/** The newest THREAD_PAGE_SIZE messages between the two members, oldest first. */
export async function getThread(memberId: string, otherId: string): Promise<DirectMessage[]> {
  const cid = conversationId(memberId, otherId);
  const snap = await db()
    .ref(`${MESSAGES}/${cid}`)
    .orderByKey()
    .limitToLast(THREAD_PAGE_SIZE)
    .once('value');
  const messages: DirectMessage[] = [];
  snap.forEach((child) => {
    if (child.key) messages.push(toMessage(child.key, child.val() as StoredMessage));
    return false;
  });
  return messages;
}

/** Clears the member's unread count for one conversation. No-op when there is nothing unread. */
export async function markConversationRead(memberId: string, otherId: string): Promise<boolean> {
  conversationId(memberId, otherId); // validates both ids
  const ref = db().ref(`${INBOX}/${memberId}/${otherId}`);
  const entry = (await ref.once('value')).val() as Partial<InboxEntry> | null;
  if (!entry || !(Number(entry.unread) > 0)) return false;
  await ref.update({ unread: 0 });
  return true;
}
