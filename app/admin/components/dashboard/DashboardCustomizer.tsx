'use client';

import React, { useMemo, useRef, useState } from 'react';
import {
  Bars3Icon,
  ChevronDownIcon,
  ChevronUpIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import FuseButton from '@/app/components/reactbits/FuseButton';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { useDashboardLayout, type SaveStatus } from './DashboardLayoutContext';
import { useDragReorder } from './useDragReorder';
import {
  QUICK_ACTIONS,
  QUICK_ACTION_TONE_CLASS,
  quickActionDefinition,
  type QuickActionDefinition,
} from '../../lib/dashboard-actions-catalog';
import {
  MAX_QUICK_ACTIONS,
  addQuickAction,
  defaultDashboardLayout,
  layoutsEqual,
  moveQuickAction,
  removeQuickAction,
  type DashboardLayout,
  type QuickActionId,
} from '../../lib/dashboard-layout';

const SAVE_LABEL: Record<SaveStatus, string> = {
  idle: 'Les changements sont enregistrés automatiquement',
  saving: 'Enregistrement…',
  saved: 'Enregistré pour votre compte',
  local: 'Enregistré sur cet appareil seulement',
};

const iconButton =
  'inline-flex h-9 w-9 min-h-[36px] min-w-[36px] items-center justify-center rounded-sm border border-line text-ink-3 transition-colors hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:pointer-events-none disabled:opacity-40 dark:border-night-line dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow';

/** Normalised for a forgiving search: case and accents ignored. */
const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

/**
 * The customise panel above the sections: the header buttons (add, order, remove), a reset with
 * undo (React Bits FuseButton) and how the sections are arranged. Sections themselves are moved in
 * place (DashboardSections).
 */
export default function DashboardCustomizer(): React.ReactElement | null {
  const { layout, setLayout, editing, setEditing, saveStatus, announce, actionContext } = useDashboardLayout();
  const [query, setQuery] = useState('');
  const beforeReset = useRef<DashboardLayout | null>(null);
  const isDefault = layoutsEqual(layout, defaultDashboardLayout());

  const drag = useDragReorder<'actions'>({
    zones: { actions: layout.quickActions },
    allowZoneChange: false,
    onDrop: (id, target) => {
      const action = id as QuickActionId;
      setLayout((prev) => moveQuickAction(prev, action, target.index));
      announce(`${quickActionDefinition(action)?.name ?? 'Bouton'} : position ${target.index + 1} sur ${layout.quickActions.length}.`);
    },
    onCancel: () => announce('Déplacement annulé.'),
  });

  const available = useMemo(() => {
    const q = fold(query.trim());
    return QUICK_ACTIONS.filter(
      (action) =>
        !layout.quickActions.includes(action.id) &&
        (!q || fold(`${action.name} ${action.description} ${action.group}`).includes(q))
    );
  }, [layout.quickActions, query]);

  const groups = useMemo(() => {
    const map = new Map<string, QuickActionDefinition[]>();
    for (const action of available) map.set(action.group, [...(map.get(action.group) ?? []), action]);
    return [...map.entries()];
  }, [available]);

  if (!editing) return null;

  const full = layout.quickActions.length >= MAX_QUICK_ACTIONS;

  const step = (id: QuickActionId, direction: -1 | 1): void => {
    const index = layout.quickActions.indexOf(id);
    const next = index + direction;
    if (next < 0 || next >= layout.quickActions.length) return;
    setLayout((prev) => moveQuickAction(prev, id, next));
    announce(`${quickActionDefinition(id)?.name ?? 'Bouton'} : position ${next + 1} sur ${layout.quickActions.length}.`);
  };

  return (
    <section
      id="dashboard-customizer"
      aria-labelledby="dashboard-customizer-heading"
      className="corner-ticks rounded-md border border-ink/70 bg-paper p-5 sm:p-6 space-y-6 dark:border-snow-3 dark:bg-night-2"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4 dark:border-night-line">
        <div className="space-y-1">
          <h2
            id="dashboard-customizer-heading"
            className="font-wide text-base font-extrabold uppercase tracking-tight text-ink dark:text-snow"
          >
            Personnaliser le Quartier Général
          </h2>
          <p className="text-xs text-ink-3 dark:text-snow-3">
            Choisissez vos boutons, glissez les sections par leur poignée{' '}
            <Bars3Icon className="inline h-3.5 w-3.5 align-text-bottom" aria-hidden="true" /> ou utilisez les flèches,
            masquez ce dont vous n’avez pas besoin.
          </p>
          <p className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3" aria-live="polite">
            {SAVE_LABEL[saveStatus]}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <FuseButton
            label="Réinitialiser"
            undoLabel="Annuler"
            doneLabel="Disposition par défaut"
            size="sm"
            radius={4}
            undoWindow={6000}
            fuse="bottom"
            fuseThickness={2}
            disabled={isDefault}
            className="border border-line font-narrow font-bold uppercase tracking-[0.07em] dark:border-night-line"
            onCommit={() => {
              beforeReset.current = layout;
              setLayout(defaultDashboardLayout());
              announce('Disposition par défaut rétablie. Annuler reste possible quelques secondes.');
            }}
            onUndo={() => {
              if (beforeReset.current) setLayout(beforeReset.current);
              beforeReset.current = null;
              announce('Votre disposition est revenue.');
            }}
            onFuseEnd={() => {
              beforeReset.current = null;
            }}
          />
          <button
            type="button"
            onClick={() => setEditing(false)}
            className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}
          >
            Terminer
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* The header's buttons, in order */}
        <div className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
              Vos boutons
            </h3>
            <span className="font-narrow text-xs font-bold tabular-nums text-ink-3 dark:text-snow-3">
              {layout.quickActions.length} / {MAX_QUICK_ACTIONS}
            </span>
          </div>
          {layout.quickActions.length === 0 ? (
            <p className="rounded-sm border border-dashed border-line px-3 py-4 text-xs text-ink-3 dark:border-night-line dark:text-snow-3">
              Aucun bouton : ajoutez ceux dont vous avez besoin depuis la liste.
            </p>
          ) : (
            <ol ref={drag.zoneRef('actions')} aria-label="Vos boutons, dans l’ordre" className="relative space-y-1.5">
              {layout.quickActions.map((id, index) => {
                const action = quickActionDefinition(id);
                if (!action) return null;
                const Icon = action.icon;
                const lifted = drag.view?.id === id;
                const shown = action.resolve(actionContext) !== null;
                return (
                  <li
                    key={id}
                    data-reorder-id={id}
                    style={lifted ? { translate: `${drag.view?.dx ?? 0}px ${drag.view?.dy ?? 0}px` } : undefined}
                    className={cn(
                      'grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-sm border border-line bg-white px-2 py-1.5 text-xs dark:border-night-line dark:bg-night',
                      lifted && 'pointer-events-none relative z-20 scale-[1.01] shadow-[0_10px_25px_-5px_rgba(22,24,27,0.18)]'
                    )}
                  >
                    <button
                      type="button"
                      aria-label={`Glisser ${action.name}`}
                      className={cn(iconButton, 'border-transparent')}
                      {...drag.handleProps(id, 'actions')}
                    >
                      <Bars3Icon className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <span className="flex min-w-0 items-center gap-2">
                      <Icon className={cn('h-4 w-4 shrink-0', QUICK_ACTION_TONE_CLASS[action.tone])} aria-hidden="true" />
                      <span className="truncate font-semibold text-ink dark:text-snow">{action.name}</span>
                      {!shown && (
                        <span className="shrink-0 text-ink-3 dark:text-snow-3">(masqué pour l’instant)</span>
                      )}
                    </span>
                    <span className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Monter ${action.name}`}
                        disabled={index === 0}
                        onClick={() => step(id, -1)}
                        className={iconButton}
                      >
                        <ChevronUpIcon className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Descendre ${action.name}`}
                        disabled={index === layout.quickActions.length - 1}
                        onClick={() => step(id, 1)}
                        className={iconButton}
                      >
                        <ChevronDownIcon className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Retirer ${action.name}`}
                        onClick={() => {
                          setLayout((prev) => removeQuickAction(prev, id));
                          announce(`${action.name} retiré.`);
                        }}
                        className={cn(iconButton, 'hover:text-brand-strong dark:hover:text-brand-soft')}
                      >
                        <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </span>
                  </li>
                );
              })}
              {drag.view?.marker && (
                <li
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 h-0.5 -translate-y-1/2 bg-brand"
                  style={{ top: drag.view.marker.top }}
                />
              )}
            </ol>
          )}
        </div>

        {/* Buttons to add */}
        <div className="space-y-3">
          <h3 className="font-semiwide text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
            Ajouter un bouton
          </h3>
          <label className="relative block">
            <span className="sr-only">Chercher un bouton</span>
            <MagnifyingGlassIcon
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3 dark:text-snow-3"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Chercher : sortie, membre, banque…"
              className="h-10 w-full rounded-sm border border-line bg-white pl-9 pr-3 text-sm text-ink placeholder:text-ink-3 focus:border-ink focus:outline-none focus:ring-0 dark:border-night-line dark:bg-night dark:text-snow dark:placeholder:text-snow-3"
            />
          </label>
          {full && (
            <p className="text-xs text-ambre-ink dark:text-ambre">
              {MAX_QUICK_ACTIONS} boutons au maximum : retirez-en un pour en ajouter un autre.
            </p>
          )}
          <div className="max-h-[22rem] space-y-4 overflow-y-auto overscroll-contain pr-1">
            {groups.length === 0 ? (
              <p className="text-xs text-ink-3 dark:text-snow-3">
                {query ? 'Aucun bouton ne correspond.' : 'Tous les boutons sont déjà dans votre barre.'}
              </p>
            ) : (
              groups.map(([group, actions]) => (
                <div key={group} className="space-y-1.5">
                  <h4 className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
                    {group}
                  </h4>
                  <ul className="divide-y divide-line/70 dark:divide-night-line">
                    {actions.map((action) => {
                      const Icon = action.icon;
                      return (
                        <li key={action.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                          <span className="flex min-w-0 items-start gap-2">
                            <Icon
                              className={cn('mt-0.5 h-4 w-4 shrink-0', QUICK_ACTION_TONE_CLASS[action.tone])}
                              aria-hidden="true"
                            />
                            <span className="min-w-0">
                              <span className="block font-semibold text-ink dark:text-snow">{action.name}</span>
                              <span className="block text-ink-3 dark:text-snow-3">{action.description}</span>
                            </span>
                          </span>
                          <button
                            type="button"
                            disabled={full}
                            aria-label={`Ajouter ${action.name}`}
                            onClick={() => {
                              setLayout((prev) => addQuickAction(prev, action.id));
                              announce(`${action.name} ajouté en position ${layout.quickActions.length + 1}.`);
                            }}
                            className={buttonVariants({ variant: 'admin-secondary', size: 'sm', className: 'shrink-0' })}
                          >
                            <PlusIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                            <span>Ajouter</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
