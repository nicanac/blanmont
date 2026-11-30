'use client';

import React from 'react';
import Link from 'next/link';
import { ShoppingBagIcon } from '@heroicons/react/24/outline';
import { cartPieces } from '@/app/lib/shop/cart';
import { useCart } from '@/app/lib/shop/useCart';

/** Header action of the shop pages: opens the order form and shows how many pieces it holds. */
export default function CartLink(): React.ReactElement {
  const { cart } = useCart();
  const pieces = cartPieces(cart);
  return (
    <Link
      href="/checkout"
      className="inline-flex min-h-[44px] items-center gap-2 rounded-md border border-line bg-paper px-3.5 py-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow dark:hover:bg-night-3"
    >
      <ShoppingBagIcon className="h-4 w-4 text-brand" aria-hidden="true" />
      <span>Mon bon</span>
      <span className="tabular-nums text-ink-3 dark:text-snow-3">
        {pieces}
        <span className="sr-only"> article{pieces > 1 ? 's' : ''}</span>
      </span>
    </Link>
  );
}
