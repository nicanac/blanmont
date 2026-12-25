'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowLeftIcon,
  CheckBadgeIcon,
  MinusIcon,
  PlusIcon,
  ShoppingBagIcon,
  UserIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import type { Equipment } from '@/app/types/equipment';
import { SheetHeader } from '@/app/components/carte/SheetHeader';
import { Button } from '@/app/components/ui/Button';
import EmptyState from '@/app/components/ui/EmptyState';
import PaymentCard from '@/app/components/payments/PaymentCard';
import { formatCampaignDeadline, formatEuro } from '@/app/components/payments/format';
import type { PaymentInfo } from '@/app/lib/payments/settings';
import ProductPhoto from '@/app/components/shop/ProductPhoto';
import { cartPieces, cartTotal, lineTotalCents, MAX_LINE_QUANTITY, priceCart } from '@/app/lib/shop/cart';
import {
  campaignCoversCart,
  linesOverStock,
  stockOf,
  type OrderMode,
  type ShopCampaign,
} from '@/app/lib/shop/availability';
import { useCart } from '@/app/lib/shop/useCart';
import { submitEquipmentOrderAction as serverSubmitEquipmentOrderAction } from './actions';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const submitEquipmentOrderAction = viaPractice('submitEquipmentOrderAction', () => serverSubmitEquipmentOrderAction);

export type CheckoutCampaign = ShopCampaign;

interface CheckoutProps {
  memberName: string;
  equipment: Equipment[];
  campaign: CheckoutCampaign | null;
  /** Club payment setup (/admin/commandes/paiements), from toPaymentInfo. */
  payment: PaymentInfo;
}

/** "Comment payer" before ordering, from what the club accepts. */
function howToPay({ account, cash }: PaymentInfo): string {
  const cashText = cash ? `Espèces acceptées ${cash.instructions}.` : '';
  if (account) {
    return `Après validation : un QR code de virement et une communication structurée, reconnus automatiquement par le club. ${cashText}`.trim();
  }
  return `Après validation : une communication structurée à garder, le virement s’ouvre dès que le club a enregistré son compte. ${cashText}`.trim();
}

/** What the member sees once the order is saved; the cart is already empty by then. */
interface PlacedOrder {
  orderId: string;
  total: number;
  paymentReference: string;
  epcPayload: string | null;
  mode: OrderMode;
  lines: { key: string; name: string; size: string; quantity: number; totalCents: number }[];
}

const SECTION = 'space-y-5 rounded-lg border border-line bg-white p-6 dark:border-night-line dark:bg-night-2';
const SECTION_TITLE =
  'font-semiwide border-b border-line pb-3 text-sm font-extrabold uppercase text-ink dark:border-night-line dark:text-white';
const FIELD =
  'min-h-[44px] w-full rounded-md border border-line bg-paper px-3.5 py-2.5 text-sm text-ink placeholder-ink-3 focus:border-brand focus:outline-hidden dark:border-night-line dark:bg-night-2 dark:text-white';

/** Old shared links (`/checkout?product=…&size=…&qty=…`) put that article in the cart once, then the URL is cleaned. */
function useLegacyDeepLink(equipment: Equipment[], add: ReturnType<typeof useCart>['add']): void {
  const params = useSearchParams();
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const productId = params.get('product');
    if (!productId) return;
    const product = equipment.find((item) => item.id === productId);
    const size = params.get('size') ?? '';
    if (product && product.sizes.includes(size)) {
      const quantity = Math.max(1, Number.parseInt(params.get('qty') ?? '1', 10) || 1);
      add({ productId, size, quantity });
    }
    router.replace('/checkout');
  }, [params, router, equipment, add]);
}

