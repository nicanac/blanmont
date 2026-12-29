'use client';

import React, { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowDownTrayIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { AdminField, AdminFileInput } from '@/app/admin/components/AdminFields';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminInsetClass, adminTextLinkClass } from '@/app/admin/components/admin-ui';
import { Button } from '@/app/components/ui/Button';
import type { Equipment } from '@/app/types/equipment';
import { downloadCsv } from '@/app/lib/csv';
import { IMPORT_COLUMNS, parsePurchases, type PurchaseImport } from '@/app/lib/shop/purchase-import';
import { cn } from '@/app/utils/cn';
import { formatDateShort, pluralize } from '@/app/utils/format';
import { savePurchasesAction } from '../actions';

const PROBLEMS_SHOWN = 20;

/** Several past orders at once, from a CSV file. Everything is checked on screen before it is saved. */
export default function PurchaseImportPanel({ equipment, today }: { equipment: Equipment[]; today: string }): React.ReactElement {
  const router = useRouter();
  const inputId = useId();
  /** Changes after an import: a new, empty file picker. */
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<PurchaseImport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const read = async (file: File | undefined): Promise<void> => {
    setError('');
    setResult(null);
    if (!file) return;
    try {
      const parsed = parsePurchases(await file.text(), equipment, today);
      if (parsed.error) setError(parsed.error);
      else setResult(parsed);
    } catch {
      setError('Fichier illisible. Enregistrez le tableau au format CSV.');
    }
  };

  const save = async (): Promise<void> => {
    if (!result) return;
    setBusy(true);
    const res = await savePurchasesAction(result.purchases.map((p) => ({ ...p, status: 'received' })));
    setBusy(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    setResult(null);
    setRound((n) => n + 1);
    toast.success(
      `${pluralize(res.added, 'commande ajoutée', 'commandes ajoutées')}${res.known > 0 ? `, ${res.known} déjà enregistrée${res.known > 1 ? 's' : ''}` : ''}`
    );
    router.refresh();
  };

  const units = result?.purchases.flatMap((p) => p.lines).reduce((sum, l) => sum + l.quantity, 0) ?? 0;

  return (
    <AdminSection
      id="importer-commandes-gobik"
      title="Importer un tableau"
      description="Une ligne par article et par taille. Ces commandes sont déjà reçues : le stock du catalogue ne change pas."
      aside={
        <button
          type="button"
          className={cn(adminTextLinkClass, 'min-h-11 cursor-pointer sm:min-h-0')}
          onClick={() => downloadCsv('modele-commandes-gobik.csv', [IMPORT_COLUMNS], ';')}
        >
          <ArrowDownTrayIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Modèle vide</span>
        </button>
      }
    >
      <div className="space-y-4">
        <AdminField
          label="Fichier CSV"
          htmlFor={inputId}
          hint={`Colonnes : ${IMPORT_COLUMNS.join(', ')}. L’article est son nom, son code ou sa référence Gobik.`}
        >
          <AdminFileInput
            key={round}
            id={inputId}
            accept=".csv,text/csv"
            onChange={(e) => void read(e.target.files?.[0])}
          />
        </AdminField>

        <p role="alert" className="text-sm font-semibold text-brand-strong empty:hidden dark:text-brand-soft">
          {error}
        </p>

        {result && (
          <div className={cn(adminInsetClass, 'space-y-3 p-4 text-sm text-ink dark:text-snow')}>
            <p className="font-bold">
              {pluralize(result.purchases.length, 'commande lue', 'commandes lues')}, {pluralize(units, 'pièce')}
            </p>
            {result.purchases.length > 0 && (
              <ul className="space-y-1 text-xs tabular-nums text-ink-2 dark:text-snow-2">
                {result.purchases.map((p) => (
                  <li key={`${p.orderedAt}|${p.reference ?? ''}`}>
                    {formatDateShort(p.orderedAt)}
                    {p.reference && ` · ${p.reference}`} · {pluralize(p.lines.reduce((sum, l) => sum + l.quantity, 0), 'pièce')}
                  </li>
                ))}
              </ul>
            )}
            {result.problems.length > 0 && (
              <div className="border-t border-line pt-3 text-xs dark:border-night-line">
                <p className="font-bold text-ambre-ink dark:text-ambre">
                  {pluralize(result.problems.length, 'ligne laissée de côté', 'lignes laissées de côté')}
                </p>
                <ul className="mt-1 space-y-1 text-ink-2 dark:text-snow-2">
                  {result.problems.slice(0, PROBLEMS_SHOWN).map((p) => (
                    <li key={p.line}>
                      Ligne {p.line} : {p.message}
                    </li>
                  ))}
                  {result.problems.length > PROBLEMS_SHOWN && <li>et {result.problems.length - PROBLEMS_SHOWN} autres.</li>}
                </ul>
              </div>
            )}
            <div className="flex justify-end">
              <Button type="button" variant="admin-primary" isLoading={busy} disabled={result.purchases.length === 0} onClick={() => void save()}>
                Importer
              </Button>
            </div>
          </div>
        )}
      </div>
    </AdminSection>
  );
}
