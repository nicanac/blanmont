import { foldSearchText } from '@/app/lib/search-fold';
import type { HowTo } from './howto';

/** Small words of a question: they match everything. */
const SMALL = new Set(['le', 'la', 'les', 'un', 'une', 'de', 'du', 'des', 'mon', 'ma', 'mes', 'je', 'au', 'en', 'et', 'a', 'pour', 'sur', 'comment', 'faire', 'est', 'que', 'on', 'l', 'd', 'j', 'ce', 'qui']);

/** Entries that hold every word typed, the ones whose question holds them first. */
export function searchHowTos(query: string, entries: readonly HowTo[]): HowTo[] {
  const typed = foldSearchText(query).split(/[^a-z0-9]+/).filter(Boolean);
  const words = typed.filter((w) => !SMALL.has(w));
  const wanted = words.length > 0 ? words : typed;
  if (wanted.length === 0) return [...entries];
  // « maillots » finds « maillot »: the plural is not a different question.
  const stems = wanted.map((w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w));
  const has = (text: string): boolean => stems.every((s) => foldSearchText(text).includes(s));
  const found = entries.filter((h) => has(`${h.ask} ${h.answer} ${h.page} ${h.words ?? ''}`));
  return [...found.filter((h) => has(h.ask)), ...found.filter((h) => !has(h.ask))];
}
