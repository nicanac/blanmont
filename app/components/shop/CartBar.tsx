'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRightIcon } from '@heroicons/react/24/outline';
import type { Equipment } from '@/app/types/equipment';
import { cartPieces, cartTotal, priceCart } from '@/app/lib/shop/cart';
import { useCart } from '@/app/lib/shop/useCart';
import { formatEuro } from '@/app/components/payments/format';

interface CartBarProps {
  equipment: Equipment[];
  /** False for a visitor: the login is asked at payment time, the cart is kept. */
  isMember: boolean;
}

/** Bar pinned to the bottom of the catalogue while the order form is not empty. */
export default function CartBar({ equipment, isMember }: CartBarProps): React.ReactElement | null {
  const { cart } = useCart();
  const lines = priceCart(cart, equipment);
  if (lines.length === 0) return null;
  const pieces = cartPieces(lines);

  return (
    <section
      aria-label="Votre bon de commande"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-ink bg-white pb-[env(safe-area-inset-bottom)] dark:border-snow-3 dark:bg-night-2"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
        <div className="min-w-0">
          <p className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
            Mon bon de commande
          </p>
          <p className="text-sm text-ink dark:text-snow">
            <span className="font-bold tabular-nums">
              {pieces} article{pieces > 1 ? 's' : ''}
            </span>
            <span aria-hidden="true"> · </span>
            <span className="font-bold tabular-nums text-brand-strong dark:text-brand-soft">
              {formatEuro(cartTotal(lines))}
            </span>
            {!isMember && (
              <span className="block text-xs text-ink-3 dark:text-snow-3 sm:ml-3 sm:inline">
                Connexion demandée avant le paiement, votre bon est gardé.
              </span>
            )}
          </p>
        </div>
        <Link
          href="/checkout"
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-md bg-brand px-5 py-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-white transition-colors hover:bg-brand-strong active:translate-y-px"
        >
          <span>Voir le bon et payer</span>
          <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
