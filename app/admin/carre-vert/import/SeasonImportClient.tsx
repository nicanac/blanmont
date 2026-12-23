'use client';

import React, { useCallback, useId, useMemo, useState, useTransition } from 'react';
import Link from 'next/link';
import {
  ArrowPathIcon,
  CheckCircleIcon,
  DocumentArrowUpIcon,
  ExclamationCircleIcon,
} from '@heroicons/react/24/outline';
import Badge from '@/app/components/ui/Badge';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminCheckboxClass, adminInputClass, adminLabelClass } from '@/app/admin/components/admin-field-classes';
import {
  adminInsetClass,
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTextLinkClass,
  adminThClass,
  adminTheadClass,
} from '@/app/admin/components/admin-ui';
import { ASSIGN_CREATE, ASSIGN_SKIP, FIRST_WEBSITE_SEASON } from '@/app/lib/carre-vert-season-assign';
import type { ColumnIssueReason } from '@/app/lib/carre-vert-season-sheet';
import {
  applySeasonImportAction,
  previewSeasonImportAction,
  type SeasonPreview,
} from './actions';
import type { ApplySeasonStats } from '@/app/lib/carre-vert-season-import';

type Step = 'upload' | 'review' | 'done';

const REASON_LABEL: Record<ColumnIssueReason, string> = {
  'out-of-order': 'revient en arrière',
  duplicate: 'date en double',
  weekday: 'jour de semaine, pas un férié',
};

const plural = (n: number, one: string, many = `${one}s`): string => (n > 1 ? many : one);

/** The year written in a workbook's first line or file name (« SORTIES SAISONS 2023 »), or null. */
function guessYear(text: string): number | null {
  const match = /(?:^|\D)(20\d{2})(?:\D|$)/.exec(text);
  return match ? Number(match[1]) : null;
}

const thClass = cn(adminThClass, 'px-3');
const tdClass = 'px-3 py-2';

