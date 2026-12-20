/**
 * The member pass kept in localStorage so the QR code still opens at a departure with no network.
 *
 * Only what the offline QR and the card need is stored. GDPR Art. 9 health data (blood group) and the
 * emergency contact live in memory only, and every way in or out of the cache goes through here so that
 * no write path can forget it: the first load, an edit, a legacy entry written before this rule, logout.
 * What stays is the pointage signature (an HMAC bound to the member id that the captain's scanner checks;
 * it opens nothing else) and the card fields.
 */

/** The cache entry of the signed-in member's pass. */
export const LOCAL_STORAGE_PASS_KEY = 'cc_blanmont_member_pass_cache';

/** Key an older build used; logout still clears it so no old device keeps a copy. */
const LEGACY_PASS_KEY = 'ccb_member_pass';

/** Fields that never touch localStorage. */
const MEMORY_ONLY_FIELDS = ['bloodGroup', 'iceContactName', 'iceContactPhone', 'iceRelationship'] as const;

type MemoryOnlyField = (typeof MEMORY_ONLY_FIELDS)[number];

/** The pass without its memory-only fields (a copy: the input is not changed). */
export function offlineSafePass<T extends object>(pass: T): Omit<T, MemoryOnlyField> {
  const copy: Record<string, unknown> = { ...(pass as Record<string, unknown>) };
  for (const field of MEMORY_ONLY_FIELDS) delete copy[field];
  return copy as Omit<T, MemoryOnlyField>;
}

/** Stores the offline-safe part of the pass; storage errors (private mode, quota) are ignored. */
export function writeCachedPass(pass: { id: string }): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_PASS_KEY, JSON.stringify(offlineSafePass(pass)));
  } catch {
    // The pass still works online: the cache is a convenience.
  }
}

/**
 * The cached pass of `userId`, or null. An entry of another member is removed (a shared phone); an entry
 * written before the memory-only rule is rewritten without those fields on the spot.
 */
export function readCachedPass<T extends { id: string }>(userId: string): T | null {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_PASS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as T;
    if (!parsed || typeof parsed !== 'object' || parsed.id !== userId) {
      localStorage.removeItem(LOCAL_STORAGE_PASS_KEY);
      return null;
    }
    const safe = offlineSafePass(parsed);
    if (Object.keys(safe).length !== Object.keys(parsed).length) {
      localStorage.setItem(LOCAL_STORAGE_PASS_KEY, JSON.stringify(safe));
    }
    return safe as unknown as T;
  } catch {
    return null;
  }
}

/** Forgets the cached pass (logout): the current key and the legacy one. */
export function clearCachedPass(): void {
  try {
    localStorage.removeItem(LOCAL_STORAGE_PASS_KEY);
    localStorage.removeItem(LEGACY_PASS_KEY);
  } catch {
    // Storage unavailable (SSR, private mode): nothing was kept.
  }
}
