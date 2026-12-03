import { describe, it, expect, afterEach, vi } from 'vitest';
import {
  NTAG213_CAPACITY,
  buildPointageTagUrl,
  isTagSignature,
  ndefUrlRecordSize,
  parsePointageTagUrl,
  tagFromNdefRecords,
  textsFromNdefRecords,
  type NdefRecordLike,
} from '@/app/lib/pointage-tag';
import {
  MIN_TAG_SECRET_LENGTH,
  isTagSigningConfigured,
  signMemberTag,
  verifyMemberTag,
} from '@/app/lib/pointage-tag-server';
import { SITE_URL } from '@/app/constants/site';

// A local test value, not a real key.
const SECRET = 'test-secret-0123456789-abcdefghijklmnopqrstuvwxyz';
const MEMBER_ID = '-OxYz1AbCdEfGhIjKlMn';

const bytes = (text: string): DataView => {
  const encoded = new TextEncoder().encode(text);
  return new DataView(encoded.buffer, encoded.byteOffset, encoded.byteLength);
};
const urlRecord = (url: string): NdefRecordLike => ({ recordType: 'url', data: bytes(url) });

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('badge epoch', () => {
  it('epoch 0 signs exactly what tags written before the epoch existed carry', () => {
    // Computed with the original algorithm (HMAC-SHA256 of the domain + id, 16 bytes, base64url): a tag
    // written today must never stop working because of this feature.
    expect(signMemberTag('member_abc123', 'k'.repeat(32))).toBe('WC7Hbf-ZHSJ7wcPWPDi92Q');
    expect(signMemberTag('member_abc123', 'k'.repeat(32), 0)).toBe('WC7Hbf-ZHSJ7wcPWPDi92Q');
  });

  it('gives every epoch its own signature', () => {
    const sigs = [0, 1, 2, 3].map((epoch) => signMemberTag(MEMBER_ID, SECRET, epoch));
    expect(new Set(sigs).size).toBe(4);
  });

  it('verifies a signature only for the epoch it was made for', () => {
    const old = signMemberTag(MEMBER_ID, SECRET, 0);
    const fresh = signMemberTag(MEMBER_ID, SECRET, 1);
    expect(verifyMemberTag(MEMBER_ID, old, SECRET, 0)).toEqual({ ok: true });
    expect(verifyMemberTag(MEMBER_ID, old, SECRET, 1)).toEqual({ ok: false, reason: 'invalid' });
    expect(verifyMemberTag(MEMBER_ID, fresh, SECRET, 1)).toEqual({ ok: true });
    expect(verifyMemberTag(MEMBER_ID, fresh, SECRET)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('keeps ids and epochs apart: id "a" at epoch 12 is not id "a:e1" or "a1" at another epoch', () => {
    expect(signMemberTag('a', SECRET, 12)).not.toBe(signMemberTag('a1', SECRET, 2));
  });
});

describe('signMemberTag / verifyMemberTag', () => {
  it('signs a member id with 22 base64url characters, the same every time', () => {
    const sig = signMemberTag(MEMBER_ID, SECRET);
    expect(sig).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(isTagSignature(sig)).toBe(true);
    expect(signMemberTag(MEMBER_ID, SECRET)).toBe(sig);
  });

  it('gives each member and each key its own signature', () => {
    const sig = signMemberTag(MEMBER_ID, SECRET);
    expect(signMemberTag('other-member', SECRET)).not.toBe(sig);
    expect(signMemberTag(MEMBER_ID, `${SECRET}x`)).not.toBe(sig);
  });

  it('verifies a genuine signature', () => {
    const sig = signMemberTag(MEMBER_ID, SECRET);
    expect(verifyMemberTag(MEMBER_ID, sig, SECRET)).toEqual({ ok: true });
  });

  it('refuses a signature made for another member', () => {
    const sig = signMemberTag('other-member', SECRET);
    expect(verifyMemberTag(MEMBER_ID, sig, SECRET)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses a signature made with another key', () => {
    const sig = signMemberTag(MEMBER_ID, 'another-secret-0123456789-abcdefghijklmnop');
    expect(verifyMemberTag(MEMBER_ID, sig, SECRET)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('refuses a tampered, truncated or malformed signature', () => {
    const sig = signMemberTag(MEMBER_ID, SECRET) as string;
    const flipped = `${sig.slice(0, -1)}${sig.endsWith('A') ? 'B' : 'A'}`;
    expect(verifyMemberTag(MEMBER_ID, flipped, SECRET)).toEqual({ ok: false, reason: 'invalid' });
    expect(verifyMemberTag(MEMBER_ID, sig.slice(0, 10), SECRET)).toEqual({ ok: false, reason: 'invalid' });
    expect(verifyMemberTag(MEMBER_ID, 12345, SECRET)).toEqual({ ok: false, reason: 'invalid' });
    expect(verifyMemberTag(MEMBER_ID, `${sig}extra`, SECRET)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('reports a missing signature', () => {
    expect(verifyMemberTag(MEMBER_ID, undefined, SECRET)).toEqual({ ok: false, reason: 'missing' });
    expect(verifyMemberTag(MEMBER_ID, null, SECRET)).toEqual({ ok: false, reason: 'missing' });
    expect(verifyMemberTag(MEMBER_ID, '', SECRET)).toEqual({ ok: false, reason: 'missing' });
  });

  it('fails closed without a key: nothing is signed, nothing verifies', () => {
    expect(signMemberTag(MEMBER_ID, null)).toBeNull();
    const sig = signMemberTag(MEMBER_ID, SECRET);
    expect(verifyMemberTag(MEMBER_ID, sig, null)).toEqual({ ok: false, reason: 'not-configured' });
  });

  it('reads the key from POINTAGE_TAG_SECRET and treats a short one as unset', () => {
    vi.stubEnv('POINTAGE_TAG_SECRET', '');
    expect(isTagSigningConfigured()).toBe(false);
    expect(signMemberTag(MEMBER_ID)).toBeNull();

    vi.stubEnv('POINTAGE_TAG_SECRET', 'x'.repeat(MIN_TAG_SECRET_LENGTH - 1));
    expect(isTagSigningConfigured()).toBe(false);
    expect(verifyMemberTag(MEMBER_ID, 'A'.repeat(22))).toEqual({ ok: false, reason: 'not-configured' });

    vi.stubEnv('POINTAGE_TAG_SECRET', SECRET);
    expect(isTagSigningConfigured()).toBe(true);
    const sig = signMemberTag(MEMBER_ID);
    expect(sig).toBe(signMemberTag(MEMBER_ID, SECRET));
    expect(verifyMemberTag(MEMBER_ID, sig)).toEqual({ ok: true });
  });
});

describe('buildPointageTagUrl / parsePointageTagUrl', () => {
  const sig = signMemberTag(MEMBER_ID, SECRET) as string;

  it('builds the link and reads it back', () => {
    const url = buildPointageTagUrl('https://blanmont.example', MEMBER_ID, sig);
    expect(url).toBe(`https://blanmont.example/admin/pointage-express?memberId=${MEMBER_ID}&sig=${sig}`);
    expect(parsePointageTagUrl(url)).toEqual({ memberId: MEMBER_ID, sig });
  });

  it('ignores a trailing slash on the origin', () => {
    expect(buildPointageTagUrl('https://blanmont.example/', MEMBER_ID, sig)).toBe(
      `https://blanmont.example/admin/pointage-express?memberId=${MEMBER_ID}&sig=${sig}`
    );
  });

  it('reads an older unsigned QR link as a member without signature', () => {
    const legacy = 'https://blanmont.example/admin/pointage-express?memberId=mem-1&name=Alice%20Durand&group=B';
    expect(parsePointageTagUrl(legacy)).toEqual({ memberId: 'mem-1', sig: null });
  });

  it('reads a malformed signature as no signature', () => {
    expect(parsePointageTagUrl('https://x.example/admin/pointage-express?memberId=mem-1&sig=short')).toEqual({
      memberId: 'mem-1',
      sig: null,
    });
  });

  it('accepts a trailing slash on the path and a local origin', () => {
    expect(parsePointageTagUrl(`http://localhost:3000/admin/pointage-express/?memberId=mem-1&sig=${sig}`)).toEqual({
      memberId: 'mem-1',
      sig,
    });
  });

  it('refuses what is not a pointage link', () => {
    expect(parsePointageTagUrl('')).toBeNull();
    expect(parsePointageTagUrl('not a url')).toBeNull();
    expect(parsePointageTagUrl('/admin/pointage-express?memberId=mem-1')).toBeNull();
    expect(parsePointageTagUrl('https://x.example/profile/pass?memberId=mem-1')).toBeNull();
    expect(parsePointageTagUrl('https://x.example/admin/pointage-express')).toBeNull();
    expect(parsePointageTagUrl('https://x.example/admin/pointage-express?memberId=')).toBeNull();
    expect(parsePointageTagUrl('https://x.example/admin/pointage-express?memberId=a%2Fb')).toBeNull();
    expect(parsePointageTagUrl('javascript:alert(1)//admin/pointage-express?memberId=mem-1')).toBeNull();
    expect(parsePointageTagUrl('ftp://x.example/admin/pointage-express?memberId=mem-1')).toBeNull();
  });

  it('fits an NTAG213 with the production origin and a 20-character member id', () => {
    const url = buildPointageTagUrl(SITE_URL, MEMBER_ID, sig);
    expect(ndefUrlRecordSize(url)).toBeLessThanOrEqual(NTAG213_CAPACITY);
  });
});

describe('reading NDEF records', () => {
  const sig = signMemberTag(MEMBER_ID, SECRET) as string;
  const url = buildPointageTagUrl('https://blanmont.example', MEMBER_ID, sig);

  it('reads the link of a URL record', () => {
    expect(tagFromNdefRecords([urlRecord(url)])).toEqual({ memberId: MEMBER_ID, sig });
  });

  it('reads the link of an absolute-url and of a text record', () => {
    expect(tagFromNdefRecords([{ recordType: 'absolute-url', data: bytes(url) }])).toEqual({ memberId: MEMBER_ID, sig });
    expect(tagFromNdefRecords([{ recordType: 'text', data: bytes(url), encoding: 'utf-8' }])).toEqual({
      memberId: MEMBER_ID,
      sig,
    });
  });

  it('takes the first record that is a pointage link, skipping the others', () => {
    const records: NdefRecordLike[] = [
      { recordType: 'mime', data: bytes('application/json') },
      urlRecord('https://other.example/page'),
      urlRecord(url),
    ];
    expect(textsFromNdefRecords(records)).toEqual(['https://other.example/page', url]);
    expect(tagFromNdefRecords(records)).toEqual({ memberId: MEMBER_ID, sig });
  });

  it('returns null for an empty tag, a record without data or a foreign tag', () => {
    expect(tagFromNdefRecords([])).toBeNull();
    expect(tagFromNdefRecords([{ recordType: 'url', data: null }])).toBeNull();
    expect(tagFromNdefRecords([urlRecord('https://other.example/page')])).toBeNull();
  });

  it('survives a text record in an encoding the browser does not know', () => {
    expect(tagFromNdefRecords([{ recordType: 'text', data: bytes(url), encoding: 'x-unknown-9' }])).toBeNull();
  });
});
