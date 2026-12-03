/** The one fallback picture of a member without a photo (a file of `public/images`). */
export const DEFAULT_AVATAR_URL = '/images/default-avatar.svg';

/** Initials of a name ("Julie Renard" → "JR"), "CC" for an empty one. */
export function memberInitials(name: string): string {
  if (!name) return 'CC';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CC';
  if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** True for a stored URL that is a real photo: not empty, not a placeholder, not the default avatar. */
export function isRealPhotoUrl(url?: string | null): url is string {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  return !(
    !trimmed ||
    trimmed.includes('placehold') ||
    trimmed.includes('via.placeholder') ||
    trimmed.includes('default-avatar') ||
    trimmed === 'null' ||
    trimmed === 'undefined'
  );
}

/**
 * Rows that carry a copy of the member's photo (poll answers, reviews) with the member's CURRENT photo.
 * The copy is taken from the login cookie at write time, so it stays on the default avatar after the
 * member adds a photo. A member no longer in the list keeps the stored copy.
 */
export function withLivePhotos<T extends { memberId?: string; memberPhotoUrl?: string }>(
  rows: readonly T[],
  members: readonly { id: string; photoUrl?: string }[]
): T[] {
  const photoById = new Map(members.map((m) => [m.id, m.photoUrl]));
  return rows.map((row) =>
    row.memberId && photoById.has(row.memberId) ? { ...row, memberPhotoUrl: photoById.get(row.memberId) } : row
  );
}

/**
 * Photo to put in a session or a record: the member's real photo, else the default avatar.
 * Records created before the fix hold `/images/default-avatar.png`, a file that never existed:
 * it reads as « no photo » and becomes the working default.
 */
export function avatarUrlOrDefault(url?: string | null): string {
  return isRealPhotoUrl(url) ? url.trim() : DEFAULT_AVATAR_URL;
}
