import { createHash } from 'node:crypto';
import type { Equipment, EquipmentCampaign, EquipmentOrder } from '@/app/types/equipment';
import { parseCsv } from '../csv';
import { fold, parseDay, sizeKey } from './purchase-import';
import { STANDARD_RUN } from './size-run';

/**
 * The orders placed with Gobik before the site existed, recreated as if members had placed them here: one closed
 * group order per supplier order, one order per member, the club's own units as extra stock. Pure: the caller
 * reads the catalogue and the members, and writes the result. Nothing is guessed: a doubtful line is refused.
 */

/** Header line of the file, in order. */
export const HISTORY_COLUMNS = [
  'Commande',
  'Commandée le',
  'Réception',
  'Membre',
  'Code',
  'Référence Gobik',
  'Article',
  'Taille',
  'Quantité',
  'Prix',
  'Statut',
  'Payée le',
  'Remise le',
  'Remarque',
] as const;

type Column = (typeof HISTORY_COLUMNS)[number];
const REQUIRED: Column[] = ['Commande', 'Commandée le', 'Membre', 'Code', 'Article', 'Taille', 'Quantité', 'Prix', 'Statut'];

/** Member name of the lines ordered for the shelf. */
const CLUB_STOCK = 'stock';
/** « Réception » of an order that has arrived on an unknown day. */
const ARRIVED = 'oui';

const STATUS: Record<string, 'paid' | 'delivered' | 'cancelled'> = {
  payee: 'paid',
  remise: 'delivered',
  annulee: 'cancelled',
};

export interface HistoryRow {
  line: number;
  /** Title of the supplier order; empty when the member was served from the shelf. */
  order: string;
  orderedAt: string;
  received: boolean;
  receivedAt?: string;
  /** Null = ordered for the club stock. */
  member: string | null;
  code: string;
  reference: string;
  article: string;
  size: string;
  quantity: number;
  price: number;
  status: 'paid' | 'delivered' | 'cancelled';
  paidAt?: string;
  deliveredAt?: string;
  note: string;
}

export interface HistoryFile {
  rows: HistoryRow[];
  /** Line numbers as the spreadsheet shows them (the header is line 1). */
  problems: { line: number; message: string }[];
  error?: string;
}

export function parseHistory(text: string, today: string): HistoryFile {
  const [header = [], ...lines] = parseCsv(text);
  const names = header.map(fold);
  const at = new Map(HISTORY_COLUMNS.map((column) => [column, names.indexOf(fold(column))]));
  const missing = REQUIRED.filter((column) => (at.get(column) ?? -1) < 0);
  if (missing.length > 0) return { rows: [], problems: [], error: `Colonne manquante : ${missing.join(', ')}` };

  const rows: HistoryRow[] = [];
  const problems: HistoryFile['problems'] = [];
  lines.forEach((cells, i) => {
    if (cells.every((cell) => cell.trim() === '')) return;
    const line = i + 2;
    const cell = (column: Column): string => (cells[at.get(column) ?? -1] ?? '').trim();
    const refuse = (message: string): void => void problems.push({ line, message });
    /** undefined = empty; null = unreadable, or not a day already past. */
    const day = (column: Column): string | null | undefined => {
      if (!cell(column)) return undefined;
      const value = parseDay(cell(column));
      return value && value <= today ? value : null;
    };

    const orderedAt = day('Commandée le');
    if (!orderedAt) return refuse(`Date de commande « ${cell('Commandée le')} » invalide (JJ/MM/AAAA)`);
    const arrived = fold(cell('Réception')) === ARRIVED;
    const receivedAt = arrived ? undefined : day('Réception');
    const paidAt = day('Payée le');
    const deliveredAt = day('Remise le');
    if (receivedAt === null || paidAt === null || deliveredAt === null) return refuse('Date de réception, de paiement ou de remise invalide');
    if (receivedAt && receivedAt < orderedAt) return refuse('La réception est avant la commande');

    const order = cell('Commande');
    if (order.length > 100) return refuse('Nom de commande trop long');
    const member = cell('Membre');
    if (!member) return refuse('Membre manquant');
    if (member.length > 100) return refuse('Nom de membre trop long');
    const forStock = fold(member) === CLUB_STOCK;
    if (forStock && !order) return refuse('Une ligne STOCK appartient à une commande');
    if (!cell('Code') || !cell('Article')) return refuse('Code ou article manquant');
    if (!/^[\w-]{1,60}$/.test(cell('Code'))) return refuse(`Code « ${cell('Code')} » invalide : lettres, chiffres et tirets`);
    if (!cell('Taille') || cell('Taille').includes('?')) return refuse(`Taille inconnue pour ${member} (${cell('Article')})`);

    const quantity = Number(cell('Quantité'));
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return refuse(`Quantité « ${cell('Quantité')} » invalide`);
    const price = Number(cell('Prix').replace(',', '.'));
    if (!cell('Prix') || !(price >= 0 && price <= 1000)) return refuse(`Prix « ${cell('Prix')} » invalide`);
    const status = STATUS[fold(cell('Statut'))];
    if (!status) return refuse(`Statut « ${cell('Statut')} » inconnu : payée, remise ou annulée`);

    rows.push({
      line,
      order,
      orderedAt,
      received: arrived || Boolean(receivedAt),
      ...(receivedAt ? { receivedAt } : {}),
      member: forStock ? null : member,
      code: cell('Code'),
      reference: cell('Référence Gobik'),
      article: cell('Article'),
      size: cell('Taille').toUpperCase(),
      quantity,
      price,
      status,
      ...(paidAt ? { paidAt } : {}),
      ...(deliveredAt ? { deliveredAt } : {}),
      note: cell('Remarque').slice(0, 300),
    });
  });
  return { rows, problems };
}

