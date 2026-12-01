'use client';

import { useEffect, useState } from 'react';
import type { Equipment } from '@/app/types/equipment';

/**
 * The public catalogue, fetched once per page session for components that live outside the shop pages
 * (the header cart needs names, photos and prices to list what the order form holds).
 */
let cached: Equipment[] | null = null;
let pending: Promise<Equipment[] | null> | null = null;

function loadCatalogue(): Promise<Equipment[] | null> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = fetch('/api/equipements')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        if (Array.isArray(data) && data.length > 0) cached = data as Equipment[];
        return cached;
      })
      .catch(() => null)
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

/** Forgets the cached catalogue (tests). */
export function resetCatalogueCache(): void {
  cached = null;
  pending = null;
}

export type CatalogueState =
  | { status: 'loading'; equipment: Equipment[] }
  | { status: 'ready'; equipment: Equipment[] }
  | { status: 'error'; equipment: Equipment[] };

/** Loads the catalogue only while `enabled`, so visitors with an empty order form cost no request. */
export function useCatalogue(enabled: boolean): CatalogueState {
  const [state, setState] = useState<CatalogueState>(
    cached ? { status: 'ready', equipment: cached } : { status: 'loading', equipment: [] }
  );

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    void loadCatalogue().then((equipment) => {
      if (!live) return;
      setState(equipment ? { status: 'ready', equipment } : { status: 'error', equipment: [] });
    });
    return () => {
      live = false;
    };
  }, [enabled]);

  return state;
}
