import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/app/lib/firebase/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/app/lib/firebase/client')>()),
  isMockMode: false,
}));
import * as adminModule from '@/app/lib/firebase/admin';
import { createMemoryRtdb } from '@/app/lib/firebase/memory-rtdb';
import {
  countUnread,
  getThread,
  listInbox,
  markConversationRead,
  sendDirectMessage,
} from '@/app/lib/firebase/messages';
import { THREAD_PAGE_SIZE, conversationId, previewOf, PREVIEW_LENGTH } from '@/app/lib/messages/model';

/** Production code path (not mock mode), on the shared in-memory RTDB. */
function fakeRtdb() {
  const memory = createMemoryRtdb();
  vi.spyOn(adminModule, 'getAdminDatabase').mockReturnValue(memory as never);
  return memory;
}

const JULIE = 'member_julie';
const PAUL = 'member_paul';
const ANNE = 'member_anne';

describe('conversationId', () => {
  it('is the same whoever writes first', () => {
    expect(conversationId(JULIE, PAUL)).toBe(conversationId(PAUL, JULIE));
    expect(conversationId(JULIE, PAUL)).toBe('member_julie__member_paul');
  });

  it('refuses a conversation with oneself and ids that would escape the node', () => {
    expect(() => conversationId(JULIE, JULIE)).toThrow();
    expect(() => conversationId(JULIE, '../members')).toThrow();
    expect(() => conversationId('a.b', PAUL)).toThrow();
    expect(() => conversationId('', PAUL)).toThrow();
  });
});

describe('previewOf', () => {
  it('flattens lines and cuts long text with an ellipsis', () => {
    expect(previewOf('  Salut\n\nça roule ?  ')).toBe('Salut ça roule ?');
    const long = previewOf('a'.repeat(500));
    expect(long).toHaveLength(PREVIEW_LENGTH);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('private messages storage', () => {
  let db: ReturnType<typeof fakeRtdb>;
  beforeEach(() => {
    db = fakeRtdb();
  });
  afterEach(() => vi.restoreAllMocks());

  it('stores the message and both inbox lines; only the recipient gets an unread', async () => {
    const at = new Date('2026-12-07T09:00:00Z');
    const message = await sendDirectMessage({ senderId: JULIE, recipientId: PAUL, text: 'On roule samedi ?', now: at });

    expect(message).toMatchObject({ senderId: JULIE, text: 'On roule samedi ?', createdAt: at.toISOString() });
    expect(db.read(`messages/${conversationId(JULIE, PAUL)}/${message.id}`)).toEqual({
      senderId: JULIE,
      text: 'On roule samedi ?',
      createdAt: at.toISOString(),
    });
    expect(db.read(`inbox/${JULIE}/${PAUL}`)).toEqual({
      lastText: 'On roule samedi ?',
      lastSenderId: JULIE,
      lastAt: at.toISOString(),
      unread: 0,
    });
    expect(db.read(`inbox/${PAUL}/${JULIE}`)).toMatchObject({ lastSenderId: JULIE, unread: 1 });
  });

  it('counts every unread message and clears them when the conversation is read', async () => {
    await sendDirectMessage({ senderId: JULIE, recipientId: PAUL, text: 'Un' });
    await sendDirectMessage({ senderId: JULIE, recipientId: PAUL, text: 'Deux' });
    await sendDirectMessage({ senderId: ANNE, recipientId: PAUL, text: 'Trois' });

    expect(await countUnread(PAUL)).toBe(3);
    expect(await markConversationRead(PAUL, JULIE)).toBe(true);
    expect(await countUnread(PAUL)).toBe(1);
    expect(await markConversationRead(PAUL, JULIE)).toBe(false);
    // Reading never creates an inbox line for a conversation that does not exist.
    expect(await markConversationRead(PAUL, 'member_nobody')).toBe(false);
    expect(db.read(`inbox/${PAUL}/member_nobody`)).toBeUndefined();
  });

  it('a reply resets the replier’s unread count and moves the conversation to the top', async () => {
    await sendDirectMessage({ senderId: JULIE, recipientId: PAUL, text: 'Salut', now: new Date('2026-12-01T08:00:00Z') });
    await sendDirectMessage({ senderId: ANNE, recipientId: PAUL, text: 'Hello', now: new Date('2026-12-02T08:00:00Z') });
    await sendDirectMessage({ senderId: PAUL, recipientId: JULIE, text: 'Oui !', now: new Date('2026-12-03T08:00:00Z') });

    const inbox = await listInbox(PAUL);
    expect(inbox.map((e) => e.otherId)).toEqual([JULIE, ANNE]);
    expect(inbox[0]).toMatchObject({ lastText: 'Oui !', lastSenderId: PAUL, unread: 0 });
    expect(inbox[1]).toMatchObject({ unread: 1 });
  });

  it('keeps the trace a message is about', async () => {
    const message = await sendDirectMessage({
      senderId: JULIE,
      recipientId: PAUL,
      text: 'Le passage à Huppaye est boueux ?',
      trace: { id: 'trace_mehaigne', name: 'Boucle Méhaigne' },
    });
    expect(message.trace).toEqual({ id: 'trace_mehaigne', name: 'Boucle Méhaigne' });
    const [read] = await getThread(PAUL, JULIE);
    expect(read.trace).toEqual({ id: 'trace_mehaigne', name: 'Boucle Méhaigne' });
  });

  it('returns the thread oldest first, limited to the newest page', async () => {
    for (let i = 0; i < THREAD_PAGE_SIZE + 5; i += 1) {
      await sendDirectMessage({ senderId: i % 2 ? JULIE : PAUL, recipientId: i % 2 ? PAUL : JULIE, text: `m${i}` });
    }
    const thread = await getThread(JULIE, PAUL);
    expect(thread).toHaveLength(THREAD_PAGE_SIZE);
    expect(thread[0].text).toBe('m5');
    expect(thread.at(-1)?.text).toBe(`m${THREAD_PAGE_SIZE + 4}`);
  });

  it('an empty inbox is an empty list', async () => {
    expect(await listInbox(ANNE)).toEqual([]);
    expect(await countUnread(ANNE)).toBe(0);
    expect(await getThread(ANNE, JULIE)).toEqual([]);
  });
});
