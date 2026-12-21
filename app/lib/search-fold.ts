/**
 * Case- and accent-insensitive text for search boxes: "Sébastien" becomes "sebastien", so a query
 * typed without accents still finds the accented name (and the reverse).
 *
 * Fold the query and every field with this same function, then use `includes`:
 *
 *   const q = foldSearchText(query).trim();
 *   rows.filter((r) => foldSearchText(r.name).includes(q));
 *
 * Not trimmed or whitespace-collapsed on purpose: callers decide (a phone search keeps its spaces).
 * For matching names between collections, use `normalizeMemberLookupName` (pointage-groups.ts).
 */
export function foldSearchText(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();
}
