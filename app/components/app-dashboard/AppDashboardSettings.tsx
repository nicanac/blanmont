'use client';

import React, { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowDownIcon, ArrowUpIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { updateAppDashboardAction as serverUpdateAppDashboardAction } from '@/app/actions';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import {
  appDashboardRows,
  appWidget,
  normaliseAppDashboard,
  type AppWidgetId,
} from '@/app/lib/app-dashboard';
import { cn } from '@/app/utils/cn';
import { viaPractice } from '@/app/lib/brevet/gate';

// The practice of « Le Brevet » answers these itself (docs/brevet.md).
const updateAppDashboardAction = viaPractice('updateAppDashboardAction', () => serverUpdateAppDashboardAction);

type Row = { id: AppWidgetId; enabled: boolean };

const chosenOf = (rows: readonly Row[]): AppWidgetId[] => rows.filter((r) => r.enabled).map((r) => r.id);

/**
 * « Mon tableau de bord » on /profile (docs/pwa.md « Mon tableau »), shown only inside the installed
 * app: a switch per block and up/down buttons for the order. Moves keep the focus on the button
 * that was pressed and are announced once in a status line (no aria-live on the list).
 */
export default function AppDashboardSettings({ stored }: { stored: unknown }): React.ReactElement {
  const headingId = useId();
  const [rows, setRows] = useState<Row[]>(() => appDashboardRows(normaliseAppDashboard(stored)));
  const [saved, setSaved] = useState<AppWidgetId[]>(() => normaliseAppDashboard(stored));
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const refocus = useRef<{ id: AppWidgetId; dir: 'up' | 'down' } | null>(null);

  const chosen = chosenOf(rows);
  const dirty = chosen.join() !== saved.join();
  const empty = chosen.length === 0;

  // React moves the row's <li> in the DOM, which drops the focus: put it back on the pressed button,
  // or on its twin when the row reached an end.
  useEffect(() => {
    const target = refocus.current;
    if (!target) return;
    refocus.current = null;
    const index = rows.findIndex((r) => r.id === target.id);
    const atEnd = target.dir === 'up' ? index === 0 : index === rows.length - 1;
    const dir = atEnd ? (target.dir === 'up' ? 'down' : 'up') : target.dir;
    buttons.current.get(`${target.id}:${dir}`)?.focus();
  }, [rows]);

  const move = (index: number, delta: -1 | 1): void => {
    const to = index + delta;
    if (to < 0 || to >= rows.length) return;
    const next = [...rows];
    const [row] = next.splice(index, 1);
    next.splice(to, 0, row);
    refocus.current = { id: row.id, dir: delta < 0 ? 'up' : 'down' };
    setRows(next);
    setStatus(`« ${appWidget(row.id).label} » en position ${to + 1} sur ${next.length}.`);
  };

  const toggle = (index: number): void => {
    const next = rows.map((r, i) => (i === index ? { ...r, enabled: !r.enabled } : r));
    setRows(next);
    const row = next[index];
    setStatus(`« ${appWidget(row.id).label} » ${row.enabled ? 'affiché' : 'masqué'} sur votre tableau.`);
  };

  const save = async (): Promise<void> => {
    if (empty || saving) return;
    setSaving(true);
    try {
      const result = await updateAppDashboardAction({ widgets: chosen });
      if (result.success) {
        setSaved(chosen);
        toast.success('Votre tableau est enregistré.');
      } else {
        toast.error(result.error);
      }
    } catch {
      toast.error('Enregistrement impossible. Réessayez dans un instant.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      id="mon-tableau"
      aria-labelledby={headingId}
      className="scroll-mt-20 rounded-md border border-line bg-white p-6 sm:p-8 dark:border-night-line dark:bg-night-2"
    >
      <p className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-brand dark:text-brand-soft">
        App Blanmont
      </p>
      <h2 id={headingId} className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl dark:text-snow">
        Mon tableau de bord
      </h2>
      <p className="mt-1 text-xs text-ink-3 sm:text-sm dark:text-snow-3">
        Les blocs de l’écran d’ouverture de l’app, dans l’ordre de votre choix.
      </p>

      <ol className="mt-5 divide-y divide-paper-2 border-y border-line dark:divide-night-line dark:border-night-line">
        {rows.map((row, index) => {
          const widget = appWidget(row.id);
          const switchId = `tableau-${row.id}`;
          const first = index === 0;
          const last = index === rows.length - 1;
          return (
            <li key={row.id} className="flex items-center gap-3 py-3">
              <span
                className={cn(
                  'w-5 shrink-0 text-right font-narrow text-sm font-bold tabular-nums',
                  row.enabled ? 'text-brand dark:text-brand-soft' : 'text-ink-3 dark:text-snow-3'
                )}
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <label htmlFor={switchId} className="min-w-0 flex-1 cursor-pointer">
                <span
                  className={cn(
                    'block text-sm font-semibold',
                    row.enabled ? 'text-ink dark:text-snow' : 'text-ink-3 dark:text-snow-3'
                  )}
                >
                  {widget.label}
                </span>
                <span className="block text-xs text-ink-3 dark:text-snow-3">{widget.hint}</span>
              </label>
              <input
                id={switchId}
                type="checkbox"
                role="switch"
                {...({ switch: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
                checked={row.enabled}
                onChange={() => toggle(index)}
                className="h-5 w-10 shrink-0 cursor-pointer accent-brand focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand"
              />
              <span className="flex shrink-0 gap-1">
                {(['up', 'down'] as const).map((dir) => {
                  const atEnd = dir === 'up' ? first : last;
                  const Icon = dir === 'up' ? ArrowUpIcon : ArrowDownIcon;
                  return (
                    <button
                      key={dir}
                      type="button"
                      ref={(el) => {
                        if (el) buttons.current.set(`${row.id}:${dir}`, el);
                        else buttons.current.delete(`${row.id}:${dir}`);
                      }}
                      // aria-disabled, not disabled: a disabled button drops the focus at the ends.
                      aria-disabled={atEnd}
                      aria-label={`${dir === 'up' ? 'Monter' : 'Descendre'} « ${widget.label} »`}
                      onClick={() => move(index, dir === 'up' ? -1 : 1)}
                      className="inline-flex size-11 cursor-pointer items-center justify-center rounded-sm border border-line text-ink transition-colors hover:bg-paper-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-35 aria-disabled:hover:bg-transparent dark:border-night-line dark:text-snow dark:hover:bg-night-3"
                    >
                      <Icon className="size-4" aria-hidden="true" />
                    </button>
                  );
                })}
              </span>
            </li>
          );
        })}
      </ol>

      <p role="status" className="sr-only">
        {status}
      </p>
      {empty && (
        <p className="mt-3 text-sm font-semibold text-brand dark:text-brand-soft">Gardez au moins un bloc sur votre tableau.</p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Button type="button" onClick={save} disabled={!dirty || empty || saving}>
          {saving ? 'Enregistrement…' : 'Enregistrer'}
        </Button>
        <Link href="/mon-tableau" className={buttonVariants({ variant: 'outline' })}>
          Voir mon tableau
        </Link>
      </div>
    </section>
  );
}
