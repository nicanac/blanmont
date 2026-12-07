'use client';

import React, { useId, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { ArrowLeftIcon, MinusIcon, PlusIcon, QuestionMarkCircleIcon } from '@heroicons/react/24/outline';
import type { Equipment } from '@/app/types/equipment';
import GobikSizeGuide from '@/app/components/equipment/GobikSizeGuide';
import OrderHowTo from '@/app/components/payments/OrderHowTo';
import type { PaymentContact } from '@/app/lib/payments/settings';
import { formatCampaignDeadline, formatEuro } from '@/app/components/payments/format';
import { inCampaign, isOrderable, maxAddable, sizeAvailability, type ShopCampaign } from '@/app/lib/shop/availability';
import { useCart } from '@/app/lib/shop/useCart';
import { cleanDescription, cutLabel } from '@/app/utils/equipment';
import { cn } from '@/app/utils/cn';
import CartBar from './CartBar';
import ProductPhoto from './ProductPhoto';

interface ProductDetailProps {
  product: Equipment;
  equipment: Equipment[];
  campaign: ShopCampaign | null;
  isMember: boolean;
  paymentContact?: PaymentContact | null;
}

/** Size to preselect: the usual middle size when it can be ordered, otherwise the first one that can. */
function defaultSize(product: Equipment, campaign: ShopCampaign | null): string {
  const orderable = (size: string): boolean => sizeAvailability(product, size, campaign, []).state !== 'out';
  const middle = product.sizes[2] ?? product.sizes[0] ?? '';
  return orderable(middle) ? middle : (product.sizes.find(orderable) ?? middle);
}

function stockLabel(state: ReturnType<typeof sizeAvailability>): string {
  if (state.state === 'stock') return `${state.stock} en stock`;
  if (state.state === 'campaign') return 'Commande groupée';
  return 'Épuisé';
}

/**
 * Full-page product sheet (/le-club/equipement/[id]): pick a size and a quantity, see whether it
 * comes from the club stock or from the open group order, and add it to the order form.
 */
export default function ProductDetail({
  product,
  equipment,
  campaign,
  isMember,
  paymentContact = null,
}: ProductDetailProps): React.ReactElement {
  const qtyLabelId = useId();
  const { cart, add } = useCart();
  const [size, setSize] = useState(() => defaultSize(product, campaign));
  const [quantity, setQuantity] = useState(1);
  const [guideOpen, setGuideOpen] = useState(false);

  const availability = sizeAvailability(product, size, campaign, cart, quantity);
  const orderable = isOrderable(product, campaign);
  const anyOrderable = product.sizes.some((s) => sizeAvailability(product, s, campaign, cart).state !== 'out');
  const limit = maxAddable(product, size, campaign, cart);
  const canAdd = availability.state !== 'out' && limit >= 1;
  const unitCents = Math.round(product.price * 100);
  const chosenQuantity = Math.min(quantity, Math.max(1, limit));
  const viaCampaign = inCampaign(product, campaign);

  const handleAdd = (): void => {
    if (!canAdd) return;
    add({ productId: product.id, size, quantity: chosenQuantity });
    toast.success(`${product.name} (${size}) ajouté au bon de commande`);
    setQuantity(1);
  };

  return (
    <>
      <div
        className={cn(
          'mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-12 lg:px-8',
          cart.length > 0 && 'pb-28'
        )}
      >
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start lg:gap-8">
          <div className="relative overflow-hidden rounded-sm border border-line bg-white lg:col-span-5 dark:border-night-line dark:bg-night-2">
            <ProductPhoto
              product={product}
              sizes="(max-width: 1024px) 100vw, 42vw"
              className="aspect-[4/5] w-full"
            />
            <span className="absolute left-3 top-3 inline-flex items-center rounded-full bg-ink px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white">
              {product.category}
            </span>
            {!orderable && (
              <span className="absolute right-3 top-3 inline-flex rounded-full bg-brand-strong px-2.5 py-0.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white">
                {product.isAvailable ? 'Épuisé' : 'Indisponible'}
              </span>
            )}
          </div>

          <section
            aria-label={`Fiche ${product.name}`}
            className="space-y-6 rounded-sm border border-line bg-white p-5 sm:p-8 lg:col-span-7 dark:border-night-line dark:bg-night-2"
          >
            <div className="space-y-1.5">
              <p className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand-strong dark:text-brand-soft">
                {product.category}
              </p>
              <h2 className="font-semiwide text-xl font-extrabold tracking-tight text-ink sm:text-2xl dark:text-white">
                {product.name}
              </h2>
              {product.cut && <p className="text-xs font-medium text-ink-3 dark:text-snow-3">{cutLabel(product.cut)}</p>}
            </div>

            <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">{cleanDescription(product.description)}</p>

            <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4 dark:border-night-line">
              <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
                Prix à la pièce
              </span>
              <span className="text-2xl font-extrabold tabular-nums tracking-tight text-ink dark:text-white">
                {formatEuro(product.price)}
              </span>
            </div>

            <fieldset className="min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <legend className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-white">
                  Taille
                </legend>
                <button
                  type="button"
                  onClick={() => setGuideOpen(true)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 text-xs font-semibold text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <QuestionMarkCircleIcon className="size-4" aria-hidden="true" />
                  <span>Guide des tailles Gobik</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.sizes.map((s) => {
                  const state = sizeAvailability(product, s, campaign, cart);
                  const selected = s === size && state.state !== 'out';
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setSize(s);
                        setQuantity(1);
                      }}
                      disabled={state.state === 'out'}
                      aria-pressed={selected}
                      className={cn(
                        'inline-flex min-h-[44px] min-w-[4.5rem] cursor-pointer flex-col items-center justify-center rounded-sm border px-3 py-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-40',
                        selected
                          ? 'border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink'
                          : 'border-line bg-paper text-ink hover:border-ink/40 dark:border-night-line dark:bg-night-3 dark:text-snow dark:hover:border-white/40'
                      )}
                    >
                      <span className="font-narrow text-sm font-bold uppercase">{s}</span>
                      <span className="text-legend font-medium tabular-nums">{stockLabel(state)}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex items-end justify-between gap-4 border-t border-line pt-4 dark:border-night-line">
              <div>
                <div
                  id={qtyLabelId}
                  className="mb-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-white"
                >
                  Quantité
                </div>
                <div
                  role="group"
                  aria-labelledby={qtyLabelId}
                  className="inline-flex items-center rounded-sm border border-line bg-paper dark:border-night-line dark:bg-night-3"
                >
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={chosenQuantity <= 1}
                    aria-label="Moins"
                    className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 dark:text-snow-3 dark:hover:text-white"
                  >
                    <MinusIcon className="size-4" aria-hidden="true" />
                  </button>
                  <output aria-live="polite" className="w-10 text-center text-sm font-bold tabular-nums">
                    {chosenQuantity}
                  </output>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(limit, q + 1))}
                    disabled={chosenQuantity >= limit}
                    aria-label="Plus"
                    className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 dark:text-snow-3 dark:hover:text-white"
                  >
                    <PlusIcon className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs text-ink-3 dark:text-snow-3">Sous-total</div>
                <div className="text-2xl font-extrabold tabular-nums tracking-tight text-ink dark:text-white">
                  {formatEuro((unitCents * chosenQuantity) / 100)}
                </div>
              </div>
            </div>

            <p className="min-h-10 text-xs leading-relaxed text-ink-2 dark:text-snow-2">
              {availability.state === 'stock' &&
                'Disponible au club : remise Place de Blanmont avant les sorties, dès que le paiement est reconnu.'}
              {availability.state === 'campaign' && campaign && (
                <>
                  Plus en stock dans cette taille. Elle part dans la commande groupée « {campaign.title} » (clôture le{' '}
                  <span className="tabular-nums">{formatCampaignDeadline(campaign.closesAt)}</span>) : remise après
                  réception de la commande chez Gobik.
                </>
              )}
              {availability.state === 'out' &&
                (anyOrderable
                  ? 'Cette taille n’est plus disponible. Choisissez-en une autre.'
                  : viaCampaign && campaign
                    ? `Cet article est disponible dans la commande groupée « ${campaign.title} ».`
                    : 'Cet article est épuisé pour l’instant. Il redevient commandable à l’ouverture d’une commande groupée.')}
            </p>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={handleAdd}
                disabled={!canAdd}
                className="inline-flex min-h-[44px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-md bg-brand px-5 py-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
              >
                <PlusIcon className="size-4" aria-hidden="true" />
                <span>Ajouter au bon de commande</span>
              </button>
              <Link
                href="/le-club/equipement"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md border border-line bg-paper px-4 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-3 dark:text-snow dark:hover:bg-night-line"
              >
                <ArrowLeftIcon className="size-4" aria-hidden="true" />
                <span>Catalogue</span>
              </Link>
            </div>
          </section>
        </div>

        <OrderHowTo contact={paymentContact} />
      </div>

      <GobikSizeGuide
        isOpen={guideOpen}
        onClose={() => setGuideOpen(false)}
        defaultGender={/femme|women/i.test(product.name) ? 'women' : 'men'}
        currentSize={size}
        onSelectSize={(s) => {
          setSize(s);
          setQuantity(1);
        }}
      />
      <CartBar equipment={equipment} isMember={isMember} />
    </>
  );
}
