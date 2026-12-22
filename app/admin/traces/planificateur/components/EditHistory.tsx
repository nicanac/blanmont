'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ArrowUturnLeftIcon, ArrowUturnRightIcon, ClockIcon, XMarkIcon } from '@heroicons/react/24/outline';
import { cn } from '@/app/utils/cn';
import { adminEyebrowClass, adminLedgerClass } from '../../../components/admin-ui';
import type { HistoryStep } from './useHistory';

/** Text being typed keeps its own Ctrl+Z. */
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !['file', 'checkbox', 'radio', 'button'].includes(target.type);
  return target instanceof HTMLTextAreaElement || target.isContentEditable;
}

/** Ctrl+Z goes back, Ctrl+Y or Ctrl+Maj+Z forward (Cmd on a Mac), wherever the focus is outside a text field. */
function useUndoKeys(onUndo: () => void, onRedo: () => void): void {
  const latest = useRef({ onUndo, onRedo });
  useEffect(() => {
    latest.current = { onUndo, onRedo };
  }, [onUndo, onRedo]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented || isTyping(e.target)) return;
      const key = e.key.toLowerCase();
      if (key !== 'z' && !(key === 'y' && !e.shiftKey)) return;
      e.preventDefault();
      if (key === 'y' || e.shiftKey) latest.current.onRedo();
      else latest.current.onUndo();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

const hour = new Intl.DateTimeFormat('fr-BE', { hour: '2-digit', minute: '2-digit' });

/** Square button drawn on the map. */
export const mapToolClass =
  'grid size-9 place-items-center text-ink transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand disabled:text-ink-3 disabled:opacity-50 dark:text-snow dark:hover:bg-night-3 dark:disabled:text-snow-3';

/**
 * Undo, redo and the list of every edit, on the map under the zoom buttons: the route is seen
 * changing while going back in time. Undone steps stay in the list until the next edit.
 */
export default function EditHistory<T>({
  steps,
  index,
  waiting,
  onGoTo,
  onCancel,
  figureOf,
}: {
  steps: readonly HistoryStep<T>[];
  index: number;
  /** An edit is being routed: undoing drops it. */
  waiting: boolean;
  onGoTo: (index: number) => void;
  onCancel: () => void;
  /** Length of the route at a step, « 83,4 km », when it is known. */
  figureOf: (value: T) => string | null;
}): React.ReactElement {
  const [open, setOpen] = useState(false);
  const [said, setSaid] = useState('');
  const listId = useId();
  const canUndo = waiting || index > 0;
  const canRedo = !waiting && index < steps.length - 1;
  const undo = (): void => {
    if (!canUndo) return;
    setSaid(waiting ? 'Modification abandonnée' : `Annulé : ${steps[index].label}`);
    if (waiting) onCancel();
    else onGoTo(index - 1);
  };
  const redo = (): void => {
    if (!canRedo) return;
    setSaid(`Rétabli : ${steps[index + 1].label}`);
    onGoTo(index + 1);
  };
  useUndoKeys(undo, redo);

  return (
    <>
      <div
        role="group"
        aria-label="Historique des modifications"
        className="absolute left-3 top-[90px] z-[400] grid divide-y divide-line overflow-hidden rounded-md border border-line bg-paper/95 dark:divide-night-line dark:border-night-line dark:bg-night-2/95"
      >
        <button type="button" className={mapToolClass} disabled={!canUndo} onClick={undo} aria-label="Annuler le dernier geste" aria-keyshortcuts="Control+Z Meta+Z" title="Annuler (Ctrl+Z)">
          <ArrowUturnLeftIcon className="size-4" aria-hidden="true" />
        </button>
        <button type="button" className={mapToolClass} disabled={!canRedo} onClick={redo} aria-label="Rétablir le geste annulé" aria-keyshortcuts="Control+Y Control+Shift+Z Meta+Shift+Z" title="Rétablir (Ctrl+Y)">
          <ArrowUturnRightIcon className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          className={cn(mapToolClass, open && 'bg-ink text-paper hover:bg-ink dark:bg-snow dark:text-night dark:hover:bg-snow')}
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen((o) => !o)}
          aria-label="Voir l’historique"
          title="Historique"
        >
          <ClockIcon className="size-4" aria-hidden="true" />
        </button>
      </div>
      <p role="status" className="sr-only">
        {said}
      </p>
      <section
        id={listId}
        hidden={!open}
        aria-label="Historique"
        className="absolute left-14 top-[90px] z-[450] w-64 max-w-[calc(100%-4.25rem)] rounded-md border border-line bg-paper dark:border-night-line dark:bg-night-2"
      >
        <div className="flex items-center justify-between border-b border-line pl-3 dark:border-night-line">
          <h3 className={adminEyebrowClass}>Historique</h3>
          <button type="button" className={mapToolClass} onClick={() => setOpen(false)} aria-label="Fermer l’historique">
            <XMarkIcon className="size-4" aria-hidden="true" />
          </button>
        </div>
        <ol reversed className={cn(adminLedgerClass, 'max-h-56 overflow-y-auto lg:max-h-80')}>
          {(open ? steps : [])
            .map((step, i) => {
              const figure = figureOf(step.value);
              return (
                <li key={step.id}>
                  <button
                    type="button"
                    disabled={waiting}
                    aria-current={i === index ? 'step' : undefined}
                    onClick={() => onGoTo(i)}
                    className={cn(
                      'block w-full border-l-4 px-2.5 py-1.5 text-left transition-colors hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand dark:hover:bg-night-3',
                      i === index ? 'border-l-brand bg-paper-2 dark:bg-night-3' : 'border-l-transparent'
                    )}
                  >
                    <span className={cn('block text-sm font-semibold', i > index ? 'text-ink-3 line-through dark:text-snow-3' : 'text-ink dark:text-snow')}>
                      {step.label}
                      {i > index ? <span className="sr-only"> (annulé)</span> : null}
                    </span>
                    <span className="block text-xs tabular-nums text-ink-3 dark:text-snow-3">
                      {hour.format(step.at)}
                      {figure ? ` · ${figure}` : ''}
                    </span>
                  </button>
                </li>
              );
            })
            .reverse()}
        </ol>
      </section>
    </>
  );
}
