// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  LOCAL_STORAGE_PASS_KEY,
  clearCachedPass,
  offlineSafePass,
  readCachedPass,
  writeCachedPass,
} from '@/app/lib/member-pass-cache';

const FULL = {
  id: 'member-1',
  name: 'Nicolas Bruyère',
  phone: '0470 00 00 00',
  pointageSig: 'sig-abc',
  ffbcLicenseNumber: 'BE123',
  bloodGroup: 'O+',
  iceContactName: 'Anne',
  iceContactPhone: '0471 00 00 00',
  iceRelationship: 'Épouse',
};

function stored(): Record<string, unknown> | null {
  const raw = localStorage.getItem(LOCAL_STORAGE_PASS_KEY);
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
}

describe('member pass offline cache (GDPR Art. 9 data stays in memory)', () => {
  beforeEach(() => localStorage.clear());

  it('drops the blood group and the emergency contact, keeps the card and the pointage signature', () => {
    const safe = offlineSafePass(FULL);
    expect(safe).toEqual({
      id: 'member-1',
      name: 'Nicolas Bruyère',
      phone: '0470 00 00 00',
      pointageSig: 'sig-abc',
      ffbcLicenseNumber: 'BE123',
    });
    expect(FULL.bloodGroup).toBe('O+'); // the in-memory pass is untouched
  });

  it('writes only the offline-safe part, for the first load and for an edit alike', () => {
    writeCachedPass(FULL);
    const first = stored();
    expect(first).not.toHaveProperty('bloodGroup');
    expect(first).not.toHaveProperty('iceContactPhone');
    expect(first?.pointageSig).toBe('sig-abc');

    writeCachedPass({ ...FULL, bloodGroup: 'AB-', iceContactName: 'Paul' });
    expect(JSON.stringify(stored())).not.toMatch(/AB-|Paul/);
  });

  it('strips a legacy entry written before the rule, and rewrites it in storage', () => {
    localStorage.setItem(LOCAL_STORAGE_PASS_KEY, JSON.stringify(FULL));
    const pass = readCachedPass<typeof FULL>('member-1');
    expect(pass).not.toBeNull();
    expect(pass).not.toHaveProperty('bloodGroup');
    expect(pass?.pointageSig).toBe('sig-abc');
    expect(stored()).not.toHaveProperty('bloodGroup');
    expect(stored()).not.toHaveProperty('iceContactName');
  });

  it("removes another member's entry instead of showing it", () => {
    writeCachedPass({ ...FULL, id: 'member-2' });
    expect(readCachedPass('member-1')).toBeNull();
    expect(localStorage.getItem(LOCAL_STORAGE_PASS_KEY)).toBeNull();
  });

  it('answers null for a missing or corrupt entry', () => {
    expect(readCachedPass('member-1')).toBeNull();
    localStorage.setItem(LOCAL_STORAGE_PASS_KEY, '{not json');
    expect(readCachedPass('member-1')).toBeNull();
  });

  it('logout clears the current key and the legacy one', () => {
    writeCachedPass(FULL);
    localStorage.setItem('ccb_member_pass', JSON.stringify(FULL));
    clearCachedPass();
    expect(localStorage.getItem(LOCAL_STORAGE_PASS_KEY)).toBeNull();
    expect(localStorage.getItem('ccb_member_pass')).toBeNull();
  });
});
