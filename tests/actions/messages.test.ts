import { beforeEach, describe, expect, it, vi } from 'vitest';

const getSessionUser = vi.fn();
const getMember = vi.fn();
const getTrace = vi.fn();
const sendDirectMessage = vi.fn();
const getThread = vi.fn();
const markConversationRead = vi.fn();
const countUnread = vi.fn();
const notifyMemberInBackground = vi.fn();
const revalidatePath = vi.fn();

vi.mock('next/cache', () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
}));
vi.mock('@/app/lib/auth/session', () => ({
  getSessionUser: (...a: unknown[]) => getSessionUser(...a),
}));
vi.mock('@/app/lib/firebase', () => ({
  getMember: (...a: unknown[]) => getMember(...a),
  getTrace: (...a: unknown[]) => getTrace(...a),
}));
vi.mock('@/app/lib/firebase/messages', () => ({
  sendDirectMessage: (...a: unknown[]) => sendDirectMessage(...a),
  getThread: (...a: unknown[]) => getThread(...a),
  markConversationRead: (...a: unknown[]) => markConversationRead(...a),
  countUnread: (...a: unknown[]) => countUnread(...a),
}));
vi.mock('@/app/lib/push/send', () => ({
  notifyMemberInBackground: (...a: unknown[]) => notifyMemberInBackground(...a),
}));

import { getThreadAction, getUnreadCountAction, sendMessageAction } from '@/app/actions/messages';

const julie = { id: 'member_julie', name: 'Julie Renard', role: ['Member'], isAdmin: false, email: null, iat: 0, exp: 0 };

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
}

describe('sendMessageAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSessionUser.mockResolvedValue(julie);
    getMember.mockResolvedValue({ id: 'member_paul', name: 'Paul Lambert' });
    getTrace.mockResolvedValue({ id: 'trace_mehaigne', name: 'Boucle Méhaigne' });
    sendDirectMessage.mockImplementation(async (input) => ({
      id: '-k1',
      senderId: input.senderId,
      text: input.text,
      createdAt: '2026-12-07T09:00:00.000Z',
      ...(input.trace ? { trace: input.trace } : {}),
    }));
  });

  it('refuses a visitor without writing anything', async () => {
    getSessionUser.mockResolvedValue(null);
    const result = await sendMessageAction(form({ recipientId: 'member_paul', text: 'Salut' }));
    expect(result).toEqual({ ok: false, error: 'Connectez-vous pour envoyer un message.' });
    expect(sendDirectMessage).not.toHaveBeenCalled();
  });

  it('always sends as the session member, whatever the form says', async () => {
    const result = await sendMessageAction(
      form({ recipientId: 'member_paul', text: '  On roule samedi ?  ', senderId: 'member_president' })
    );
    expect(result.ok).toBe(true);
    expect(sendDirectMessage).toHaveBeenCalledWith({
      senderId: 'member_julie',
      recipientId: 'member_paul',
      text: 'On roule samedi ?',
      trace: undefined,
    });
    expect(revalidatePath).toHaveBeenCalledWith('/messages');
  });

  it('pushes a notification to the recipient only, opening the conversation with the sender', async () => {
    await sendMessageAction(form({ recipientId: 'member_paul', text: 'On roule samedi ?' }));
    expect(notifyMemberInBackground).toHaveBeenCalledWith('member_paul', 'prive', {
      title: 'Julie Renard',
      body: 'On roule samedi ?',
      url: '/messages/member_julie',
    });
  });

  it('attaches a trace with the catalogue name, never one sent by the browser', async () => {
    const result = await sendMessageAction(
      form({ recipientId: 'member_paul', text: 'Boueux ?', traceId: 'trace_mehaigne', traceName: 'Faux nom' })
    );
    expect(sendDirectMessage).toHaveBeenCalledWith(
      expect.objectContaining({ trace: { id: 'trace_mehaigne', name: 'Boucle Méhaigne' } })
    );
    expect(result).toMatchObject({ ok: true, message: { trace: { name: 'Boucle Méhaigne' } } });
  });

  it.each([
    [{ recipientId: 'member_paul', text: '   ' }, 'Écrivez votre message.'],
    [{ recipientId: 'member_paul', text: 'x'.repeat(2001) }, 'Votre message dépasse'],
    [{ recipientId: '../members', text: 'Salut' }, 'Destinataire inconnu.'],
    [{ recipientId: 'member_julie', text: 'Salut' }, 'Vous ne pouvez pas vous écrire à vous-même.'],
  ])('refuses %o', async (fields, message) => {
    const result = await sendMessageAction(form(fields));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain(message);
    expect(sendDirectMessage).not.toHaveBeenCalled();
  });

  it('refuses a recipient or a trace that does not exist', async () => {
    getMember.mockResolvedValueOnce(null);
    expect(await sendMessageAction(form({ recipientId: 'member_gone', text: 'Salut' }))).toEqual({
      ok: false,
      error: 'Ce membre n’existe plus.',
    });
    getTrace.mockResolvedValueOnce(null);
    expect(await sendMessageAction(form({ recipientId: 'member_paul', text: 'Salut', traceId: 'trace_gone' }))).toEqual({
      ok: false,
      error: 'Ce parcours n’existe plus.',
    });
    expect(sendDirectMessage).not.toHaveBeenCalled();
  });

  it('reports a storage failure without notifying anyone', async () => {
    sendDirectMessage.mockRejectedValueOnce(new Error('RTDB down'));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await sendMessageAction(form({ recipientId: 'member_paul', text: 'Salut' }));
    expect(result).toEqual({ ok: false, error: 'Votre message n’a pas pu être envoyé. Réessayez dans un instant.' });
    expect(notifyMemberInBackground).not.toHaveBeenCalled();
  });
});

