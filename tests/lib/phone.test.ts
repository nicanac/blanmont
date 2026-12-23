import { describe, expect, it } from 'vitest';
import { isPhoneNumber } from '@/app/lib/phone';

describe('isPhoneNumber', () => {
  it.each(['0470 12 34 56', '+32 470 12 34 56', '0032470123456', '010/65.12.34', '+33 (0)6 12 34 56 78', '0470-12-34-56'])(
    'accepts %s',
    (n) => expect(isPhoneNumber(n)).toBe(true)
  );
  it.each(['', 'abc', '12', '0470 12 34 5x', '1234567', '0470123456047012345604701234'])('refuses « %s »', (n) =>
    expect(isPhoneNumber(n)).toBe(false)
  );
});
