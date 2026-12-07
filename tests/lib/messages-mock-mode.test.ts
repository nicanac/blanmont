import { describe, expect, it, vi } from 'vitest';
import * as adminModule from '@/app/lib/firebase/admin';
import { isMockMode } from '@/app/lib/firebase/client';
import { countUnread, getThread, listInbox, sendDirectMessage } from '@/app/lib/firebase/messages';

describe('private messages without Firebase (mock mode, local dev)', () => {
  it('keeps messages in memory and never calls the Admin SDK', async () => {
    expect(isMockMode).toBe(true);
    const admin = vi.spyOn(adminModule, 'getAdminDatabase').mockImplementation(() => {
      throw new Error('Admin SDK must not be used in mock mode');
    });

    await sendDirectMessage({ senderId: 'mock_a', recipientId: 'mock_b', text: 'Hello' });
    expect(await countUnread('mock_b')).toBe(1);
    expect((await listInbox('mock_a'))[0]).toMatchObject({ otherId: 'mock_b', unread: 0 });
    expect((await getThread('mock_b', 'mock_a')).map((m) => m.text)).toEqual(['Hello']);
    expect(admin).not.toHaveBeenCalled();
  });
});
