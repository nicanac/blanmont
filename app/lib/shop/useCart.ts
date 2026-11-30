'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import {
  addToCart,
  parseCart,
  removeFromCart,
  setLineQuantity,
  type CartLine,
} from './cart';

/**
 * The member's order form, kept in this browser so the catalogue and /checkout share it and it survives
 * a reload or the login redirect. Nothing is sent to the server until "Commander et payer".
 */
const STORAGE_KEY = 'blanmont-cart-v1';
const EMPTY: CartLine[] = [];

let state: CartLine[] | null = null;
const listeners = new Set<() => void>();

function load(): CartLine[] {
  try {
    return parseCart(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return []; // storage blocked (private window): the cart still works for this page view
  }
}

function snapshot(): CartLine[] {
  if (state === null) state = load();
  return state;
}

function commit(next: CartLine[]): void {
  state = next;
  try {
    if (next.length === 0) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Not persisted; the in-memory copy keeps working.
  }
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent): void => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    state = load(); // another tab changed the cart
    listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Forgets the in-memory copy so the next read goes back to storage (tests). */
export function resetCartStore(): void {
  state = null;
  listeners.forEach((notify) => notify());
}

export interface CartApi {
  cart: CartLine[];
  add: (line: CartLine) => void;
  setQuantity: (productId: string, size: string, quantity: number) => void;
  remove: (productId: string, size: string) => void;
  clear: () => void;
}

export function useCart(): CartApi {
  const cart = useSyncExternalStore(subscribe, snapshot, () => EMPTY);
  const add = useCallback((line: CartLine) => commit(addToCart(snapshot(), line)), []);
  const setQuantity = useCallback(
    (productId: string, size: string, quantity: number) => commit(setLineQuantity(snapshot(), productId, size, quantity)),
    []
  );
  const remove = useCallback((productId: string, size: string) => commit(removeFromCart(snapshot(), productId, size)), []);
  const clear = useCallback(() => commit([]), []);
  return useMemo(() => ({ cart, add, setQuantity, remove, clear }), [cart, add, setQuantity, remove, clear]);
}
