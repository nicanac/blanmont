'use client';

import React from 'react';
import { AdjustmentsHorizontalIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from '@headlessui/react';
import { Button } from './Button';
import { cn } from '@/app/utils/cn';

const chipBase =
  'min-h-[44px] inline-flex items-center justify-center gap-2 rounded-sm px-3.5 py-1.5 font-narrow text-xs font-bold uppercase tracking-[0.06em] shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand';
const chipIdle =
  'bg-paper-2 text-ink-2 hover:text-ink hover:bg-line border border-line dark:bg-night-3 dark:text-snow-2 dark:hover:text-white dark:border-night-line';
const chipInk = 'bg-ink text-white dark:bg-white dark:text-ink shadow-2xs';
const chipBrand = 'bg-brand text-white shadow-2xs';

const countBase = 'px-1.5 py-0.5 rounded-xs font-narrow text-micro font-bold tabular-nums';
const countIdle = 'bg-line/70 dark:bg-night-line text-ink-3 dark:text-snow-3';
const countInk = 'bg-white/20 text-white dark:bg-black/20 dark:text-ink';
const countBrand = 'bg-black/25 text-white';

export type FacetChipTone = 'ink' | 'brand';

/** Gallery-style facet chip: crisp 2px corners, ink or route-red selected state, tabular count badge. */
export function FacetChip({
  label,
  count,
  selected,
  tone = 'ink',
  onClick,
}: {
  label: string;
  count?: number;
  selected: boolean;
  tone?: FacetChipTone;
  onClick: () => void;
}): React.ReactElement {
  const activeStyle = tone === 'brand' ? chipBrand : chipInk;
  const activeCountStyle = tone === 'brand' ? countBrand : countInk;
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(chipBase, selected ? activeStyle : chipIdle)}
    >
      <span>{label}</span>
      {count !== undefined && (
        <>
          {/* Space keeps the accessible name « Samedi 4 » instead of « Samedi4 ». */}
          {' '}
          <span className={cn(countBase, selected ? activeCountStyle : countIdle)}>{count}</span>
        </>
      )}
    </button>
  );
}

/** Facet section label paired with a route-red outline icon, matching /galerie. */
export function FacetHeading({
  icon: Icon,
  label,
}: {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  label: string;
}): React.ReactElement {
  return (
    <div className="flex items-center gap-2 font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
      <Icon className="size-4 text-brand-vif" aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

/** Phone trigger for the slide-over filter drawer, with a route-red active-count badge. */
export function FilterDrawerButton({
  count,
  onClick,
  className,
}: {
  count: number;
  onClick: () => void;
  className?: string;
}): React.ReactElement {
  return (
    <Button
      type="button"
      variant="outline"
      onClick={onClick}
      className={cn('md:hidden shrink-0', className)}
      aria-haspopup="dialog"
    >
      <AdjustmentsHorizontalIcon className="size-4" aria-hidden="true" />
      <span>Filtres</span>
      {count > 0 && (
        <>
          <span
            aria-hidden="true"
            className="ml-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 text-legend leading-5 tabular-nums text-white"
          >
            {count}
          </span>{' '}
          <span className="sr-only">{`(${count} ${count > 1 ? 'actifs' : 'actif'})`}</span>
        </>
      )}
    </Button>
  );
}

/** Removable active-filter tag shown under the toolbar when a filter or search is set. */
export function ActiveFilterTag({
  label,
  onRemove,
  removeLabel,
  tone = 'paper',
}: {
  label: string;
  onRemove: () => void;
  removeLabel: string;
  tone?: 'paper' | 'brand';
}): React.ReactElement {
  return (
    <span
      className={cn(
        'stamp-in inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 font-narrow text-xs font-bold uppercase tracking-[0.06em]',
        tone === 'brand'
          ? 'border-brand/25 bg-brand-tint text-brand dark:border-brand/40 dark:bg-brand/15 dark:text-brand-soft'
          : 'border-line bg-paper-2 text-ink dark:border-night-line dark:bg-night-3 dark:text-snow'
      )}
    >
      <span>{label}</span>
      <button
        type="button"
        onClick={onRemove}
        className={cn(
          'cursor-pointer p-0.5',
          tone === 'brand' ? 'hover:text-brand-strong dark:hover:text-white' : 'hover:text-brand'
        )}
        aria-label={removeLabel}
      >
        <XMarkIcon className="size-3.5" aria-hidden="true" />
      </button>
    </span>
  );
}

/** Slide-over right drawer for phone filters, matching /galerie/FilterDrawer. */
export function FilterDrawerShell({
  open,
  onOpenChange,
  activeCount,
  resultLabel,
  onClear,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeCount: number;
  resultLabel: string;
  onClear: () => void;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Dialog open={open} onClose={onOpenChange} className="relative z-50 md:hidden">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-ink/40 transition-opacity duration-300 ease-out data-closed:opacity-0 motion-reduce:transition-none"
      />
      <div className="fixed inset-0 flex justify-end">
        <DialogPanel
          transition
          className="flex h-full w-full max-w-sm flex-col border-l border-line bg-paper shadow-xl transition-transform duration-300 ease-(--ease-plot) data-closed:translate-x-full motion-reduce:transition-none dark:border-night-line dark:bg-night"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3 dark:border-night-line">
            <DialogTitle className="font-semiwide text-lg font-extrabold uppercase text-ink dark:text-snow">
              Filtres
            </DialogTitle>
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              aria-label="Fermer les filtres"
              className="-mr-2 flex size-11 cursor-pointer items-center justify-center rounded-sm text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow"
            >
              <XMarkIcon className="size-6" aria-hidden="true" />
            </button>
          </div>
          <div className="flex-1 space-y-6 overflow-y-auto overscroll-contain px-4 py-5">{children}</div>
          <div className="flex items-center gap-3 border-t border-line px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] dark:border-night-line">
            <Button type="button" variant="ghost" onClick={onClear} disabled={activeCount === 0}>
              Effacer
            </Button>
            <Button type="button" className="flex-1" onClick={() => onOpenChange(false)}>
              {resultLabel}
            </Button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}
