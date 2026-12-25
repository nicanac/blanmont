import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as sessionModule from '@/app/lib/auth/session';
import * as firebaseModule from '@/app/lib/firebase';
import * as messagesModule from '@/app/lib/firebase/messages';
import MessagesPage from '@/app/messages/page';
import ConversationPage, { generateMetadata } from '@/app/messages/[memberId]/page';

vi.mock('next/navigation', () => ({
  usePathname: () => '/',
  redirect: vi.fn((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  }),
  notFound: vi.fn(() => {
    throw new Error('NOT_FOUND');
  }),
}));

vi.mock('@/app/messages/[memberId]/Thread', () => ({
  default: () => null,
}));

describe('Messages privacy & View-As guards', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('generateMetadata does not fetch member details when unauthenticated or simulating', async () => {
    const getMemberSpy = vi.spyOn(firebaseModule, 'getMember').mockResolvedValue({
      id: 'm2',
      name: 'Secret Rider',
      role: ['Member'],
      bio: '',
      photoUrl: '',
    });

    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValueOnce(null);
    const guestMeta = await generateMetadata({ params: Promise.resolve({ memberId: 'm2' }) });
    expect(guestMeta.title).toBe('Messages');

    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValueOnce({
      id: 'm1',
      name: 'Rider',
      email: null,
      role: ['Member'],
      isAdmin: false,
      simulatedBy: { id: 'admin-1', name: 'Admin' },
      iat: 0,
      exp: 9999999999,
    });
    const simMeta = await generateMetadata({ params: Promise.resolve({ memberId: 'm2' }) });
    expect(simMeta.title).toBe('Messages');
    expect(getMemberSpy).not.toHaveBeenCalled();
  });

  it('blocks inbox and thread reads while an admin simulates another member', async () => {
    const inboxSpy = vi.spyOn(messagesModule, 'listInbox');
    const threadSpy = vi.spyOn(messagesModule, 'getThread');
    const readSpy = vi.spyOn(messagesModule, 'markConversationRead');

    vi.spyOn(sessionModule, 'getSessionUser').mockResolvedValue({
      id: 'm1',
      name: 'Rider',
      email: null,
      role: ['Member'],
      isAdmin: false,
      simulatedBy: { id: 'admin-1', name: 'Admin' },
      iat: 0,
      exp: 9999999999,
    });

    const inboxHtml = renderToStaticMarkup(
      await MessagesPage({ searchParams: Promise.resolve({}) })
    );
    expect(inboxHtml).toContain('Messagerie privée inaccessible en mode simulation');

    const threadHtml = renderToStaticMarkup(
      await ConversationPage({
        params: Promise.resolve({ memberId: 'm2' }),
        searchParams: Promise.resolve({}),
      })
    );
    expect(threadHtml).toContain('Conversation privée masquée en mode simulation');
    expect(inboxSpy).not.toHaveBeenCalled();
    expect(threadSpy).not.toHaveBeenCalled();
    expect(readSpy).not.toHaveBeenCalled();
  });
});
