import type { BankTransaction } from '@/app/types/equipment';

export interface MatchReviewOrder {
  memberName: string;
  paymentReference?: string;
  /** Euros. */
  totalPrice: number;
}

export interface MatchReview {
  /** Transfer minus order, in cents: positive = paid too much. */
  amountDiffCents: number;
  amountMatches: boolean;
  /** null when either side has no structured reference to compare. */
  referenceMatches: boolean | null;
  /** The payer's name contains the member's last word (or the reverse), case and accents ignored. */
  nameMatches: boolean;
}

const fold = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * What the treasurer checks before assigning a transfer by hand, side by side: amount (in
 * cents, like the automatic match), structured reference and payer name. Display only: it
 * never decides the match, the admin does.
 */
export function reviewMatch(
  tx: Pick<BankTransaction, 'amountCents' | 'reference' | 'counterpartyName'>,
  order: MatchReviewOrder
): MatchReview {
  const amountDiffCents = tx.amountCents - Math.round(order.totalPrice * 100);
  const referenceMatches =
    tx.reference && order.paymentReference ? tx.reference === order.paymentReference : null;
  const payer = fold(tx.counterpartyName);
  const member = fold(order.memberName);
  const words = member.split(' ').filter((w) => w.length > 1);
  const nameMatches =
    payer.length > 0 && member.length > 0 && (words.some((w) => payer.split(' ').includes(w)) || payer.includes(member));
  return { amountDiffCents, amountMatches: amountDiffCents === 0, referenceMatches, nameMatches };
}
