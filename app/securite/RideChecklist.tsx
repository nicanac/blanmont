'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import { ArrowPathIcon, CheckIcon } from '@heroicons/react/24/outline';
import Counter from '@/app/components/reactbits/Counter';
import { cn } from '@/app/utils/cn';
import { CHECKLIST, CHECKLIST_TOTAL, checklistStorageKey } from './data';

/* A tiny store over localStorage, read through useSyncExternalStore so the
   server render (empty list) and the browser never disagree at hydration. */
const KEY_PREFIX = 'blanmont:securite:checklist:';
const KNOWN_IDS = new Set(CHECKLIST.flatMap((group) => group.items.map((item) => item.id)));
const listeners = new Set<() => void>();
// Fallback when storage is unavailable (private mode, quota), kept for its own day only,
// so a tab left open past midnight starts the new day from a blank list.
let memory = { key: '', raw: '[]' };

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener('storage', onChange);
  // Back to the tab (the next morning, say): read again, the day may have changed.
  document.addEventListener('visibilitychange', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
    document.removeEventListener('visibilitychange', onChange);
  };
}

function readRaw(): string {
  const key = checklistStorageKey();
  const fallback = memory.key === key ? memory.raw : '[]';
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

function writeTicks(next: string[]): void {
  const key = checklistStorageKey();
  memory = { key, raw: JSON.stringify(next) };
  try {
    // Only today's list is kept: earlier days are dropped as the new one is written.
    for (let i = window.localStorage.length - 1; i >= 0; i -= 1) {
      const stored = window.localStorage.key(i);
      if (stored?.startsWith(KEY_PREFIX) && stored !== key) window.localStorage.removeItem(stored);
    }
    window.localStorage.setItem(key, memory.raw);
  } catch {
    // Storage refused: the in-memory copy keeps the list working for this visit.
  }
  listeners.forEach((l) => l());
}

/** The ticked ids, keeping only items the list still has (an id may be renamed). */
export function parseTicks(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? [...new Set(parsed.filter((v): v is string => typeof v === 'string' && KNOWN_IDS.has(v)))]
      : [];
  } catch {
    return [];
  }
}

/**
 * Pre-ride check. Ticks live in this browser for today only (Europe/Brussels):
 * the next ride starts from a blank list. The count rolls like an odometer.
 */
export default function RideChecklist(): React.ReactElement {
  const raw = useSyncExternalStore(subscribe, readRaw, () => '[]');
  const ticked = useMemo(() => parseTicks(raw), [raw]);
  const save = writeTicks;

  const toggle = (id: string): void => save(ticked.includes(id) ? ticked.filter((t) => t !== id) : [...ticked, id]);
  const count = ticked.length;
  const complete = count === CHECKLIST_TOTAL;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink pb-4 dark:border-snow-3">
        <div>
          <p className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">Contrôle du jour</p>
          <p className="mt-1 flex items-baseline gap-1 font-wide text-5xl font-extrabold leading-none text-ink dark:text-snow">
            <Counter value={count} minDigits={2} fade={0.15} motionBlur={false} locale="fr-BE" />
            <span className="text-ink-3 dark:text-snow-3">/{CHECKLIST_TOTAL}</span>
          </p>
        </div>
        <div className="flex items-center gap-4">
          <p aria-live="polite" className={cn('text-sm font-semibold', complete ? 'text-vert-strong dark:text-vert-vif' : 'text-ink-2 dark:text-snow-2')}>
            {complete ? 'Tout est prêt. Bonne sortie.' : `${CHECKLIST_TOTAL - count} point${CHECKLIST_TOTAL - count > 1 ? 's' : ''} à vérifier`}
          </p>
          <button
            type="button"
            onClick={() => save([])}
            disabled={count === 0}
            className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-line px-3 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink transition-colors hover:border-ink disabled:opacity-40 dark:border-night-line dark:text-snow dark:hover:border-snow-3"
          >
            <ArrowPathIcon className="size-4" aria-hidden="true" />
            Tout décocher
          </button>
        </div>
      </div>

      {/* Fills segment by segment, like the graduated band of the sheet frame. */}
      <div aria-hidden="true" className="flex gap-0.5">
        {Array.from({ length: CHECKLIST_TOTAL }, (_, i) => (
          <span
            key={i}
            className={cn('h-2 flex-1 transition-colors duration-300 motion-reduce:transition-none', i < count ? (complete ? 'bg-vert' : 'bg-ink dark:bg-snow') : 'bg-line dark:bg-night-line')}
          />
        ))}
      </div>

      <div className="grid gap-y-8 md:grid-cols-3 md:grid-rows-[auto_repeat(4,auto)] md:gap-x-8 md:gap-y-0">
        {CHECKLIST.map((group) => (
          <div key={group.id} role="group" aria-labelledby={`check-${group.id}`} className="min-w-0 md:row-span-5 md:grid md:grid-rows-subgrid">
            <h3 id={`check-${group.id}`} className="mb-3 font-semiwide text-lg font-bold text-ink dark:text-snow">
              {group.title}
            </h3>
            <ul className="divide-y divide-line border-y border-line md:row-span-4 md:grid md:grid-rows-subgrid dark:divide-night-line dark:border-night-line">
              {group.items.map((item) => {
                const on = ticked.includes(item.id);
                const inputId = `check-${group.id}-${item.id}`;
                return (
                  <li key={item.id}>
                    <label htmlFor={inputId} className="group flex h-full cursor-pointer gap-3 py-3 transition-colors hover:bg-paper-2/60 dark:hover:bg-night-3/50">
                      <input id={inputId} type="checkbox" checked={on} onChange={() => toggle(item.id)} className="peer sr-only" />
                      <span
                        aria-hidden="true"
                        className={cn(
                          'mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-sm border-[1.5px] transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand',
                          on ? 'border-vert bg-vert text-white' : 'border-ink-3 group-hover:border-ink dark:border-snow-3'
                        )}
                      >
                        {on && <CheckIcon className="stamp-in size-4" strokeWidth={2.5} />}
                      </span>
                      <span className="min-w-0">
                        <span className={cn('block text-sm font-bold transition-colors', on ? 'text-ink-3 line-through decoration-1 dark:text-snow-3' : 'text-ink dark:text-snow')}>
                          {item.label}
                        </span>
                        <span className="block text-sm leading-relaxed text-ink-2 dark:text-snow-2">{item.detail}</span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