function CheckoutContent({ memberName, equipment, campaign, payment }: CheckoutProps): React.ReactElement {
  const { cart, add, setQuantity, remove, clear } = useCart();
  useLegacyDeepLink(equipment, add);

  const [modeChoice, setModeChoice] = useState<OrderMode | null>(null);
  const [memberPhone, setMemberPhone] = useState('');
  const [orderNotes, setOrderNotes] = useState('');
  const [website, setWebsite] = useState(''); // honeypot, must stay empty
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [placed, setPlaced] = useState<PlacedOrder | null>(null);

  const lines = priceCart(cart, equipment);
  const droppedLines = cart.length - lines.length;
  const pieces = cartPieces(lines);
  const total = cartTotal(lines);

  // One order has one source: the group order applies only when it covers every line, and it wins by default.
  const campaignApplies = campaignCoversCart(lines, campaign);
  const mode: OrderMode = campaignApplies && modeChoice !== 'stock' ? 'campaign' : 'stock';
  const overStock = mode === 'stock' ? linesOverStock(lines) : [];
  const canOrder = lines.length > 0 && overStock.length === 0;

  const maxFor = (line: (typeof lines)[number]): number =>
    mode === 'campaign' ? MAX_LINE_QUANTITY : Math.min(MAX_LINE_QUANTITY, stockOf(line.product, line.size));

  const handleSubmit = async (): Promise<void> => {
    if (isSubmitting || !canOrder) return;
    setIsSubmitting(true);
    setError('');
    try {
      const result = await submitEquipmentOrderAction({
        items: lines.map(({ productId, size, quantity }) => ({ productId, size, quantity })),
        source: mode,
        campaignId: mode === 'campaign' ? campaign?.id : undefined,
        memberPhone: memberPhone || undefined,
        notes: orderNotes || undefined,
        website,
      });
      if (result.success) {
        setPlaced({
          orderId: result.orderId,
          total: result.total,
          paymentReference: result.paymentReference,
          epcPayload: result.epcPayload,
          mode,
          lines: lines.map((line) => ({
            key: `${line.productId}-${line.size}`,
            name: line.product.name,
            size: line.size,
            quantity: line.quantity,
            totalCents: lineTotalCents(line),
          })),
        });
        clear();
        toast.success('Commande enregistrée. Il ne reste plus qu’à payer.');
      } else {
        setError(result.error);
        toast.error(result.error);
      }
    } catch {
      const message = 'Envoi impossible. Vérifiez votre connexion et réessayez : votre bon est conservé.';
      setError(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const header = (
    <SheetHeader
      sheet="Bon de Commande"
      focus={{ x: 55, y: 44 }}
      title={placed ? 'Commande enregistrée' : 'Bon de commande'}
      description={
        placed
          ? payment.account
            ? 'Payez maintenant : votre commande est validée dès que le virement est reconnu.'
            : 'Gardez votre communication structurée : votre commande est validée dès que le paiement est reconnu.'
          : 'Vérifiez vos articles, choisissez le retrait, puis payez. Un seul paiement pour tout le bon.'
      }
      legend={[
        { term: 'Partenaire', value: 'Gobik (Espagne)' },
        { term: 'Distribution', value: payment.pickupPlace },
        { term: 'Frais de port', value: '0,00 €' },
      ]}
      // Once the order is placed, the way back sits with « Suivre ma commande » under the payment card.
      actions={
        placed ? undefined : (
        <Link
          href="/le-club/equipement"
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-md border border-line bg-paper px-3.5 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:bg-night-3"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Catalogue</span>
        </Link>
        )
      }
    />
  );

  if (placed) {
    return (
      <div className="min-h-screen bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
        {header}
        <div className="mx-auto grid max-w-7xl items-start gap-8 px-4 py-8 sm:px-6 sm:py-12 lg:grid-cols-12 lg:px-8">
          <div className="space-y-6 lg:col-span-7">
            {/* Success, not an error: woodland green, never route red. */}
            <p
              role="status"
              className="flex items-start gap-2 rounded-md border border-vert bg-vert-tint p-4 text-sm font-semibold text-ink dark:border-vert-vif dark:bg-vert/15 dark:text-snow"
            >
              <CheckBadgeIcon className="h-5 w-5 shrink-0 text-vert-strong dark:text-vert-vif" aria-hidden="true" />
              <span>Commande enregistrée. Payez-la avec la communication structurée ci-dessous pour la valider.</span>
            </p>
            <PaymentCard
              reference={placed.paymentReference}
              amountEur={placed.total}
              epcPayload={placed.epcPayload}
              info={payment}
            />
            <div className="flex flex-wrap gap-3">
              <Link
                href="/profile/commandes"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-brand px-5 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong"
              >
                Suivre ma commande
              </Link>
              <Link
                href="/le-club/equipement"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-line bg-white px-5 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-white dark:hover:bg-night-3"
              >
                Continuer mes achats
              </Link>
            </div>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-5" aria-label="Récapitulatif">
            <div className={SECTION}>
              <h2 className={SECTION_TITLE}>Récapitulatif</h2>
              <ul className="space-y-3 text-sm">
                {placed.lines.map((line) => (
                  <li key={line.key} className="flex items-start justify-between gap-3">
                    <span className="text-ink dark:text-white">
                      <span className="tabular-nums">{line.quantity}&times;</span> {line.name}
                      <span className="block text-xs text-ink-3 dark:text-snow-3">Taille {line.size}</span>
                    </span>
                    <span className="font-bold tabular-nums">{formatEuro(line.totalCents / 100)}</span>
                  </li>
                ))}
              </ul>
              <p className="flex items-baseline justify-between border-t-2 border-dashed border-line pt-4 dark:border-night-line">
                <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em]">Total à régler</span>
                <span className="text-2xl font-extrabold tabular-nums tracking-tight text-brand-strong dark:text-brand-soft">
                  {formatEuro(placed.total)}
                </span>
              </p>
            </div>
            <p className="text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              {placed.mode === 'campaign'
                ? 'Commande groupée : le club commande chez Gobik à la clôture. Vous voyez chaque étape dans Mes commandes.'
                : `Retrait du stock : la tenue vous est remise ${payment.pickupPlace} dès que le paiement est reconnu.`}
            </p>
          </aside>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-paper text-ink transition-colors duration-200 dark:bg-night dark:text-snow">
      {header}

      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {lines.length === 0 ? (
          <EmptyState
            icon={ShoppingBagIcon}
            headingLevel={2}
            title="Votre bon est vide"
            description="Choisissez vos articles dans le catalogue : taille, quantité, puis « Ajouter au bon de commande »."
            primaryAction={{ label: 'Voir l’équipement', href: '/le-club/equipement' }}
          />
        ) : (
          <div className="grid items-start gap-8 lg:grid-cols-12">
            <div className="space-y-8 lg:col-span-7">
              <section className={SECTION} aria-labelledby="checkout-lines">
                <h2 id="checkout-lines" className={SECTION_TITLE}>
                  Vos articles
                </h2>
                {droppedLines > 0 && (
                  <p role="status" className="rounded-md border border-line bg-paper-2 p-3 text-xs text-ink dark:border-night-line dark:bg-night-2 dark:text-snow">
                    {droppedLines} article{droppedLines > 1 ? 's' : ''} de votre bon {droppedLines > 1 ? 'ne sont' : 'n’est'} plus au
                    catalogue et {droppedLines > 1 ? 'ont' : 'a'} été retiré{droppedLines > 1 ? 's' : ''}.
                  </p>
                )}
                <ul className="divide-y divide-line dark:divide-night-line">
                  {lines.map((line) => {
                    const short = overStock.includes(line);
                    const max = maxFor(line);
                    const label = `${line.product.name} taille ${line.size}`;
                    return (
                      <li key={`${line.productId}-${line.size}`} className="flex gap-4 py-4 first:pt-0 last:pb-0">
                        <ProductPhoto
                          product={line.product}
                          sizes="80px"
                          className="size-20 shrink-0 rounded-md border border-line dark:border-night-line"
                        />
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-ink dark:text-white">{line.product.name}</p>
                              <p className="text-xs text-ink-3 dark:text-snow-3">
                                Taille <span className="font-bold text-ink dark:text-white">{line.size}</span> ·{' '}
                                <span className="tabular-nums">{formatEuro(line.product.price)}</span> / pièce
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => remove(line.productId, line.size)}
                              aria-label={`Retirer ${label}`}
                              className="-mr-2 -mt-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center text-ink-3 hover:text-brand dark:text-snow-3"
                            >
                              <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <div
                              role="group"
                              aria-label={`Quantité, ${label}`}
                              className="inline-flex items-center rounded-md border border-line bg-paper dark:border-night-line dark:bg-night-2"
                            >
                              <button
                                type="button"
                                onClick={() => setQuantity(line.productId, line.size, line.quantity - 1)}
                                disabled={line.quantity <= 1}
                                aria-label={`Moins, ${label}`}
                                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 dark:text-snow-3 dark:hover:text-white"
                              >
                                <MinusIcon className="h-4 w-4" aria-hidden="true" />
                              </button>
                              <output className="w-10 text-center text-sm font-bold tabular-nums">{line.quantity}</output>
                              <button
                                type="button"
                                onClick={() => setQuantity(line.productId, line.size, line.quantity + 1)}
                                disabled={line.quantity >= max}
                                aria-label={`Plus, ${label}`}
                                className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 dark:text-snow-3 dark:hover:text-white"
                              >
                                <PlusIcon className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>
                            <span className="text-base font-extrabold tabular-nums text-ink dark:text-white">
                              {formatEuro(lineTotalCents(line) / 100)}
                            </span>
                          </div>
                          {short && (
                            <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
                              {line.product.isAvailable
                                ? `Stock insuffisant : ${stockOf(line.product, line.size)} en stock dans cette taille.`
                                : 'Article plus disponible.'}{' '}
                              Réduisez la quantité ou retirez la ligne.
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
                <Link
                  href="/le-club/equipement"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-xs font-bold text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <PlusIcon className="h-4 w-4" aria-hidden="true" />
                  Ajouter un autre article
                </Link>
              </section>

              <section className={SECTION}>
                <fieldset className="space-y-3">
                  <legend className={`${SECTION_TITLE} mb-3 w-full`}>Retrait ou commande groupée</legend>

                  <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-md border border-line bg-paper p-3 has-[:checked]:border-ink dark:border-night-line dark:bg-night-2 dark:has-[:checked]:border-white">
                    <input
                      type="radio"
                      name="order-mode"
                      value="stock"
                      checked={mode === 'stock'}
                      onChange={() => setModeChoice('stock')}
                      className="mt-1 h-4 w-4 accent-brand"
                    />
                    <span className="text-sm">
                      <span className="block font-bold text-ink dark:text-white">Retrait du stock</span>
                      <span className="block text-xs text-ink-3 dark:text-snow-3">
                        Articles disponibles au club, réservés dès la commande, remis après paiement.
                      </span>
                    </span>
                  </label>

                  {campaign && campaignApplies ? (
                    <label className="flex min-h-[44px] cursor-pointer items-start gap-3 rounded-md border border-line bg-paper p-3 has-[:checked]:border-ink dark:border-night-line dark:bg-night-2 dark:has-[:checked]:border-white">
                      <input
                        type="radio"
                        name="order-mode"
                        value="campaign"
                        checked={mode === 'campaign'}
                        onChange={() => setModeChoice('campaign')}
                        className="mt-1 h-4 w-4 accent-brand"
                      />
                      <span className="text-sm">
                        <span className="block font-bold text-ink dark:text-white">
                          Commande groupée « {campaign.title} »
                        </span>
                        <span className="block text-xs text-ink-3 dark:text-snow-3">
                          Clôture le {formatCampaignDeadline(campaign.closesAt)}. Tenue commandée chez Gobik à la clôture,
                          remise à son arrivée au club.
                        </span>
                      </span>
                    </label>
                  ) : (
                    <p className="text-xs text-ink-3 dark:text-snow-3">
                      {campaign
                        ? 'La commande groupée ne couvre pas tous les articles du bon.'
                        : 'Aucune commande groupée ouverte.'}
                    </p>
                  )}
                </fieldset>
              </section>

              <section className={SECTION}>
                <h2 className={SECTION_TITLE}>Vos coordonnées</h2>
                <div className="space-y-4 text-xs">
                  <p className="flex items-center gap-2 text-sm text-ink dark:text-white">
                    <UserIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                    <span>
                      Commande au nom de <strong>{memberName}</strong>
                    </span>
                  </p>
                  <div>
                    <label htmlFor="checkout-phone" className="mb-1 block font-semibold text-ink-3 dark:text-snow-3">
                      Numéro de téléphone (optionnel)
                    </label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      autoComplete="tel"
                      value={memberPhone}
                      onChange={(e) => setMemberPhone(e.target.value)}
                      placeholder="0470 12 34 56"
                      className={FIELD}
                    />
                  </div>
                  <div>
                    <label htmlFor="checkout-notes" className="mb-1 block font-semibold text-ink-3 dark:text-snow-3">
                      Remarque ou essayage préalable (optionnel)
                    </label>
                    <textarea
                      id="checkout-notes"
                      rows={2}
                      value={orderNotes}
                      onChange={(e) => setOrderNotes(e.target.value)}
                      placeholder="Ex : je souhaite essayer la veste d’un membre du comité avant validation."
                      className={`${FIELD} resize-none`}
                    />
                  </div>
                </div>
              </section>
            </div>

            <aside className="space-y-4 lg:sticky lg:top-24 lg:col-span-5" aria-label="Total et paiement">
              <div className={SECTION}>
                <h2 className={SECTION_TITLE}>Récapitulatif</h2>
                <dl className="space-y-2 text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-3 dark:text-snow-3">Articles</dt>
                    <dd className="font-semibold tabular-nums">{pieces}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-3 dark:text-snow-3">Frais de port</dt>
                    <dd className="font-semibold text-vert-strong dark:text-vert-vif">Gratuit</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink-3 dark:text-snow-3">Remise</dt>
                    <dd className="font-semibold">{payment.pickupPlace}</dd>
                  </div>
                </dl>
                <p className="flex items-baseline justify-between border-t-2 border-dashed border-line pt-4 dark:border-night-line">
                  <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em]">Total à régler</span>
                  <span className="text-3xl font-extrabold tabular-nums tracking-tight text-brand-strong dark:text-brand-soft">
                    {formatEuro(total)}
                  </span>
                </p>

                <div className="space-y-1.5 rounded-md border border-line bg-paper p-4 text-xs dark:border-night-line dark:bg-night-2">
                  <p className="flex items-center gap-1.5 font-bold text-ink dark:text-white">
                    <CheckBadgeIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                    Comment payer
                  </p>
                  <p className="leading-relaxed text-ink-2 dark:text-snow-2">{howToPay(payment)}</p>
                </div>

                {/* Honeypot field: hidden from people and assistive tech */}
                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="absolute left-[-9999px] h-0 w-0 opacity-0"
                />
                <Button type="button" onClick={handleSubmit} disabled={!canOrder} isLoading={isSubmitting} className="w-full">
                  {isSubmitting ? 'Envoi…' : 'Commander et payer'}
                </Button>
                <div aria-live="polite">
                  {error ? (
                    <p role="alert" className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
                      {error}
                    </p>
                  ) : (
                    !canOrder && (
                      <p className="text-xs text-ink-3 dark:text-snow-3">
                        Stock insuffisant pour un article du bon.
                        {campaignApplies ? ' Choisissez la commande groupée ou ajustez les quantités.' : ' Ajustez les quantités ou retirez la ligne.'}
                      </p>
                    )
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CheckoutClient(props: CheckoutProps): React.ReactElement {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-paper text-ink dark:bg-night dark:text-white">
          <p className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3">
            Chargement du bon de commande…
          </p>
        </div>
      }
    >
      <CheckoutContent {...props} />
    </Suspense>
  );
}