describe('getThreadAction', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSessionUser.mockResolvedValue(julie);
    getThread.mockResolvedValue([{ id: '-k1', senderId: 'member_paul', text: 'Oui', createdAt: '2026-12-07T09:00:00Z' }]);
    markConversationRead.mockResolvedValue(true);
  });

  it('reads the session member’s side of the conversation and marks it read', async () => {
    const result = await getThreadAction('member_paul');
    expect(result).toMatchObject({ ok: true, messages: [{ id: '-k1' }] });
    expect(getThread).toHaveBeenCalledWith('member_julie', 'member_paul');
    expect(markConversationRead).toHaveBeenCalledWith('member_julie', 'member_paul');
  });

  it('refuses visitors, simulations, invalid ids and a conversation with oneself', async () => {
    expect((await getThreadAction('member_julie')).ok).toBe(false);
    expect((await getThreadAction('a/b')).ok).toBe(false);
    expect((await getThreadAction(42)).ok).toBe(false);
    getSessionUser.mockResolvedValue({ ...julie, simulatedBy: { id: 'admin_1', name: 'Admin' } });
    expect((await getThreadAction('member_paul')).ok).toBe(false);
    getSessionUser.mockResolvedValue(null);
    expect((await getThreadAction('member_paul')).ok).toBe(false);
    expect(getThread).not.toHaveBeenCalled();
  });
});

describe('getUnreadCountAction', () => {
  beforeEach(() => vi.clearAllMocks());

  it('is 0 for a visitor, simulation and on a storage error', async () => {
    getSessionUser.mockResolvedValue(null);
    expect(await getUnreadCountAction()).toBe(0);
    getSessionUser.mockResolvedValue({ ...julie, simulatedBy: { id: 'admin_1', name: 'Admin' } });
    expect(await getUnreadCountAction()).toBe(0);
    expect(countUnread).not.toHaveBeenCalled();
    getSessionUser.mockResolvedValue(julie);
    countUnread.mockRejectedValueOnce(new Error('down'));
    expect(await getUnreadCountAction()).toBe(0);
  });

  it('counts the session member’s unread messages', async () => {
    getSessionUser.mockResolvedValue(julie);
    countUnread.mockResolvedValue(4);
    expect(await getUnreadCountAction()).toBe(4);
    expect(countUnread).toHaveBeenCalledWith('member_julie');
  });
});
