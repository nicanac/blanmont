'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { MinusIcon, PlusIcon, QuestionMarkCircleIcon, XMarkIcon } from '@heroicons/react/24/outline';
import type { Equipment } from '@/app/types/equipment';
import GobikSizeGuide from '@/app/components/equipment/GobikSizeGuide';
import { formatCampaignDeadline, formatEuro } from '@/app/components/payments/format';
import { maxAddable, sizeAvailability, type ShopCampaign } from '@/app/lib/shop/availability';
import { useCart } from '@/app/lib/shop/useCart';
import { cutLabel } from '@/app/utils/equipment';
import ProductPhoto from './ProductPhoto';

interface ProductDialogProps {
  product: Equipment;
  campaign: ShopCampaign | null;
  /** Called once the dialog is dismissed (Esc, outside click, close button or after adding). */
  onClose: () => void;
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
 * Product sheet of the catalogue: pick a size and a quantity, see whether it comes from the club stock
 * or from the open group order, add it to the order form. A native modal <dialog>: the browser handles
 * focus, Esc and the inert page.
 */
export default function ProductDialog({ product, campaign, onClose }: ProductDialogProps): React.ReactElement {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const switching = useRef(false);
  const { cart, add } = useCart();
  const [size, setSize] = useState(() => defaultSize(product, campaign));
  const [quantity, setQuantity] = useState(1);
  const [guideOpen, setGuideOpen] = useState(false);

  // The size guide is a layer of its own: the sheet steps aside while it is open, then comes back.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (guideOpen && dialog.open) {
      switching.current = true;
      dialog.close();
    } else if (!guideOpen && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
  }, [guideOpen]);

  // Light dismiss where `closedby` is not supported (Safari): a press and a release outside the box close it.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;
    const outside = (e: PointerEvent): boolean => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const down = (e: PointerEvent): void => {
      pressedOutside = outside(e);
    };
    const up = (e: PointerEvent): void => {
      if (pressedOutside && outside(e)) dialog.close();
    };
    dialog.addEventListener('pointerdown', down);
    dialog.addEventListener('pointerup', up);
    return () => {
      dialog.removeEventListener('pointerdown', down);
      dialog.removeEventListener('pointerup', up);
    };
  }, []);

  const availability = sizeAvailability(product, size, campaign, cart, quantity);
  const anyOrderable = product.sizes.some((s) => sizeAvailability(product, s, campaign, cart).state !== 'out');
  const limit = maxAddable(product, size, campaign, cart);
  const canAdd = availability.state !== 'out' && limit >= 1;
  const unitCents = Math.round(product.price * 100);
  const chosenQuantity = Math.min(quantity, Math.max(1, limit));

  const handleAdd = (): void => {
    if (!canAdd) return;
    add({ productId: product.id, size, quantity: chosenQuantity });
    toast.success(`${product.name} (${size}) ajouté au bon de commande`);
    dialogRef.current?.close();
  };

  const handleClose = (): void => {
    if (switching.current) {
      switching.current = false;
      return;
    }
    onClose();
  };

  return (
    <>
      <dialog
        ref={dialogRef}
        onClose={handleClose}
        aria-labelledby={titleId}
        // closedby is not in React's types yet; the pointer fallback above covers Safari.
        {...({ closedby: 'any' } as Record<string, string>)}
        className="m-auto max-h-[calc(100dvh-1.5rem)] w-[min(56rem,calc(100vw-1.5rem))] overflow-y-auto overscroll-contain rounded-xl border border-line bg-white p-0 text-ink shadow-2xl backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-black/70 dark:border-night-line dark:bg-ink dark:text-snow"
      >
        <div className="grid md:grid-cols-[2fr_3fr]">
          <ProductPhoto
            product={product}
            sizes="(max-width: 768px) 100vw, 360px"
            className="aspect-[4/3] w-full md:aspect-auto md:min-h-full"
          />

          <div className="space-y-6 p-5 sm:p-7">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-brand-strong dark:text-brand-soft">
                  {product.category}
                </p>
                <h1 id={titleId} className="mt-1 text-xl font-bold tracking-tight text-ink dark:text-white">
                  {product.name}
                </h1>
                {(product.gobikReference || product.cut) && (
                  <p className="mt-1 font-narrow tabular-nums text-xs text-ink-3 dark:text-snow-3">
                    {[product.gobikReference, product.cut && cutLabel(product.cut)].filter(Boolean).join(' · ')}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                aria-label="Fermer"
                className="-mr-2 -mt-2 inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-md text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-white"
              >
                <XMarkIcon className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <p className="text-sm leading-relaxed text-ink-2 dark:text-snow-2">{product.description}</p>

            <div className="flex items-baseline justify-between gap-3 border-t border-line pt-4 dark:border-night-line">
              <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
                Prix à la pièce
              </span>
              <span className="text-2xl font-extrabold tabular-nums tracking-tight">{formatEuro(product.price)}</span>
            </div>

            <fieldset className="min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <legend className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-white">
                  Taille
                </legend>
                <button
                  type="button"
                  onClick={() => setGuideOpen(true)}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 text-xs font-semibold text-brand-strong hover:underline dark:text-brand-soft"
                >
                  <QuestionMarkCircleIcon className="h-4 w-4" aria-hidden="true" />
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
                      className={`inline-flex min-h-[44px] min-w-[4.5rem] cursor-pointer flex-col items-center justify-center rounded-md border px-3 py-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        selected
                          ? 'border-ink bg-ink text-white dark:border-white dark:bg-white dark:text-ink'
                          : 'border-line bg-paper text-ink hover:border-ink/40 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:border-white/40'
                      }`}
                    >
                      <span className="font-narrow text-sm font-bold uppercase">{s}</span>
                      <span className="text-legend font-medium tabular-nums">{stockLabel(state)}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div className="flex items-end justify-between gap-4">
              <div>
                <div id={`${titleId}-qty`} className="mb-1.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-white">
                  Quantité
                </div>
                <div
                  role="group"
                  aria-labelledby={`${titleId}-qty`}
                  className="inline-flex items-center rounded-md border border-line bg-paper dark:border-night-line dark:bg-night-2"
                >
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={chosenQuantity <= 1}
                    aria-label="Moins"
                    className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center text-ink-3 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 dark:text-snow-3 dark:hover:text-white"
                  >
                    <MinusIcon className="h-4 w-4" aria-hidden="true" />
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
                    <PlusIcon className="h-4 w-4" aria-hidden="true" />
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
                  : 'Cet article est épuisé pour l’instant. Il redevient commandable à l’ouverture d’une commande groupée.')}
            </p>

            <button
              type="button"
              onClick={handleAdd}
              disabled={!canAdd}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-md bg-brand px-5 py-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong active:translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
            >
              <PlusIcon className="h-4 w-4" aria-hidden="true" />
              <span>Ajouter au bon de commande</span>
            </button>
          </div>
        </div>
      </dialog>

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
    </>
  );
}
