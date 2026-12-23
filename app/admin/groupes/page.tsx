'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ArrowUturnLeftIcon,
  ArrowsPointingInIcon,
  PlusIcon,
  TagIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import AdminPageHeader from '../components/AdminPageHeader';
import AdminSection from '../components/AdminSection';
import { adminInputClass } from '../components/admin-field-classes';
import { adminRowActionClass } from '../components/AdminRowActions';
import { adminEyebrowClass, adminInsetClass, adminLedgerClass } from '../components/admin-ui';
import { buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import { useGroupLabels } from '@/app/context/GroupLabelsContext';
import {
  GROUP_ALIAS_MAX_COUNT,
  GROUP_CODE_MAX_LENGTH,
  GROUP_LABEL_MAX_LENGTH,
  GROUP_MAX_COUNT,
  type GroupDefinition,
  type GroupSettings,
} from '@/app/constants/groups';
import { groupCodes, groupKey } from '@/app/lib/groupLabels';
import { isSameGrouping, proposeGroupMerge } from '@/app/lib/groupMergeProposal';
import { Select } from '@/app/components/ui/Select';

type Usage = Record<string, { code: string; count: number }>;

/** Editable row; `id` keeps React from recreating inputs when rows move. */
interface Row extends GroupDefinition {
  id: string;
  aliases: string[];
}

let rowSeq = 0;
const toRows = (groups: GroupDefinition[]): Row[] =>
  groups.map((g) => ({ ...g, aliases: g.aliases ?? [], id: `row-${rowSeq++}` }));

/** Rows as sent to the API: trimmed, merged codes only when there are some. */
const toDefinitions = (rows: Array<GroupDefinition>): GroupDefinition[] =>
  rows.map(({ code, label, aliases }) =>
    aliases && aliases.length > 0
      ? { code: code.trim(), label: label.trim(), aliases }
      : { code: code.trim(), label: label.trim() }
  );

/** "A, A-" for previews and status messages. */
const codeList = (group: GroupDefinition): string => groupCodes(group).join(', ');

/** Per-row error messages (French), computed on the client before saving. */
function validateRows(rows: Row[]): Record<string, { code?: string; label?: string }> {
  const errors: Record<string, { code?: string; label?: string }> = {};
  // Count every value first so all rows sharing a duplicate are flagged, not only the later one.
  const codeCount = new Map<string, number>();
  const labelCount = new Map<string, number>();
  for (const row of rows) {
    const label = groupKey(row.label);
    // Merged codes count too: a stored code belongs to one group only.
    for (const c of groupCodes(row)) {
      const code = groupKey(c);
      if (code) codeCount.set(code, (codeCount.get(code) ?? 0) + 1);
    }
    if (label) labelCount.set(label, (labelCount.get(label) ?? 0) + 1);
  }
  for (const row of rows) {
    const e: { code?: string; label?: string } = {};
    const code = groupKey(row.code);
    const label = groupKey(row.label);
    if (!code) e.code = 'Saisissez le code enregistré, par exemple A.';
    else if ((codeCount.get(code) ?? 0) > 1)
      e.code = `Le code ${row.code.trim()} est déjà utilisé par un autre groupe. Gardez-le à un seul endroit.`;
    if (!label) e.label = 'Saisissez le nom à afficher, par exemple GR1.';
    else if ((labelCount.get(label) ?? 0) > 1)
      e.label = `Le nom ${row.label.trim()} est déjà utilisé par un autre groupe. Choisissez un nom unique.`;
    if (e.code || e.label) errors[row.id] = e;
  }
  return errors;
}

/** The shared admin field, flagged in route red when invalid. */
const inputClass = cn(adminInputClass, 'aria-[invalid=true]:border-brand aria-[invalid=true]:bg-brand/5');

/** Square hairline icon button of the admin rows (order, remove). */
const iconButtonClass = cn(adminRowActionClass, 'disabled:cursor-not-allowed disabled:opacity-40');

export default function AdminGroupesPage(): React.ReactElement {
  const router = useRouter();
  const { setSettings } = useGroupLabels();
  const [rows, setRows] = useState<Row[]>([]);
  const [saved, setSaved] = useState<GroupDefinition[]>([]);
  const [usage, setUsage] = useState<Usage>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [status, setStatus] = useState('');

  // Bumped by "Réessayer" to refetch; state only changes in the async callbacks.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/group-settings', { cache: 'no-store' })
      .then(async (res) => {
        if (!res.ok) throw new Error();
        return (await res.json()) as { settings: GroupSettings; usage: Usage };
      })
      .then((data) => {
        if (cancelled) return;
        setRows(toRows(data.settings.groups));
        setSaved(data.settings.groups);
        setUsage(data.usage ?? {});
      })
      .catch(() => {
        if (!cancelled)
          setLoadError(
            'Impossible de charger les groupes. Vérifiez votre connexion puis réessayez.'
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const errors = useMemo(() => validateRows(rows), [rows]);
  const hasErrors = Object.keys(errors).length > 0;
  const dirty = useMemo(
    () => JSON.stringify(toDefinitions(rows)) !== JSON.stringify(toDefinitions(saved)),
    [rows, saved]
  );

  // Proposed merge into GR1–GR4 + VTT + Gravel, from the codes on screen and those found in the data.
  const proposal = useMemo(
    () =>
      proposeGroupMerge(
        toDefinitions(rows),
        Object.values(usage).map((u) => u.code)
      ),
    [rows, usage]
  );
  const proposalPending = !isSameGrouping(toDefinitions(rows), proposal.groups);
  const usageOf = (group: GroupDefinition): number =>
    groupCodes(group).reduce((sum, c) => sum + (usage[groupKey(c)]?.count ?? 0), 0);

  // Codes present in members / leaderboard data but attached to no group.
  const unconfigured = useMemo(() => {
    const configured = new Set(rows.flatMap((r) => groupCodes(r).map(groupKey)));
    return Object.entries(usage)
      .filter(([key]) => !configured.has(key))
      .map(([, u]) => u)
      .sort((a, b) => a.code.localeCompare(b.code, 'fr'));
  }, [rows, usage]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const handler = (e: BeforeUnloadEvent): void => e.preventDefault();
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  const updateRow = (id: string, patch: Partial<Omit<Row, 'id'>>): void =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));

  const move = (index: number, delta: -1 | 1): void => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return;
    const next = [...rows];
    [next[index], next[target]] = [next[target], next[index]];
    setRows(next);
    const moved = next[target];
    setStatus(`${moved.label || moved.code} déplacé en position ${target + 1} sur ${next.length}.`);
  };

  const addRow = (code: string): void => {
    const clean = code.trim().slice(0, GROUP_CODE_MAX_LENGTH);
    if (!clean || rows.length >= GROUP_MAX_COUNT) return;
    if (rows.some((r) => groupKey(r.code) === groupKey(clean))) {
      toast.error(`Le code ${clean} est déjà dans la liste.`);
      return;
    }
    if (rows.some((r) => r.aliases.some((a) => groupKey(a) === groupKey(clean)))) {
      toast.error(`Le code ${clean} est déjà fusionné dans un groupe. Détachez-le d'abord.`);
      return;
    }
    setRows((prev) => [...prev, ...toRows([{ code: clean, label: clean }])]);
    setStatus(`Groupe ${clean} ajouté en fin de liste.`);
  };

  const removeRow = (row: Row): void => {
    setRows((prev) => prev.filter((r) => r.id !== row.id));
    setStatus(
      `Groupe ${row.label || row.code} retiré de la liste. Les fiches ${codeList(row)} afficheront à nouveau leur code.`
    );
  };

  const attachCode = (row: Row, code: string): void => {
    if (!code || row.aliases.length >= GROUP_ALIAS_MAX_COUNT) return;
    updateRow(row.id, { aliases: [...row.aliases, code] });
    setStatus(`Code ${code} fusionné dans ${row.label || row.code}.`);
  };

  const detachCode = (row: Row, code: string): void => {
    updateRow(row.id, { aliases: row.aliases.filter((a) => a !== code) });
    setStatus(`Code ${code} détaché de ${row.label || row.code}. Il s'affichera tel quel.`);
  };

  const applyProposal = (): void => {
    setRows(toRows(proposal.groups));
    setSubmitted(false);
    setStatus(
      'Proposition appliquée. Renommez les groupes si besoin, puis enregistrez pour la mettre en ligne.'
    );
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>): Promise<void> => {
    e.preventDefault();
    setSubmitted(true);
    if (hasErrors) {
      const firstId = Object.keys(errors)[0];
      const field = errors[firstId].code ? 'code' : 'label';
      document.getElementById(`${field}-${firstId}`)?.focus();
      return;
    }
    setSaving(true);
    try {
      const payload = { groups: toDefinitions(rows) };
      const res = await fetch('/api/admin/group-settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "L'enregistrement a échoué.");
      const settings = data.settings as GroupSettings;
      setSaved(settings.groups);
      setRows(toRows(settings.groups));
      setSettings(settings);
      setSubmitted(false);
      toast.success('Noms des groupes enregistrés. Ils sont visibles partout sur le site.');
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "L'enregistrement a échoué. Réessayez.");
    } finally {
      setSaving(false);
    }
  };

  const showError = (id: string, field: 'code' | 'label'): string | undefined =>
    submitted ? errors[id]?.[field] : undefined;

  return (
    <div className="space-y-6">
      <AdminPageHeader
        id="groupes-header-section"
        title="Groupes & Pelotons"
        sheet="Groupes"
        icon={TagIcon}
        description="Nom affiché de chaque groupe et fusion des anciens codes : l’historique ne change pas et chaque fusion se défait."
        legend={
          loading || loadError
            ? undefined
            : [{ term: 'Groupes', value: `${rows.length} / ${GROUP_MAX_COUNT}` }]
        }
      />

      <p role="status" className="sr-only">
        {status}
      </p>

      {loading ? (
        <p className="text-xs text-ink-3 dark:text-snow-3" aria-busy="true">
          Chargement des groupes…
        </p>
      ) : loadError ? (
        <div className="space-y-3 rounded-md border border-brand/30 bg-brand-tint px-4 py-3 dark:bg-brand/15">
          <p className="text-xs font-semibold text-brand-strong dark:text-brand-soft">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              setLoadError(null);
              setReloadKey((k) => k + 1);
            }}
            className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
          >
            Réessayer
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {proposalPending && (
            <AdminSection
              id="groupes-proposal"
              title="Proposition de regroupement"
              description="Quatre groupes route, un groupe VTT et un groupe Gravel : les anciens codes rejoignent leur groupe, renommable avant l’enregistrement."
            >
              <div className="space-y-3">
                <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {proposal.groups.map((g) => {
                    const n = usageOf(g);
                    return (
                      <li
                        key={g.code}
                        className={cn(
                          adminInsetClass,
                          'flex items-baseline justify-between gap-3 px-3 py-2 text-xs'
                        )}
                      >
                        <span className="min-w-0">
                          <span className="font-narrow font-bold text-ink dark:text-snow">
                            {g.label}
                          </span>
                          <span className="sr-only"> regroupe </span>
                          <span aria-hidden="true" className="text-ink-3 dark:text-snow-3">
                            {' '}
                            ←{' '}
                          </span>
                          <span className="break-words font-narrow tabular-nums text-ink-2 dark:text-snow-2">
                            {codeList(g)}
                          </span>
                        </span>
                        <span className="shrink-0 font-narrow text-xs text-ink-3 tabular-nums dark:text-snow-3">
                          {n} {n > 1 ? 'fiches' : 'fiche'}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {proposal.unmatched.length > 0 && (
                  <p className="text-xs text-ink-3 dark:text-snow-3">
                    Codes non reconnus, laissés tels quels :{' '}
                    <span className="font-narrow tabular-nums text-ink-2 dark:text-snow-2">
                      {proposal.unmatched.join(', ')}
                    </span>
                  </p>
                )}
                <button
                  type="button"
                  onClick={applyProposal}
                  className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}
                >
                  <ArrowsPointingInIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                  Appliquer la proposition
                </button>
              </div>
            </AdminSection>
          )}

          {/* Dashboard split: the group list on the left, the label preview beside it. */}
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-8">
              <AdminSection
                id="groupes-list"
                tone="band"
                flush
                title="Légende des groupes"
                description="Cet ordre est celui des filtres, légendes et statistiques."
              >
                {rows.length === 0 ? (
                  <p className="px-5 py-4 text-xs text-ink-3 dark:text-snow-3">
                    Aucun groupe configuré : les codes s&apos;affichent tels quels. Ajoutez un
                    groupe ci-dessous.
                  </p>
                ) : (
                  <ol className={adminLedgerClass}>
                    {rows.map((row, index) => {
                      const count = usageOf(row);
                      const isSavedCode = saved.some(
                        (g) => groupKey(g.code) === groupKey(row.code)
                      );
                      const codeError = showError(row.id, 'code');
                      const labelError = showError(row.id, 'label');
                      return (
                        <li
                          key={row.id}
                          className="grid grid-cols-[auto_1fr_auto] items-start gap-x-3 gap-y-2 px-5 py-3 sm:grid-cols-[auto_6rem_1fr_5.5rem_auto] sm:items-center"
                        >
                          {/* Order controls */}
                          <div className="row-span-2 flex gap-1 sm:row-span-1">
                            <button
                              type="button"
                              className={iconButtonClass}
                              onClick={() => move(index, -1)}
                              disabled={index === 0}
                              aria-label={`Monter ${row.label || row.code}`}
                            >
                              <ArrowUpIcon className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className={iconButtonClass}
                              onClick={() => move(index, 1)}
                              disabled={index === rows.length - 1}
                              aria-label={`Descendre ${row.label || row.code}`}
                            >
                              <ArrowDownIcon className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>

                          {/* Stored code */}
                          <div className="min-w-0">
                            <label
                              htmlFor={`code-${row.id}`}
                              className={cn(adminEyebrowClass, 'block')}
                            >
                              Code
                            </label>
                            {isSavedCode ? (
                              <p
                                id={`code-${row.id}`}
                                className="py-2 font-narrow text-sm font-bold text-ink tabular-nums dark:text-snow"
                              >
                                {row.code}
                              </p>
                            ) : (
                              <input
                                id={`code-${row.id}`}
                                type="text"
                                value={row.code}
                                required
                                maxLength={GROUP_CODE_MAX_LENGTH}
                                autoComplete="off"
                                spellCheck={false}
                                onChange={(e) => updateRow(row.id, { code: e.target.value })}
                                aria-invalid={codeError ? 'true' : 'false'}
                                aria-describedby={codeError ? `code-error-${row.id}` : undefined}
                                className={`${inputClass} font-narrow tabular-nums`}
                              />
                            )}
                            {codeError && (
                              <p id={`code-error-${row.id}`} className="mt-1 text-xs text-brand">
                                Erreur : {codeError}
                              </p>
                            )}
                          </div>

                          {/* Display label */}
                          <div className="col-start-2 col-span-2 min-w-0 sm:col-span-1 sm:col-start-auto">
                            <label
                              htmlFor={`label-${row.id}`}
                              className={cn(adminEyebrowClass, 'block')}
                            >
                              Nom affiché
                            </label>
                            <input
                              id={`label-${row.id}`}
                              type="text"
                              value={row.label}
                              required
                              maxLength={GROUP_LABEL_MAX_LENGTH}
                              autoComplete="off"
                              placeholder="GR1"
                              onChange={(e) => updateRow(row.id, { label: e.target.value })}
                              aria-invalid={labelError ? 'true' : 'false'}
                              aria-describedby={labelError ? `label-error-${row.id}` : undefined}
                              className={inputClass}
                            />
                            {labelError && (
                              <p id={`label-error-${row.id}`} className="mt-1 text-xs text-brand">
                                Erreur : {labelError}
                              </p>
                            )}
                          </div>

                          {/* Usage */}
                          <p className="col-start-2 text-xs text-ink-3 sm:col-start-auto sm:text-right dark:text-snow-3">
                            <span className="font-semiwide text-sm font-bold text-ink tabular-nums dark:text-snow">
                              {count}
                            </span>{' '}
                            {count > 1 ? 'personnes' : 'personne'}
                          </p>

                          {/* Remove */}
                          <button
                            type="button"
                            className={cn(
                              iconButtonClass,
                              'col-start-3 row-start-1 hover:text-brand-strong sm:col-start-auto sm:row-start-auto dark:hover:text-brand-soft'
                            )}
                            onClick={() => removeRow(row)}
                            aria-label={`Retirer le groupe ${row.code} de la liste`}
                          >
                            <TrashIcon className="h-4 w-4" aria-hidden="true" />
                          </button>

                          {/* Merged codes */}
                          {(row.aliases.length > 0 || unconfigured.length > 0) && (
                            <div className="col-span-full flex flex-wrap items-center gap-2 sm:col-start-2 sm:col-end-5">
                              <span className={adminEyebrowClass}>Codes fusionnés</span>
                              {row.aliases.length === 0 && (
                                <span className="text-xs text-ink-3 dark:text-snow-3">aucun</span>
                              )}
                              {row.aliases.map((alias) => (
                                <span
                                  key={alias}
                                  className="inline-flex items-center gap-1 rounded-full border border-line bg-paper-2 py-0.5 pl-2.5 pr-1 text-xs dark:bg-night-3 dark:border-night-line"
                                >
                                  <span className="font-narrow tabular-nums font-bold text-ink dark:text-snow">
                                    {alias}
                                  </span>
                                  <span className="text-ink-3 tabular-nums dark:text-snow-3">
                                    · {usage[groupKey(alias)]?.count ?? 0}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => detachCode(row, alias)}
                                    aria-label={`Détacher le code ${alias} de ${row.label || row.code}`}
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-full text-ink-3 hover:bg-line hover:text-ink focus-visible:outline-2 focus-visible:outline-brand dark:text-snow-3 dark:hover:text-snow"
                                  >
                                    <XMarkIcon className="h-3.5 w-3.5" aria-hidden="true" />
                                  </button>
                                </span>
                              ))}
                              {unconfigured.length > 0 &&
                                row.aliases.length < GROUP_ALIAS_MAX_COUNT && (
                                  <>
                                    <label htmlFor={`attach-${row.id}`} className="sr-only">
                                      Fusionner un code dans {row.label || row.code}
                                    </label>
                                    <Select
                                      id={`attach-${row.id}`}
                                      value=""
                                      onChange={(e) => attachCode(row, e.target.value)}
                                      className="min-h-9 rounded-md border border-dashed border-line-strong bg-white px-2 py-1 text-xs text-ink-2 hover:border-ink-3 focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 dark:bg-night dark:text-snow-2 dark:border-night-line"
                                    >
                                      <option value="">+ Fusionner un code…</option>
                                      {unconfigured.map((u) => (
                                        <option key={u.code} value={u.code}>
                                          {u.code} ({u.count})
                                        </option>
                                      ))}
                                    </Select>
                                  </>
                                )}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                )}

                <div className="space-y-3 border-t border-line bg-paper-2 px-5 py-4 dark:bg-night dark:border-night-line">
                  {unconfigured.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs text-ink-2 dark:text-snow-2">
                        Codes trouvés dans les fiches mais rattachés à aucun groupe (affichés tels
                        quels). Ajoutez-en un comme nouveau groupe, ou fusionnez-le dans un groupe
                        existant ci-dessus :
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {unconfigured.map((u) => (
                          <button
                            key={u.code}
                            type="button"
                            onClick={() => addRow(u.code)}
                            disabled={rows.length >= GROUP_MAX_COUNT}
                            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-paper px-3 py-1.5 text-xs font-bold text-ink hover:border-ink-3 disabled:opacity-40 dark:bg-night dark:text-snow dark:border-night-line"
                          >
                            <PlusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="font-narrow tabular-nums">{u.code}</span>
                            <span className="text-ink-3 tabular-nums dark:text-snow-3">
                              · {u.count}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[8rem]">
                      <label
                        htmlFor="new-group-code"
                        className={cn(adminEyebrowClass, 'mb-1.5 block')}
                      >
                        Nouveau code
                      </label>
                      <input
                        id="new-group-code"
                        type="text"
                        value={newCode}
                        maxLength={GROUP_CODE_MAX_LENGTH}
                        autoComplete="off"
                        spellCheck={false}
                        placeholder="D"
                        onChange={(e) => setNewCode(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addRow(newCode);
                            setNewCode('');
                          }
                        }}
                        className={`${inputClass} font-narrow tabular-nums`}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        addRow(newCode);
                        setNewCode('');
                      }}
                      disabled={!newCode.trim() || rows.length >= GROUP_MAX_COUNT}
                      className={cn(
                        buttonVariants({ variant: 'admin-secondary', size: 'sm' }),
                        'disabled:cursor-not-allowed disabled:opacity-40'
                      )}
                    >
                      <PlusIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                      Ajouter le groupe
                    </button>
                  </div>
                </div>
              </AdminSection>

              <div className="flex flex-wrap items-center justify-end gap-3">
                {dirty && (
                  <p className="mr-auto text-xs text-ink-2 dark:text-snow-2">
                    Modifications non enregistrées.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setRows(toRows(saved));
                    setSubmitted(false);
                    setStatus('Modifications annulées.');
                  }}
                  disabled={!dirty || saving}
                  className={cn(
                    buttonVariants({ variant: 'admin-secondary' }),
                    'disabled:cursor-not-allowed disabled:opacity-40'
                  )}
                >
                  <ArrowUturnLeftIcon className="h-4 w-4 text-brand" aria-hidden="true" />
                  Annuler les modifications
                </button>
                <button
                  type="submit"
                  disabled={!dirty || saving}
                  className={cn(
                    buttonVariants({ variant: 'admin-primary' }),
                    'disabled:cursor-not-allowed disabled:opacity-50'
                  )}
                >
                  {saving ? 'Enregistrement…' : 'Enregistrer les groupes'}
                </button>
              </div>
            </div>

            {/* Preview */}
            <AdminSection
              id="groupes-preview"
              title="Aperçu des étiquettes"
              className="lg:col-span-4"
            >
              <ul className="flex flex-wrap gap-2">
                {rows.map((row) => (
                  <li
                    key={row.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-1 text-xs dark:bg-night dark:border-night-line"
                  >
                    <span className="font-narrow tabular-nums text-ink-3 dark:text-snow-3">
                      {codeList(row).trim() || '?'}
                    </span>
                    <span aria-hidden="true" className="text-ink-3 dark:text-snow-3">
                      →
                    </span>
                    <span className="sr-only">s&apos;affiche</span>
                    <span className="font-narrow font-bold text-ink dark:text-snow">
                      {row.label.trim() || row.code.trim() || '?'}
                    </span>
                  </li>
                ))}
              </ul>
            </AdminSection>
          </div>
        </form>
      )}
    </div>
  );
}
