'use client';

import React, { useId, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowDownTrayIcon, CheckCircleIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { AdminField, AdminFileInput, AdminInput, AdminSelect } from '@/app/admin/components/AdminFields';
import AdminSection from '@/app/admin/components/AdminSection';
import {
  adminInsetClass,
  adminLedgerClass,
  adminRowClass,
  adminTableClass,
  adminTbodyClass,
  adminTextLinkClass,
  adminThClass,
  adminTheadClass,
} from '@/app/admin/components/admin-ui';
import Badge from '@/app/components/ui/Badge';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { downloadCsv } from '@/app/lib/csv';
import { cn } from '@/app/utils/cn';
import { formatEuro, pluralize } from '@/app/utils/format';
import {
  applyHistoryAction,
  previewHistoryAction,
  removeHistoryAction,
  type HistoryPreview,
} from './actions';

/** Same as HISTORY_COLUMNS (app/lib/shop/history-import.ts), which the browser cannot load: a test compares them. */
export const HISTORY_TEMPLATE = [
  'Commande', 'Commandée le', 'Réception', 'Membre', 'Code', 'Référence Gobik', 'Article',
  'Taille', 'Quantité', 'Prix', 'Statut', 'Payée le', 'Remise le', 'Remarque',
];

/** Value of « no longer a member » in the list (an empty value would read as « nothing chosen »). */
const NOBODY = '-';

interface Choices {
  members: Record<string, string>;
  articles: Record<string, string>;
  days: Record<string, { orderedAt: string; receivedAt: string }>;
}
const NO_CHOICE: Choices = { members: {}, articles: {}, days: {} };

const thClass = cn(adminThClass, 'px-3');
const tdClass = 'px-3 py-2 align-middle';

export default function HistoryImportClient({
  imported,
}: {
  imported: { campaigns: number; orders: number };
}): React.ReactElement {
  const router = useRouter();
  const ids = useId();
  /** Changes after an import: a new, empty file picker. */
  const [round, setRound] = useState(0);
  const [text, setText] = useState('');
  const [preview, setPreview] = useState<HistoryPreview | null>(null);
  const [choices, setChoices] = useState<Choices>(NO_CHOICE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');

  const load = async (csv: string, next: Choices): Promise<void> => {
    setBusy(true);
    setError('');
    const res = await previewHistoryAction({ text: csv, choices: next });
    setBusy(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setPreview(res.preview);
  };

  const open = async (file: File | undefined): Promise<void> => {
    setPreview(null);
    setChoices(NO_CHOICE);
    setDone('');
    setError('');
    if (!file) return;
    const csv = await file.text();
    setText(csv);
    await load(csv, NO_CHOICE);
  };

  const choose = (change: Partial<Choices>): void => {
    const next = { ...choices, ...change };
    setChoices(next);
    void load(text, next);
  };

  const apply = async (): Promise<void> => {
    setBusy(true);
    setError('');
    const res = await applyHistoryAction({ text, choices });
    setBusy(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setDone(
      [
        res.campaigns + res.orders === 0
          ? 'Ces commandes sont déjà sur le site : rien n’a été ajouté.'
          : `${pluralize(res.campaigns, 'commande Gobik recréée', 'commandes Gobik recréées')} et ${pluralize(res.orders, 'commande de membre', 'commandes de membres')}.`,
        res.articles > 0 && `${pluralize(res.articles, 'article ajouté', 'articles ajoutés')} au catalogue.`,
        res.sizes > 0 && `${pluralize(res.sizes, 'taille ajoutée', 'tailles ajoutées')}.`,
      ]
        .filter(Boolean)
        .join(' ')
    );
    setPreview(null);
    setRound((n) => n + 1);
    router.refresh();
  };

  const remove = async (): Promise<void> => {
    if (!window.confirm('Retirer du site toutes les anciennes commandes reprises ? Les articles et tailles ajoutés restent.')) return;
    setBusy(true);
    const res = await removeHistoryAction();
    setBusy(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setDone('');
    toast.success(
      `${pluralize(res.orders, 'commande retirée', 'commandes retirées')}${res.kept > 0 ? ` ; ${pluralize(res.kept, 'commande Gobik modifiée depuis, conservée', 'commandes Gobik modifiées depuis, conservées')}` : ''}`
    );
    router.refresh();
  };

  const undecided = preview?.articles.filter((a) => a.id === null).length ?? 0;
  const fresh = preview?.campaigns.filter((c) => !c.known) ?? [];
  const nothingNew = preview !== null && fresh.length === 0 && preview.fromStock.orders === 0;

  return (
    <div className="grid grid-cols-1 gap-6">
      {imported.campaigns + imported.orders > 0 && (
        <AdminSection
          title="Déjà repris"
          description={`${pluralize(imported.campaigns, 'commande Gobik', 'commandes Gobik')} et ${pluralize(imported.orders, 'commande de membre', 'commandes de membres')}.`}
          aside={
            <Button type="button" variant="admin-secondary" size="sm" disabled={busy} onClick={() => void remove()}>
              Tout retirer
            </Button>
          }
        >
          <p className="text-xs text-ink-2 dark:text-snow-2">
            Pour corriger une erreur, retirez tout, puis importez le fichier corrigé.
          </p>
        </AdminSection>
      )}

      <AdminSection
        title="Fichier des anciennes commandes"
        description="Une ligne par article. Le membre STOCK désigne les pièces commandées pour le club. Le stock du catalogue ne change pas."
        aside={
          <button
            type="button"
            className={cn(adminTextLinkClass, 'min-h-11 cursor-pointer sm:min-h-0')}
            onClick={() => downloadCsv('modele-anciennes-commandes.csv', [HISTORY_TEMPLATE], ';')}
          >
            <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Modèle vide</span>
          </button>
        }
      >
        <div className="space-y-4">
          <AdminField label="Fichier CSV" htmlFor={`${ids}-file`} hint="Rien n’est enregistré avant votre accord.">
            <AdminFileInput key={round} id={`${ids}-file`} accept=".csv,text/csv" onChange={(e) => void open(e.target.files?.[0])} />
          </AdminField>
          <p role="alert" className="text-sm font-semibold text-brand-strong empty:hidden dark:text-brand-soft">
            {error}
          </p>
          <p role="status" className="text-sm font-semibold text-vert-strong empty:hidden dark:text-vert-vif">
            {busy ? 'Lecture…' : done}
          </p>
          {done && (
            <div className="flex flex-wrap gap-3">
              <Link href="/admin/equipements/previsions" className={buttonVariants({ variant: 'admin-primary', size: 'sm' })}>
                Voir les prévisions de stock
              </Link>
              <Link href="/admin/commandes/campagnes" className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                Voir les commandes groupées
              </Link>
            </div>
          )}
        </div>
      </AdminSection>

      {preview && (
        <>
          {preview.problems.length > 0 && (
            <div className="rounded-md border border-ambre/40 bg-ambre/10 p-4 text-sm text-ink dark:text-snow">
              <p className="font-bold">{pluralize(preview.problems.length, 'ligne laissée de côté', 'lignes laissées de côté')}</p>
              <ul className="mt-2 space-y-1 text-xs">
                {preview.problems.slice(0, 30).map((p) => (
                  <li key={`${p.line}|${p.message}`}>
                    Ligne {p.line} : {p.message}
                  </li>
                ))}
                {preview.problems.length > 30 && <li>et {preview.problems.length - 30} autres.</li>}
              </ul>
            </div>
          )}

          <AdminSection
            title="Commandes Gobik"
            description="Corrigez les dates si vous les connaissez. Elles servent aux statistiques par année et au délai de livraison."
          >
            <ul className={adminLedgerClass}>
              {preview.campaigns.map((c, i) => {
                const setDay = (change: Partial<Choices['days'][string]>): void =>
                  choose({ days: { ...choices.days, [c.title]: { orderedAt: c.orderedAt, receivedAt: c.receivedAt, ...change } } });
                return (
                  <li key={c.title} className="grid grid-cols-1 gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_11rem_11rem] lg:items-end">
                    <div className="min-w-0 space-y-1 text-xs tabular-nums text-ink-2 dark:text-snow-2">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink dark:text-snow">
                        {c.title}
                        <Badge variant={c.known || c.received ? 'paper' : 'warning'} size="sm">
                          {c.known ? 'Déjà reprise' : c.received ? 'Reçue' : 'En route'}
                        </Badge>
                      </p>
                      <p>
                        {pluralize(c.members, 'membre')}, {pluralize(c.memberPieces, 'pièce')}, {formatEuro(c.total)}
                      </p>
                      {c.stockPieces > 0 && <p>{pluralize(c.stockPieces, 'pièce')} pour le stock du club</p>}
                    </div>
                    <AdminField label="Commandée le" htmlFor={`${ids}-ordered-${i}`}>
                      <AdminInput
                        id={`${ids}-ordered-${i}`}
                        type="date"
                        value={c.orderedAt}
                        disabled={c.known || busy}
                        onChange={(e) => e.target.value && setDay({ orderedAt: e.target.value })}
                      />
                    </AdminField>
                    {c.received && (
                      <AdminField label="Arrivée le (si connue)" htmlFor={`${ids}-received-${i}`}>
                        <AdminInput
                          id={`${ids}-received-${i}`}
                          type="date"
                          value={c.receivedAt}
                          disabled={c.known || busy}
                          onChange={(e) => setDay({ receivedAt: e.target.value })}
                        />
                      </AdminField>
                    )}
                  </li>
                );
              })}
              {preview.fromStock.orders > 0 && (
                <li className="py-4 text-xs text-ink-2 dark:text-snow-2">
                  <p className="text-sm font-bold text-ink dark:text-snow">Pris dans le stock du club</p>
                  <p>
                    {pluralize(preview.fromStock.orders, 'commande de membre', 'commandes de membres')},{' '}
                    {pluralize(preview.fromStock.pieces, 'pièce')}
                  </p>
                </li>
              )}
            </ul>
            {preview.siteCampaigns.length > 0 && (
              <p className="mt-3 text-xs text-ink-2 dark:text-snow-2">
                Commandes groupées déjà passées par le site : {preview.siteCampaigns.map((c) => c.title).join(', ')}. Ne les
                reprenez pas ici, elles compteraient deux fois.
              </p>
            )}
          </AdminSection>

          <AdminSection title="Articles" description="Chaque code du fichier et l’article du catalogue qui lui correspond.">
            <ul className={adminLedgerClass}>
              {preview.articles.map((a) => {
                const sizes = preview.newSizes.filter((s) => s.equipmentId === a.id).map((s) => s.size);
                return (
                  <li key={a.code} className="grid grid-cols-1 gap-2 py-3 text-xs sm:grid-cols-[minmax(0,1fr)_minmax(0,18rem)] sm:items-center">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-ink dark:text-snow">{a.name}</p>
                      <p className="tabular-nums text-ink-3 dark:text-snow-3">
                        {a.code} · {pluralize(a.pieces, 'pièce')}
                        {sizes.length > 0 && ` · taille ajoutée : ${sizes.join(', ')}`}
                      </p>
                    </div>
                    {a.isNew ? (
                      <span>
                        <Badge variant="success" size="sm">Ajouté au catalogue</Badge>
                      </span>
                    ) : a.candidates.length > 1 ? (
                      <AdminSelect
                        aria-label={`Article du catalogue pour ${a.code}`}
                        value={a.id ?? ''}
                        placeholder="À choisir…"
                        disabled={busy}
                        onValueChange={(id) => choose({ articles: { ...choices.articles, [a.code]: id } })}
                        options={a.candidates.map((c) => ({ value: c.id, label: `${c.name} (${c.id})` }))}
                      />
                    ) : (
                      <span className="text-ink-2 dark:text-snow-2">Déjà au catalogue</span>
                    )}
                  </li>
                );
              })}
            </ul>
          </AdminSection>

          <AdminSection
            flush
            title="Membres"
            description="Les commandes apparaissent dans « Mes commandes » du membre choisi. Sans membre, seul le nom est gardé."
          >
            <div className="table-stack max-h-[640px] overflow-auto">
              <table className={cn(adminTableClass, 'text-left text-xs')}>
                <thead className={cn(adminTheadClass, 'sticky top-0 z-10')}>
                  <tr>
                    <th scope="col" className={thClass}>Dans le fichier</th>
                    <th scope="col" className={cn(thClass, 'min-w-56')}>Membre du site</th>
                    <th scope="col" className={cn(thClass, 'text-right')}>Pièces</th>
                  </tr>
                </thead>
                <tbody className={adminTbodyClass}>
                  {/* What needs a look comes first. */}
                  {[...preview.people]
                    .sort((a, b) => Number(Boolean(a.memberId) && a.sure) - Number(Boolean(b.memberId) && b.sure))
                    .map((p) => (
                      <tr key={p.name} className={adminRowClass}>
                        <th data-label="Dans le fichier" scope="row" className={cn(tdClass, 'font-semibold text-ink dark:text-snow')}>
                          {p.name}
                        </th>
                        <td data-label="Membre du site" className={tdClass}>
                          <div className="flex flex-wrap items-center gap-2">
                            <AdminSelect
                              aria-label={`Membre du site pour ${p.name}`}
                              className="min-h-9 py-1.5 text-xs"
                              value={p.memberId ?? NOBODY}
                              disabled={busy}
                              onValueChange={(id) => choose({ members: { ...choices.members, [p.name]: id === NOBODY ? '' : id } })}
                              options={[
                                { value: NOBODY, label: 'Aucun membre' },
                                ...preview.members.map((m) => ({ value: m.id, label: m.name })),
                              ]}
                            />
                            {!p.memberId && choices.members[p.name] === undefined && <Badge variant="warning" size="sm">Non trouvé</Badge>}
                            {p.memberId && !p.sure && <Badge variant="warning" size="sm">À vérifier</Badge>}
                          </div>
                        </td>
                        <td data-label="Pièces" className={cn(tdClass, 'text-right tabular-nums')}>{p.pieces}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </AdminSection>

          <div className={cn(adminInsetClass, 'flex flex-wrap items-center justify-between gap-3 p-4')}>
            <p className="text-xs text-ink-2 dark:text-snow-2">
              {nothingNew
                ? 'Toutes ces commandes sont déjà sur le site.'
                : undecided > 0
                  ? 'Choisissez l’article du catalogue là où il y en a plusieurs.'
                  : 'Aucun message n’est envoyé aux membres.'}
            </p>
            <Button type="button" variant="admin-primary" isLoading={busy} disabled={busy || nothingNew || undecided > 0} onClick={() => void apply()}>
              <CheckCircleIcon className="h-4 w-4" aria-hidden="true" />
              Recréer les commandes
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