export interface HistoryMember {
  id: string;
  name: string;
  firstName?: string;
  lastName?: string;
  email?: string;
}

const words = (name: string): string[] => fold(name).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** "Van Example Alex" and "Alex VAN-EXAMPLE" are one name. */
const nameKey = (name: string): string => words(name).sort().join(' ');

/** Edits needed to turn one text into the other, up to 3. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    previous = current;
  }
  return Math.min(3, previous[b.length]);
}

/** The member a name stands for. `sure: false` = a close spelling or an initial, to confirm on screen; null = nobody, or several. */
export function matchMember(name: string, members: HistoryMember[]): { id: string; sure: boolean } | null {
  const key = nameKey(name);
  const keys = members.map((m) => ({
    id: m.id,
    names: [...new Set([m.name, `${m.firstName ?? ''} ${m.lastName ?? ''}`].map(nameKey).filter(Boolean))],
    // Letters alone, both ways round: "Vander Meulen" and "Vandermeulen" are one word apart, not one name.
    letters: [m.name, `${m.firstName ?? ''} ${m.lastName ?? ''}`, `${m.lastName ?? ''} ${m.firstName ?? ''}`]
      .map((full) => words(full).join(''))
      .filter(Boolean),
  }));
  const only = (test: (member: (typeof keys)[number]) => boolean): string | null => {
    const found = keys.filter(test);
    return found.length === 1 ? found[0].id : null;
  };
  const exact = keys.filter((m) => m.names.includes(key));
  if (exact.length > 0) return exact.length === 1 ? { id: exact[0].id, sure: true } : null;
  // « A. Example »: one initial and the rest of the name.
  const parts = words(name);
  const initial = parts.find((word) => word.length === 1);
  const rest = parts.filter((word) => word !== initial);
  const close = initial
    ? only((m) =>
        m.names.some((memberKey) => {
          const full = memberKey.split(' ');
          const left = full.filter((word) => !rest.includes(word));
          return left.length > 0 && left.length === full.length - rest.length && left[0].startsWith(initial);
        })
      )
    : only((m) => m.letters.some((letters) => distance(letters, parts.join('')) <= 2));
  return close ? { id: close, sure: false } : null;
}

/** What the admin decided on screen. */
export interface HistoryChoices {
  /** Name in the file → member id, or '' for somebody who has left the club. */
  members?: Record<string, string>;
  /** Code in the file → article id. */
  articles?: Record<string, string>;
  /** Title of the order → its days. An empty arrival day = unknown (or on its way). */
  days?: Record<string, { orderedAt: string; receivedAt: string }>;
}

export interface HistoryArticle {
  code: string;
  name: string;
  pieces: number;
  /** Catalogue articles that answer to this code, name or reference. Empty = to be added. */
  candidates: { id: string; name: string }[];
  /** The article used; null = several candidates, the admin chooses. */
  id: string | null;
  isNew: boolean;
}

export interface HistoryPerson {
  name: string;
  pieces: number;
  memberId: string | null;
  /** False = close spelling only. */
  sure: boolean;
}

