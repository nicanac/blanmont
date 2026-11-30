'use client';

import React, { Fragment } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Popover, PopoverButton, PopoverPanel, Transition } from '@headlessui/react';
import { ArrowRightIcon, ShoppingBagIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { cartPieces, cartTotal, lineTotalCents, priceCart } from '@/app/lib/shop/cart';
import { useCart } from '@/app/lib/shop/useCart';
import { useCatalogue } from '@/app/lib/shop/useCatalogue';
import { formatEuro } from '@/app/components/payments/format';
import { cn } from '@/app/utils/cn';
import ProductPhoto from './ProductPhoto';

const plural = (count: number): string => (count > 1 ? 's' : '');

/**
 * Small cart of the site header: shown as soon as the order form holds something, with a count badge.
 * It opens a short list of the articles (photo, size, quantity, price, remove) and the way to pay.
 * /checkout already shows the full order form, so it hides there.
 */
export default function HeaderCart({ className }: { className?: string }): React.ReactElement | null {
  const pathname = usePathname();
  const { cart, remove } = useCart();
  const pieces = cartPieces(cart);
  const hidden = pieces === 0 || Boolean(pathname?.startsWith('/checkout'));
  const { status, equipment } = useCatalogue(!hidden);
  if (hidden) return null;

  const lines = priceCart(cart, equipment);

  return (
    <Popover className={cn('static sm:relative', className)}>
      <PopoverButton className="relative inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-md text-ink transition-colors hover:bg-paper-2 focus:outline-none focus-visible:outline-2 dark:text-snow dark:hover:bg-night-3">
        <span className="sr-only">
          Mon bon de commande, {pieces} article{plural(pieces)}
        </span>
        <ShoppingBagIcon className="size-6" aria-hidden="true" />
        <span
          aria-hidden="true"
          className="absolute right-0.5 top-0.5 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-brand px-1 text-[11px] font-bold leading-none tabular-nums text-white"
        >
          {pieces > 99 ? '99+' : pieces}
        </span>
      </PopoverButton>

      <Transition
        as={Fragment}
        enter="transition ease-out duration-200"
        enterFrom="opacity-0 -translate-y-1"
        enterTo="opacity-100 translate-y-0"
        leave="transition ease-in duration-150"
        leaveFrom="opacity-100 translate-y-0"
        leaveTo="opacity-0 -translate-y-1"
      >
        <PopoverPanel className="absolute inset-x-4 top-full z-10 mt-2 sm:inset-x-auto sm:right-0 sm:w-96">
          {({ close }) => (
            <div className="overflow-hidden border border-ink/80 bg-white shadow-xl dark:border-night-line-strong dark:bg-night-2">
              <div className="scale-strip h-[3px] opacity-80 [--seg:18px] dark:opacity-40" aria-hidden="true" />
              <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3 dark:border-night-line">
                <p className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                  Mon bon de commande
                </p>
                <p className="text-xs tabular-nums text-ink-3 dark:text-snow-3">
                  {pieces} article{plural(pieces)}
                </p>
              </div>

              {status === 'loading' && (
                <p className="px-4 py-6 text-sm text-ink-3 dark:text-snow-3">Chargement du bon…</p>
              )}
              {status === 'error' && (
                <p className="px-4 py-6 text-sm text-ink-3 dark:text-snow-3">
                  Le détail n’est pas disponible pour le moment. Ouvrez le bon pour le voir.
                </p>
              )}
              {status === 'ready' && (
                <ul className="max-h-[min(20rem,50dvh)] divide-y divide-line overflow-y-auto overscroll-contain dark:divide-night-line">
                  {lines.map((line) => (
                    <li key={`${line.productId}-${line.size}`} className="flex items-center gap-3 py-3 pl-4 pr-2">
                      <ProductPhoto
                        product={line.product}
                        sizes="56px"
                        className="size-14 shrink-0 rounded-sm border border-line dark:border-night-line"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-[0.8125rem] font-bold leading-snug text-ink dark:text-snow">
                          {line.product.name}
                        </p>
                        <p className="mt-0.5 text-xs tabular-nums text-ink-3 dark:text-snow-3">
                          Taille {line.size} · {line.quantity} × {formatEuro(line.product.price)}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-bold tabular-nums text-ink dark:text-snow">
                        {formatEuro(lineTotalCents(line) / 100)}
                      </p>
                      <button
                        type="button"
                        onClick={() => remove(line.productId, line.size)}
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-md text-ink-3 transition-colors hover:bg-paper-2 hover:text-brand focus:outline-none focus-visible:outline-2 dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-brand-soft"
                      >
                        <span className="sr-only">
                          Retirer {line.product.name}, taille {line.size}, du bon
                        </span>
                        <XMarkIcon className="size-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="space-y-3 border-t border-line bg-paper p-4 dark:border-night-line dark:bg-night">
                {status === 'ready' && (
                  <p className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
                      Total
                    </span>
                    <span className="text-lg font-bold tabular-nums text-brand-strong dark:text-brand-soft">
                      {formatEuro(cartTotal(lines))}
                    </span>
                  </p>
                )}
                <Link
                  href="/checkout"
                  onClick={() => close()}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong active:translate-y-px"
                >
                  <span>Voir le bon et payer</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          )}
        </PopoverPanel>
      </Transition>
    </Popover>
  );
}
