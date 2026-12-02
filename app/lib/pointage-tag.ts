/**
 * Pointage tag: the URL a member's NFC tag (and QR code) carries, and how a captain's phone reads it.
 *
 * Format: `<origin>/admin/pointage-express?memberId=<id>&sig=<signature>`.
 * - `sig` is the first 16 bytes of an HMAC-SHA256 of the member id, in base64url (22 characters),
 *   computed on the server (app/lib/pointage-tag-server.ts). The URL stays short: an NTAG213 holds
 *   144 bytes, this URL takes about 100.
 * - A link without `sig` is the older unsigned form (`?memberId=…&name=…&group=…`). It still opens
 *   the pointage for a logged-in captain, but the NFC scan mode refuses it.
 *
 * This file runs in the browser and on the server: no Node API here.
 */

export const POINTAGE_TAG_PATH = '/admin/pointage-express';

/** Characters of a tag signature: 16 bytes in base64url, without padding. */
export const TAG_SIGNATURE_LENGTH = 22;

/** Same shape as RecordIdSchema (app/lib/validation.ts). */
const MEMBER_ID_RE = /^[\w-]{1,128}$/;
const SIGNATURE_RE = /^[A-Za-z0-9_-]{22}$/;

/** What a tag or QR code says: the member, and the signature when it has one. */
export interface PointageTagRef {
  memberId: string;
  sig: string | null;
}

export function isTagSignature(value: unknown): value is string {
  return typeof value === 'string' && SIGNATURE_RE.test(value);
}

/** The URL written on a tag and encoded in the QR code of a member's pass. */
export function buildPointageTagUrl(origin: string, memberId: string, sig: string): string {
  const base = origin.replace(/\/+$/, '');
  return `${base}${POINTAGE_TAG_PATH}?memberId=${encodeURIComponent(memberId)}&sig=${encodeURIComponent(sig)}`;
}

/**
 * Reads a pointage URL (a tag, a QR code or the address bar). `null` when it is not a pointage link
 * or has no usable member id. A malformed `sig` is read as «no signature»: the server decides.
 * The origin is not checked: only the member id and the signature leave this function, and the
 * server verifies the signature.
 */
export function parsePointageTagUrl(raw: string): PointageTagRef | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.pathname.replace(/\/+$/, '') !== POINTAGE_TAG_PATH) return null;

  const memberId = url.searchParams.get('memberId');
  if (!memberId || !MEMBER_ID_RE.test(memberId)) return null;
  const sig = url.searchParams.get('sig');
  return { memberId, sig: isTagSignature(sig) ? sig : null };
}

/** The part of a Web NFC `NDEFRecord` this file reads (the DOM lib has no NFC types). */
export interface NdefRecordLike {
  recordType: string;
  data?: DataView | null;
  encoding?: string | null;
}

/** Texts of a tag's URL and text records, in order. Other record types are skipped. */
export function textsFromNdefRecords(records: ArrayLike<NdefRecordLike>): string[] {
  const texts: string[] = [];
  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    if (!record.data) continue;
    if (record.recordType === 'url' || record.recordType === 'absolute-url') {
      texts.push(new TextDecoder().decode(record.data));
    } else if (record.recordType === 'text') {
      try {
        texts.push(new TextDecoder(record.encoding || 'utf-8').decode(record.data));
      } catch {
        // unknown text encoding: not ours
      }
    }
  }
  return texts;
}

/** The pointage link a tag carries: the first of its records that is one. */
export function tagFromNdefRecords(records: ArrayLike<NdefRecordLike>): PointageTagRef | null {
  for (const text of textsFromNdefRecords(records)) {
    const ref = parsePointageTagUrl(text);
    if (ref) return ref;
  }
  return null;
}

/** Bytes a URL record takes on a tag (record header + URI identifier + the URL), to check a tag's capacity. */
export function ndefUrlRecordSize(url: string): number {
  // Short record: flags, type length, payload length, type "U", identifier code, then the URL.
  return 5 + new TextEncoder().encode(url).length;
}

/** Usable bytes on an NTAG213, the smallest tag sold (144 bytes minus the TLV wrapper). */
export const NTAG213_CAPACITY = 137;