export interface HistoryPlan {
  campaigns: EquipmentCampaign[];
  orders: EquipmentOrder[];
  /** Articles the catalogue does not have yet. */
  newArticles: Omit<Equipment, 'createdAt' | 'updatedAt'>[];
  newSizes: { equipmentId: string; equipmentName: string; size: string }[];
  articles: HistoryArticle[];
  people: HistoryPerson[];
}

const id = (prefix: string, ...parts: string[]): string =>
  `${prefix}_gobik_${createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 16)}`;
export const historyCampaignId = (title: string): string => id('campaign', fold(title));
/** Noon in Brussels or close: the day reads the same in every time zone of Europe. */
const instant = (day: string): string => `${day}T11:00:00.000Z`;

const CATEGORIES: [RegExp, string][] = [
  [/veste|coupe.?vent|gilet/, 'Veste'],
  [/maillot/, 'Maillot'],
  [/cuissard.*long|collant/, 'Collant'],
  [/cuissard|short/, 'Short'],
];

function resolveArticles(rows: HistoryRow[], equipment: Equipment[], choices: HistoryChoices): HistoryArticle[] {
  const byCode = new Map<string, HistoryRow[]>();
  for (const row of rows) byCode.set(fold(row.code), [...(byCode.get(fold(row.code)) ?? []), row]);
  return [...byCode.values()].map((own) => {
    const { code, reference, article } = own[0];
    const wanted = new Set([code, reference, article].map(fold).filter(Boolean));
    const candidates = equipment.filter((item) =>
      [item.id, item.productCode, item.gobikReference, item.name].some((name) => wanted.has(fold(name)))
    );
    const chosen = choices.articles?.[code];
    const match =
      candidates.find((item) => item.id === chosen) ??
      candidates.find((item) => item.id === code) ??
      (candidates.length === 1 ? candidates[0] : undefined);
    return {
      code,
      name: match?.name ?? article,
      pieces: own.reduce((sum, row) => sum + row.quantity, 0),
      candidates: candidates.map((item) => ({ id: item.id, name: item.name })),
      id: match?.id ?? (candidates.length === 0 ? code : null),
      isNew: candidates.length === 0,
    };
  });
}

