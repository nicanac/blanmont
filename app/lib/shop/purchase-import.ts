import type { Equipment, EquipmentPurchaseLine } from '@/app/types/equipment';
import { parseCsv } from '../csv';
import { foldSearchText } from '../search-fold';

/**
 * Past Gobik orders from a spreadsheet (CSV), one line per article and size. Nothing is guessed: a line whose
 * article, size, date or quantity is not certain is listed with its reason and left out.
 */

export interface PurchaseDraft {
  orderedAt: string;
  reference?: string;
  receivedAt?: string;
  lines: EquipmentPurchaseLine[];
}

export interface PurchaseImport {
  purchases: PurchaseDraft[];
  /** Line numbers as the spreadsheet shows them (the header is line 1). */
  problems: { line: number; message: string }[];
  /** Set when the file cannot be read at all. */
  error?: string;
}

type Column = 'date' | 'reference' | 'article' | 'code' | 'size' | 'quantity' | 'received';

const HEADERS: Record<Column, string[]> = {
  date: ['date', 'date commande', 'date de commande', 'commande le'],
  reference: ['reference', 'ref', 'commande', 'numero', 'facture', 'n° commande', 'n° facture'],
  article: ['article', 'produit', 'modele'],
  code: ['reference gobik', 'code', 'code article'],
  size: ['taille', 'size'],
  quantity: ['quantite', 'qte', 'qty', 'quantity'],
  received: ['recue le', 'recu le', 'reception', 'date de reception', 'livraison'],
};

/** Header line of the template, in the order of the columns. */
export const IMPORT_COLUMNS = ['Date', 'Référence', 'Article', 'Taille', 'Quantité', 'Reçue le'];

export const fold = (text: string | undefined): string => foldSearchText(text).replace(/\s+/g, ' ').trim();

/** "2XL" and "XXL" are one size, as are "XXXL" and "3XL". */
export const sizeKey = (size: string): string => {
  const s = fold(size).replace(/\s/g, '');
  return s === '2xl' ? 'xxl' : s === 'xxxl' ? '3xl' : s;
};

/** YYYY-MM-DD from "2025-03-12" or "12/03/2025" (also with . or -); null when it is no real day. */
export function parseDay(text: string | undefined): string | null {
  const raw = (text ?? '').trim();
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(raw);
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw);
  const [year, month, day] = iso ? iso.slice(1) : local ? [local[3], local[2], local[1]] : [];
  if (!year) return null;
  const value = `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) ? value : null;
}

/** Articles by every name they answer to; a name shared by two articles answers to none. */
function articleIndex(equipment: Equipment[]): Map<string, Equipment | null> {
  const index = new Map<string, Equipment | null>();
  for (const item of equipment) {
    const names = new Set([item.id, item.name, item.productCode, item.gobikReference].map(fold).filter(Boolean));
    for (const name of names) index.set(name, index.has(name) ? null : item);
  }
  return index;
}

export function parsePurchases(text: string, equipment: Equipment[], today: string): PurchaseImport {
  const [header = [], ...rows] = parseCsv(text);
  const names = header.map(fold);
  const at = Object.fromEntries(
    Object.entries(HEADERS).map(([column, labels]) => [column, names.findIndex((n) => labels.includes(n))])
  ) as Record<Column, number>;

  const missing = [
    at.date < 0 && 'Date',
    at.article < 0 && at.code < 0 && 'Article',
    at.size < 0 && 'Taille',
    at.quantity < 0 && 'Quantité',
  ].filter(Boolean);
  if (missing.length > 0) {
    return { purchases: [], problems: [], error: `Colonne manquante : ${missing.join(', ')}` };
  }

  const articles = articleIndex(equipment);
  const drafts = new Map<string, PurchaseDraft>();
  const problems: PurchaseImport['problems'] = [];

  rows.forEach((row, i) => {
    if (row.every((cell) => cell.trim() === '')) return;
    const cell = (column: Column): string => (at[column] < 0 ? '' : (row[at[column]] ?? '').trim());
    const refuse = (message: string): void => void problems.push({ line: i + 2, message });

    const orderedAt = parseDay(cell('date'));
    if (!orderedAt) return refuse(`Date « ${cell('date')} » illisible (JJ/MM/AAAA)`);
    if (orderedAt > today) return refuse(`Date « ${cell('date')} » dans le futur`);

    const label = cell('article') || cell('code');
    const item = articles.get(fold(cell('article'))) ?? articles.get(fold(cell('code')));
    if (!item) {
      const shared = articles.get(fold(cell('article'))) === null;
      return refuse(
        shared
          ? `« ${label} » désigne plusieurs articles : utilisez la référence Gobik`
          : `Article « ${label} » absent du catalogue`
      );
    }
    const size = item.sizes.find((s) => sizeKey(s) === sizeKey(cell('size')));
    if (!size) return refuse(`Taille « ${cell('size')} » absente de « ${item.name} »`);

    const quantity = Number(cell('quantity'));
    if (cell('quantity') === '' || !Number.isInteger(quantity) || quantity < 0 || quantity > 999) {
      return refuse(`Quantité « ${cell('quantity')} » invalide`);
    }
    // A matrix exported to lines holds zeros: nothing was ordered, nothing is wrong.
    if (quantity === 0) return;

    const receivedAt = parseDay(cell('received'));
    if (cell('received') && (!receivedAt || receivedAt < orderedAt || receivedAt > today)) {
      return refuse(`Date de réception « ${cell('received')} » invalide`);
    }

    const reference = cell('reference');
    const draftKey = `${orderedAt}|${fold(reference)}`;
    const draft = drafts.get(draftKey) ?? { orderedAt, ...(reference ? { reference } : {}), lines: [] };
    if (receivedAt) draft.receivedAt = receivedAt;
    const same = draft.lines.find((l) => l.equipmentId === item.id && l.size === size);
    if (same) same.quantity += quantity;
    else draft.lines.push({ equipmentId: item.id, equipmentName: item.name, size, quantity });
    drafts.set(draftKey, draft);
  });

  return {
    purchases: [...drafts.values()].sort((a, b) => a.orderedAt.localeCompare(b.orderedAt)),
    problems,
  };
}