export default function SeasonImportClient(): React.ReactElement {
  const formId = useId();

  const [step, setStep] = useState<Step>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [year, setYear] = useState<number>(FIRST_WEBSITE_SEASON - 1);
  /** What the admin typed for a header column: label → `JJ/MM`. Only filled entries are sent. */
  const [fixes, setFixes] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<SeasonPreview | null>(null);
  /** Decision per row that matched nobody: member id, ASSIGN_CREATE or ASSIGN_SKIP. */
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [replaceOk, setReplaceOk] = useState(false);
  const [stats, setStats] = useState<ApplySeasonStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const buildForm = useCallback(
    (withChoices: boolean, usedFixes: Record<string, string>): FormData => {
      const data = new FormData();
      if (file) data.set('file', file);
      data.set('year', String(year));
      const clean = Object.fromEntries(Object.entries(usedFixes).filter(([, to]) => /^\d{1,2}\/\d{1,2}$/.test(to)));
      data.set('fixes', JSON.stringify(clean));
      if (withChoices) data.set('assignments', JSON.stringify(choices));
      return data;
    },
    [file, year, choices]
  );

  const runPreview = useCallback(
    (usedFixes: Record<string, string>) => {
      setError(null);
      startTransition(async () => {
        try {
          const result = await previewSeasonImportAction(buildForm(false, usedFixes));
          if (!result.success) {
            setError(result.message);
            return;
          }
          setPreview(result.preview);
          setStep('review');
        } catch (e) {
          setError(e instanceof Error ? e.message : 'Erreur de connexion.');
        }
      });
    },
    [buildForm]
  );

  const onPickFile = async (picked: File | null): Promise<void> => {
    setFile(picked);
    setError(null);
    if (!picked) return;
    // The workbook names its season on the first line or in the file name: save the admin a field.
    let guessed = guessYear(picked.name);
    if (!guessed) {
      try {
        guessed = guessYear(await picked.slice(0, 300).text());
      } catch {
        // Unreadable here: the admin types the season.
      }
    }
    if (guessed && guessed < FIRST_WEBSITE_SEASON) setYear(guessed);
  };

  const unresolved = useMemo(
    () => (preview ? preview.plan.rows.filter((r) => !r.matchedId && !choices[r.rawName]) : []),
    [preview, choices]
  );
  const unmatched = useMemo(() => (preview ? preview.plan.rows.filter((r) => !r.matchedId) : []), [preview]);

  // A member can be the answer of one row only.
  const takenBy = useMemo(() => {
    const taken = new Map<string, string>();
    preview?.plan.rows.forEach((r) => {
      if (r.matchedId) taken.set(r.matchedId, r.rawName);
    });
    Object.entries(choices).forEach(([row, id]) => {
      if (id !== ASSIGN_CREATE && id !== ASSIGN_SKIP) taken.set(id, row);
    });
    return taken;
  }, [preview, choices]);

  const existing = preview?.plan.existing;
  const needsReplaceOk = Boolean(existing && (existing.memberDates > 0 || existing.rides > 0));
  const canApply = Boolean(preview) && unresolved.length === 0 && (!needsReplaceOk || replaceOk) && !isPending;

  const onApply = (): void => {
    setError(null);
    startTransition(async () => {
      try {
        const result = await applySeasonImportAction(buildForm(true, fixes));
        if (!result.success) {
          setError(result.message);
          return;
        }
        setStats(result.stats);
        setStep('done');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Erreur de connexion.');
      }
    });
  };

  const reset = (): void => {
    setStep('upload');
    setFile(null);
    setPreview(null);
    setFixes({});
    setChoices({});
    setReplaceOk(false);
    setStats(null);
    setError(null);
  };

  const setAll = (value: string): void =>
    setChoices((prev) => ({ ...prev, ...Object.fromEntries(unmatched.map((r) => [r.rawName, value])) }));

  return (
    <div className="space-y-6">
      {/* One live region for the long steps: a screen reader hears the work start and end. */}
      <p role="status" aria-live="polite" className="sr-only">
        {isPending ? 'Traitement en cours…' : ''}
      </p>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-brand/30 bg-brand-tint px-4 py-3 text-xs font-semibold text-brand-strong dark:bg-brand/15 dark:text-brand-soft"
        >
          <ExclamationCircleIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{error}</p>
        </div>
      )}

      {step === 'upload' && (
        <AdminSection
          id="season-upload"
          tone="band"
          title="Tableau des sorties"
          description="Le classeur Excel d’une ancienne saison, exporté en CSV : une ligne par membre, une colonne par sortie."
        >
          <form
            aria-labelledby="season-upload-title"
            onSubmit={(e) => {
              e.preventDefault();
              runPreview(fixes);
            }}
            className="space-y-5"
          >
            <label
              htmlFor={`${formId}-file`}
              className="group flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-line-strong bg-paper-2 px-6 py-10 text-center transition-colors duration-150 hover:border-brand hover:bg-brand/5 focus-within:border-brand focus-within:ring-1 focus-within:ring-brand dark:border-night-line dark:bg-night"
            >
              <DocumentArrowUpIcon className="h-6 w-6 text-brand" aria-hidden="true" />
              <span className="font-narrow text-sm font-bold uppercase tracking-wider text-ink dark:text-snow">
                {file ? file.name : 'Choisir le fichier CSV'}
              </span>
              <span className="text-xs text-ink-3 dark:text-snow-3">
                {file ? 'Cliquez pour en choisir un autre' : 'Format .csv, séparateur virgule ou point-virgule'}
              </span>
              <input
                id={`${formId}-file`}
                name="file"
                type="file"
                accept=".csv,text/csv"
                className="sr-only"
                onChange={(e) => void onPickFile(e.target.files?.[0] ?? null)}
              />
            </label>

            <div className="max-w-xs">
              <label htmlFor={`${formId}-year`} className={adminLabelClass}>
                Saison
              </label>
              <input
                id={`${formId}-year`}
                name="year"
                type="number"
                inputMode="numeric"
                min={2000}
                max={FIRST_WEBSITE_SEASON - 1}
                value={year}
                onChange={(e) => setYear(Number(e.target.value))}
                className={cn(adminInputClass, 'tabular-nums')}
                aria-describedby={`${formId}-year-hint`}
              />
              <p id={`${formId}-year-hint`} className="mt-1 text-xs text-ink-3 dark:text-snow-3">
                Les en-têtes du fichier n’ont pas d’année : toutes les dates sont lues dans celle-ci. Depuis {FIRST_WEBSITE_SEASON}, seuls les pointages faits sur le site comptent.
              </p>
            </div>

            <Button type="submit" variant="admin-primary" isLoading={isPending} disabled={!file || isPending}>
              Vérifier le fichier
            </Button>
          </form>
        </AdminSection>
      )}

      {step === 'review' && preview && (
        <>
          <AdminSection
            tone="band"
            title={`Saison ${preview.year}`}
            description={
              <>
                {preview.fileName} · {preview.columnCount} colonnes de dates · rien n’est enregistré tant que vous ne
                validez pas
              </>
            }
            aside={
              <button type="button" onClick={reset} className={adminTextLinkClass}>
                Changer de fichier
              </button>
            }
          >
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Figure term="Membres avec sorties" value={preview.plan.rows.length} />
              <Figure
                term="Sorties au calendrier"
                value={preview.plan.rideDates.length}
                hint={`${preview.plan.newRideDates.length} à créer`}
              />
              <Figure term="Carrés possibles" value={preview.plan.possibleCarres} hint="1 par week-end, 1 par férié" />
              <Figure
                term="Déjà en base"
                value={existing?.memberDates ?? 0}
                hint={`dates de membres en ${preview.year}`}
              />
            </dl>
          </AdminSection>

          {preview.columnIssues.length > 0 && (
            <AdminSection
              tone="card"
              title="Dates d’en-tête à vérifier"
              description="Le club roule le samedi, le dimanche et les jours fériés : ces colonnes ressemblent à des fautes de frappe. Indiquez la vraie date, puis recalculez."
            >
              <div className="table-stack overflow-x-auto">
                <table className={cn(adminTableClass, 'text-left text-xs')}>
                  <thead className={adminTheadClass}>
                    <tr>
                      <th scope="col" className={thClass}>Colonne</th>
                      <th scope="col" className={thClass}>Pourquoi</th>
                      <th scope="col" className={thClass}>Lire comme (JJ/MM)</th>
                    </tr>
                  </thead>
                  <tbody className={adminTbodyClass}>
                    {preview.columnIssues.map((issue) => (
                      <tr key={issue.label} className={adminRowClass}>
                        <td data-label="Colonne" className={cn(tdClass, 'font-semibold tabular-nums')}>
                          {issue.label}
                        </td>
                        <td data-label="Pourquoi" className={tdClass}>
                          {issue.reasons.map((r) => REASON_LABEL[r]).join(', ')}
                        </td>
                        <td data-label="Lire comme" className={tdClass}>
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="\d{1,2}/\d{1,2}"
                              placeholder="JJ/MM"
                              aria-label={`Lire la colonne ${issue.label} comme`}
                              value={fixes[issue.label] ?? ''}
                              onChange={(e) => setFixes((prev) => ({ ...prev, [issue.label]: e.target.value.trim() }))}
                              className={cn(adminInputClass, 'min-h-9 w-24 py-1.5 tabular-nums')}
                            />
                            {issue.suggestion && fixes[issue.label] !== issue.suggestion && (
                              <button
                                type="button"
                                onClick={() => setFixes((prev) => ({ ...prev, [issue.label]: issue.suggestion! }))}
                                className={adminTextLinkClass}
                              >
                                Essayer {issue.suggestion}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt-4">
                <button
                  type="button"
                  onClick={() => runPreview(fixes)}
                  disabled={isPending}
                  className={cn(buttonVariants({ variant: 'admin-secondary', size: 'sm' }), 'disabled:opacity-50')}
                >
                  <ArrowPathIcon className={cn('h-4 w-4 text-brand', isPending && 'animate-spin')} aria-hidden="true" />
                  <span>Recalculer</span>
                </button>
              </div>
            </AdminSection>
          )}

          <AdminSection
            tone="band"
            flush
            title="Membres"
            description={
              unmatched.length > 0
                ? `${unmatched.length} ${plural(unmatched.length, 'ligne')} sans membre reconnu : choisissez-en un, créez-le ou ignorez la ligne.`
                : 'Tous les noms du fichier correspondent à un membre.'
            }
            aside={
              unmatched.length > 0 ? (
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setAll(ASSIGN_CREATE)} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                    Tout créer
                  </button>
                  <button type="button" onClick={() => setAll(ASSIGN_SKIP)} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                    Tout ignorer
                  </button>
                </div>
              ) : undefined
            }
          >
            <div className="table-stack max-h-[640px] overflow-auto">
              <table className={cn(adminTableClass, 'text-left text-xs')}>
                <thead className={cn(adminTheadClass, 'sticky top-0 z-10')}>
                  <tr>
                    <th scope="col" className={thClass}>Dans le fichier</th>
                    <th scope="col" className={cn(thClass, 'min-w-56')}>Membre</th>
                    <th scope="col" className={cn(thClass, 'text-right')}>Sorties</th>
                    <th scope="col" className={cn(thClass, 'text-right')}>Carrés</th>
                  </tr>
                </thead>
                <tbody className={adminTbodyClass}>
                  {preview.plan.rows.map((row) => {
                    const choice = choices[row.rawName] ?? '';
                    const gap = row.carres !== row.sheetTotal;
                    return (
                      <tr key={row.rawName} className={adminRowClass}>
                        <th data-label="Dans le fichier" scope="row" className={cn(tdClass, 'font-semibold text-ink dark:text-snow')}>
                          {row.rawName}
                        </th>
                        <td data-label="Membre" className={tdClass}>
                          {row.matchedId ? (
                            <span className="text-ink-2 dark:text-snow-2">{row.matchedName}</span>
                          ) : (
                            <select
                              aria-label={`Membre pour ${row.rawName}`}
                              aria-invalid={choice === ''}
                              value={choice}
                              onChange={(e) => setChoices((prev) => ({ ...prev, [row.rawName]: e.target.value }))}
                              className={cn(adminInputClass, 'min-h-9 py-1.5 text-xs')}
                            >
                              <option value="">À choisir…</option>
                              <option value={ASSIGN_CREATE}>Créer le membre (groupe A)</option>
                              <option value={ASSIGN_SKIP}>Ignorer cette ligne</option>
                              <optgroup label="Membre existant">
                                {preview.members.map((m) => (
                                  <option key={m.id} value={m.id} disabled={takenBy.has(m.id) && choice !== m.id}>
                                    {m.name}
                                  </option>
                                ))}
                              </optgroup>
                            </select>
                          )}
                        </td>
                        <td data-label="Sorties" className={cn(tdClass, 'text-right tabular-nums')}>
                          {row.rideCount}
                        </td>
                        <td data-label="Carrés" className={cn(tdClass, 'text-right tabular-nums')}>
                          <span className="font-semibold text-ink dark:text-snow">{row.carres}</span>
                          {gap && (
                            <span
                              className="ml-2 text-ink-3 dark:text-snow-3"
                              title="Le total du fichier compte un point de plus : un jour férié tombé un samedi, plus le dimanche. Le club ne compte qu’un point par week-end."
                            >
                              (fichier : {row.sheetTotal})
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </AdminSection>

          {preview.warnings.length > 0 && (
            <details className={cn(adminInsetClass, 'px-4 py-3 text-xs')}>
              <summary className="cursor-pointer font-narrow font-bold uppercase tracking-wider text-ink-2 dark:text-snow-2">
                {preview.warnings.length} {plural(preview.warnings.length, 'remarque')} sur le fichier
              </summary>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2 dark:text-snow-2">
                {preview.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </details>
          )}

          <AdminSection tone="card" title="Charger la saison" description="Seule la saison indiquée est modifiée : les autres années ne sont pas touchées.">
            {needsReplaceOk && existing && (
              <label className="mb-4 flex items-start gap-2.5 text-xs text-ink dark:text-snow">
                <input
                  type="checkbox"
                  checked={replaceOk}
                  onChange={(e) => setReplaceOk(e.target.checked)}
                  className={cn(adminCheckboxClass, 'mt-0.5')}
                />
                <span>
                  La base contient déjà {existing.rides} {plural(existing.rides, 'sortie')} et {existing.memberDates}{' '}
                  {plural(existing.memberDates, 'date')} de membres en {preview.year}. Les dates {preview.year} des
                  membres de ce fichier seront remplacées, et les présences des sorties du fichier aussi.
                </span>
              </label>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button type="button" variant="admin-primary" onClick={onApply} isLoading={isPending} disabled={!canApply}>
                Charger la saison {preview.year}
              </Button>
              {unresolved.length > 0 && (
                <Badge variant="warning" size="md">
                  {unresolved.length} {plural(unresolved.length, 'ligne')} à trancher
                </Badge>
              )}
            </div>
          </AdminSection>
        </>
      )}

      {step === 'done' && stats && preview && (
        <AdminSection
          tone="band"
          title={`Saison ${preview.year} chargée`}
          aside={
            <Badge variant="success" size="sm" icon={CheckCircleIcon}>
              Enregistré
            </Badge>
          }
        >
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Figure term="Membres mis à jour" value={stats.membersUpdated} />
            <Figure term="Membres créés" value={stats.membersCreated} />
            <Figure term="Sorties créées" value={stats.ridesCreated} />
            <Figure term="Sorties avec présences" value={stats.ridesWithAttendance} />
          </dl>
          {stats.membersSkipped > 0 && (
            <p className="mt-4 text-xs text-ink-3 dark:text-snow-3">
              {stats.membersSkipped} {plural(stats.membersSkipped, 'ligne ignorée', 'lignes ignorées')}.
            </p>
          )}
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Link href={`/leaderboard?year=${preview.year}`} className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
              Voir le classement {preview.year}
            </Link>
            <button type="button" onClick={reset} className={adminTextLinkClass}>
              Charger une autre saison
            </button>
          </div>
        </AdminSection>
      )}
    </div>
  );
}

/** One key figure of the sheet: small caps term, tabular value, one hint line. */
function Figure({ term, value, hint }: { term: string; value: number; hint?: string }): React.ReactElement {
  return (
    <div className={cn(adminInsetClass, 'px-4 py-3')}>
      <dt className="font-narrow text-xs font-bold uppercase tracking-wider text-ink-3 dark:text-snow-3">{term}</dt>
      <dd className="mt-1 font-wide text-2xl font-extrabold tabular-nums text-ink dark:text-snow">{value}</dd>
      {hint && <p className="mt-0.5 text-xs text-ink-3 dark:text-snow-3">{hint}</p>}
    </div>
  );
}