export function planHistory(
  rows: HistoryRow[],
  equipment: Equipment[],
  members: HistoryMember[],
  choices: HistoryChoices = {}
): HistoryPlan {
  const articles = resolveArticles(rows, equipment, choices);
  const articleOf = new Map(articles.map((a) => [fold(a.code), a]));

  const people = new Map<string, HistoryPerson>();
  for (const { member, quantity } of rows) {
    if (member === null) continue;
    const known = people.get(member);
    if (known) {
      known.pieces += quantity;
      continue;
    }
    const chosen = choices.members?.[member];
    const match = chosen === undefined ? matchMember(member, members) : null;
    people.set(member, {
      name: member,
      pieces: quantity,
      memberId: chosen === undefined ? (match?.id ?? null) : (members.find((m) => m.id === chosen)?.id ?? null),
      sure: chosen !== undefined || match?.sure !== false,
    });
  }

  const newArticles = new Map<string, HistoryPlan['newArticles'][number]>();
  const newSizes = new Map<string, HistoryPlan['newSizes'][number]>();
  /** The catalogue's own spelling of the size; a size the article lacks is added to it. */
  const sizeOf = (article: HistoryArticle, size: string): string => {
    const wanted = sizeKey(size);
    const same = (s: string): boolean => sizeKey(s) === wanted;
    const label = STANDARD_RUN.find(same) ?? size;
    const added = newArticles.get(article.code);
    if (added) {
      if (!added.sizes.some(same)) added.sizes.push(label);
      return added.sizes.find(same) as string;
    }
    const existing = equipment.find((item) => item.id === article.id)?.sizes.find(same);
    if (existing) return existing;
    const equipmentId = article.id ?? article.code;
    newSizes.set(`${equipmentId}|${label}`, { equipmentId, equipmentName: article.name, size: label });
    return label;
  };

  for (const article of articles.filter((a) => a.isNew)) {
    const own = rows.filter((row) => fold(row.code) === fold(article.code));
    const last = own.reduce((a, b) => (b.orderedAt >= a.orderedAt ? b : a));
    newArticles.set(article.code, {
      id: article.code,
      name: article.name,
      category: CATEGORIES.find(([pattern]) => pattern.test(fold(article.name)))?.[1] ?? 'Accessoire',
      description: '',
      price: last.price,
      sizes: STANDARD_RUN.filter((size) => size !== '3XL'),
      stock: {},
      imageUrl: '',
      isAvailable: true,
      ...(last.reference ? { gobikReference: last.reference } : {}),
      productCode: article.code,
    });
  }

  const campaigns = new Map<string, EquipmentCampaign>();
  const orders = new Map<string, EquipmentOrder>();
  for (const row of rows) {
    const article = articleOf.get(fold(row.code)) as HistoryArticle;
    const equipmentId = article.id ?? article.code;
    const size = sizeOf(article, row.size);
    const campaignId = row.order ? historyCampaignId(row.order) : undefined;
    let orderedAt = row.orderedAt;

    if (campaignId) {
      let campaign = campaigns.get(campaignId);
      if (!campaign) {
        const days = choices.days?.[row.order];
        const day = instant(days?.orderedAt || row.orderedAt);
        const receivedAt = row.received ? (days ? days.receivedAt : row.receivedAt) : undefined;
        campaign = {
          id: campaignId,
          title: row.order,
          equipmentIds: [],
          closesAt: day,
          status: row.received ? 'received' : 'ordered',
          closedAt: day,
          supplierOrderedAt: day,
          ...(receivedAt ? { receivedAt: instant(receivedAt) } : {}),
          extraStock: {},
          createdAt: day,
          imported: true,
        };
        campaigns.set(campaignId, campaign);
      }
      orderedAt = campaign.createdAt.slice(0, 10);
      if (!campaign.equipmentIds.includes(equipmentId)) campaign.equipmentIds.push(equipmentId);
      if (row.member === null) {
        const extra = (campaign.extraStock ??= {});
        extra[equipmentId] ??= {};
        extra[equipmentId][size] = (extra[equipmentId][size] ?? 0) + row.quantity;
        continue;
      }
    }

    const name = row.member as string;
    const orderId = id('order', fold(row.order), fold(name), row.status, row.paidAt ?? '', row.deliveredAt ?? '', row.order ? '' : row.orderedAt);
    let order = orders.get(orderId);
    if (!order) {
      const member = members.find((m) => m.id === people.get(name)?.memberId);
      order = {
        id: orderId,
        memberName: member?.name ?? name,
        memberEmail: member?.email ?? '',
        items: [],
        totalPrice: 0,
        status: row.status,
        createdAt: instant(orderedAt),
        source: campaignId ? 'campaign' : 'stock',
        ...(member ? { memberId: member.id } : {}),
        ...(campaignId ? { campaignId } : {}),
        // On a cancelled line, « Payée le » is the day the money went back.
        ...(row.status === 'cancelled'
          ? { cancelledAt: instant(row.paidAt ?? orderedAt) }
          : row.paidAt
            ? { paidAt: row.paidAt }
            : {}),
        ...(row.deliveredAt ? { deliveredAt: instant(row.deliveredAt) } : {}),
        imported: true,
      };
      orders.set(orderId, order);
    }
    const same = order.items.find((i) => i.equipmentId === equipmentId && i.size === size && i.unitPrice === row.price);
    if (same) same.quantity += row.quantity;
    else order.items.push({ equipmentId, equipmentName: article.name, size, quantity: row.quantity, unitPrice: row.price });
    order.totalPrice = Math.round((order.totalPrice + row.price * row.quantity) * 100) / 100;
    if (row.note && !order.notes?.includes(row.note)) order.notes = [order.notes, row.note].filter(Boolean).join(' · ');
  }

  return {
    campaigns: [...campaigns.values()],
    orders: [...orders.values()],
    newArticles: [...newArticles.values()],
    newSizes: [...newSizes.values()],
    articles,
    people: [...people.values()],
  };
}

/**
 * Orders the history skips: the club numbers them per year (« Commande 1 – 2026 »), so a 3 without a 2 tells
 * that one is missing.
 */
export function missingOrders(titles: string[]): string[] {
  const seen = new Map<string, Set<number>>();
  for (const title of titles) {
    const [, number, year] = /commande (\d{1,2})\D+(20\d{2})/.exec(fold(title)) ?? [];
    if (year) seen.set(year, (seen.get(year) ?? new Set()).add(Number(number)));
  }
  return [...seen].sort().flatMap(([year, numbers]) =>
    Array.from({ length: Math.max(...numbers) }, (_, i) => i + 1)
      .filter((n) => !numbers.has(n))
      .map((n) => `Commande ${n} – ${year}`)
  );
}
