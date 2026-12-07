'use client';

import React, { useMemo, useSyncExternalStore } from 'react';
import { ArrowPathIcon, CheckIcon } from '@heroicons/react/24/outline';
import Counter from '@/app/components/reactbits/Counter';
import { cn } from '@/app/utils/cn';
import { CHECKLIST, CHECKLIST_TOTAL, checklistStorageKey } from './data';

/* A tiny store over localStorage, read through useSyncExternalStore so the
   server render (empty list) and the browser never disagree at hydration. */
const listeners = new Set<() => void>();
let memory = '[]'; // fallback when storage is unavailable (private mode, quota)

function subscribe(onChange: () => void): () => void {
  listeners.add(onChange);
  window.addEventListener('storage', onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener('storage', onChange);
  };
}

function readRaw(): string {
  try {
    return window.localStorage.getItem(checklistStorageKey()) ?? memory;
  } catch {
    return memory;
  }
}

function writeTicks(next: string[]): void {
  memory = JSON.stringify(next);
  try {
    window.localStorage.setItem(checklistStorageKey(), memory);
  } catch {
    // Storage refused: the in-memory copy keeps the list working for this visit.
  }
  listeners.forEach((l) => l());
}

export function parseTicks(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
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

      <div className="grid gap-8 md:grid-cols-3">
        {CHECKLIST.map((group) => (
          <fieldset key={group.id} className="min-w-0">
            <legend className="mb-3 font-semiwide text-lg font-bold text-ink dark:text-snow">{group.title}</legend>
            <ul className="divide-y divide-line border-y border-line dark:divide-night-line dark:border-night-line">
              {group.items.map((item) => {
                const on = ticked.includes(item.id);
                const inputId = `check-${group.id}-${item.id}`;
                return (
                  <li key={item.id}>
                    <label htmlFor={inputId} className="group flex cursor-pointer gap-3 py-3 transition-colors hover:bg-paper-2/60 dark:hover:bg-night-3/50">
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
          </fieldset>
        ))}
      </div>
    </div>
  );
}
