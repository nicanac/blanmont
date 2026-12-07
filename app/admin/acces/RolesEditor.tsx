'use client';

import React, { useId, useState } from 'react';
import { PlusIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';
import { adminEyebrowClass } from '../components/admin-ui';
import { adminInputClass, adminLabelClass } from '../components/admin-field-classes';
import { matrixRoleNameError, type MatrixRole } from '@/app/constants/admin-sections';

interface RolesEditorProps {
  /** The matrix columns of the draft, in display order. */
  roleDefs: MatrixRole[];
  /** Section ids per role key, for the counts. */
  roles: Record<string, string[]>;
  /** Built-in roles removed from the draft, offered back. */
  removed: { key: string; label: string }[];
  busy: boolean;
  onAdd: (label: string) => void;
  onRename: (key: string, label: string) => void;
  onRemove: (key: string) => void;
  onRestore: (key: string) => void;
}

const sectionCount = (n: number): string => (n === 0 ? 'aucune section' : n === 1 ? '1 section' : `${n} sections`);

/**
 * Roles of the access matrix (spec: docs/admin-rbac.md): create a role, rename or delete a created one,
 * remove a built-in club role and bring it back. Edits the draft only: « Enregistrer » stores everything.
 */
export default function RolesEditor({
  roleDefs,
  roles,
  removed,
  busy,
  onAdd,
  onRename,
  onRemove,
  onRestore,
}: RolesEditorProps): React.ReactElement {
  const ids = useId();
  const [name, setName] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ key: string; label: string; error: string | null } | null>(null);

  const customLabels = (exceptKey?: string): string[] =>
    roleDefs.filter((r) => r.custom && r.key !== exceptKey).map((r) => r.label);

  // Native form submission: Enter works without a custom key handler, IME composition included.
  const add = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const error = matrixRoleNameError(name, customLabels());
    setAddError(error);
    if (error) return;
    onAdd(name.trim());
    setName('');
  };

  const rename = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!editing) return;
    const error = matrixRoleNameError(editing.label, customLabels(editing.key));
    if (error) return void setEditing({ ...editing, error });
    onRename(editing.key, editing.label.trim());
    setEditing(null);
  };

  return (
    <div className="space-y-4 border-b border-line px-5 py-5 dark:border-night-line">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className={adminEyebrowClass}>Rôles de la matrice</h3>
        <p className="text-xs text-ink-3 dark:text-snow-3">Administrateur et Président ont toujours tout.</p>
      </div>

      <ul className="divide-y divide-line/60 rounded-md border border-line dark:divide-night-line dark:border-night-line">
        {roleDefs.map((r) => {
          const isEditing = editing?.key === r.key;
          return (
            <li key={r.key} className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2">
              {isEditing ? (
                <form onSubmit={rename} className="flex w-full flex-wrap items-start gap-2" noValidate>
                  <div className="min-w-0 flex-1">
                    <label htmlFor={`${ids}-rename`} className="sr-only">
                      Nouveau nom du rôle {r.label}
                    </label>
                    <input
                      id={`${ids}-rename`}
                      value={editing.label}
                      onChange={(e) => setEditing({ ...editing, label: e.target.value, error: null })}
                      maxLength={40}
                      autoFocus
                      autoComplete="off"
                      aria-invalid={editing.error ? true : undefined}
                      aria-describedby={[`${ids}-rename-hint`, editing.error && `${ids}-rename-error`].filter(Boolean).join(' ')}
                      className={adminInputClass}
                    />
                    {editing.error && (
                      <p id={`${ids}-rename-error`} role="alert" className="mt-1.5 text-xs text-brand-strong dark:text-brand-soft">
                        {editing.error}
                      </p>
                    )}
                    <p id={`${ids}-rename-hint`} className="mt-1.5 text-xs text-ink-3 dark:text-snow-3">
                      Les membres dont la fiche porte l’ancien nom perdent ces accès : mettez leur fiche à jour.
                    </p>
                  </div>
                  <div className="action-row flex gap-2">
                    <button type="submit" className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
                      Valider
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
                    >
                      Annuler
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="min-w-0 text-xs">
                    <span className="font-bold text-ink dark:text-snow">{r.label}</span>
                    <span className="text-ink-3 dark:text-snow-3">
                      {' · '}
                      <span className="tabular-nums">{sectionCount(roles[r.key]?.length ?? 0)}</span>
                      {' · '}
                      {r.custom ? 'créé ici' : 'rôle du club'}
                    </span>
                  </p>
                  <div className="action-row flex gap-2">
                    {r.custom && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setEditing({ key: r.key, label: r.label, error: null })}
                        aria-label={`Renommer le rôle ${r.label}`}
                        className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
                      >
                        Renommer
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onRemove(r.key)}
                      aria-label={`${r.custom ? 'Supprimer' : 'Retirer'} le rôle ${r.label}`}
                      className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
                    >
                      {r.custom ? 'Supprimer' : 'Retirer'}
                    </button>
                  </div>
                </>
              )}
            </li>
          );
        })}
        {roleDefs.length === 0 && (
          <li className="px-4 py-3 text-xs text-ink-3 dark:text-snow-3">
            Aucun rôle : seuls les administrateurs ouvrent l’administration.
          </li>
        )}
      </ul>

      {removed.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-3 dark:text-snow-3">Rôles retirés :</span>
          {removed.map((r) => (
            <button
              key={r.key}
              type="button"
              disabled={busy}
              onClick={() => onRestore(r.key)}
              aria-label={`Rétablir le rôle ${r.label}`}
              className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
            >
              <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {r.label}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={add} noValidate className="space-y-1.5">
        <label htmlFor={`${ids}-new`} className={adminLabelClass}>
          Nouveau rôle
        </label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <div className="min-w-0 sm:max-w-sm sm:flex-1">
            <input
              id={`${ids}-new`}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setAddError(null);
              }}
              maxLength={40}
              autoComplete="off"
              placeholder="ex. Traceur, Resp. maillots"
              disabled={busy}
              aria-invalid={addError ? true : undefined}
              aria-describedby={[`${ids}-new-hint`, addError && `${ids}-new-error`].filter(Boolean).join(' ')}
              className={adminInputClass}
            />
          </div>
          <button type="submit" disabled={busy || !name.trim()} className={buttonVariants({ variant: 'admin-secondary', size: 'default' })}>
            <PlusIcon className="h-4 w-4" aria-hidden="true" />
            Créer le rôle
          </button>
        </div>
        {addError && (
          <p id={`${ids}-new-error`} role="alert" className="text-xs text-brand-strong dark:text-brand-soft">
            {addError}
          </p>
        )}
        <p id={`${ids}-new-hint`} className="text-xs text-ink-3 dark:text-snow-3">
          Le rôle s’applique aux membres dont la fiche porte exactement ce nom (Membres du club → Spécialités, où il est proposé).
        </p>
      </form>
    </div>
  );
}
