import { describe, expect, it } from 'vitest';
import { urlBase64ToBytes } from '@/app/lib/push/client';

describe('urlBase64ToBytes', () => {
  it('decodes a base64url VAPID key, padding and url alphabet included', () => {
    // "\xfb\xff" = "-_8" in base64url (no padding), "+/8=" in base64.
    expect([...urlBase64ToBytes('-_8')]).toEqual([0xfb, 0xff]);
    expect([...urlBase64ToBytes('aGk')]).toEqual([104, 105]);
  });
});
