'use client';

import React, { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AdminField, AdminInput, AdminSelect } from '@/app/admin/components/AdminFields';
import { Button } from '@/app/components/ui/Button';
import type { StockForecastSettings } from '@/app/types/equipment';
import { StockForecastSettingsSchema } from '@/app/lib/shop/stock-forecast';
import { formatNumber } from '@/app/utils/format';
import { saveForecastSettingsAction } from '../actions';

type NumberField = 'coverMonths' | 'leadWeeks' | 'minPerModel';

/** How far ahead to be covered. Every change redraws the proposal at once; saving keeps it for the committee. */
export default function ForecastSettings({
  value,
  saved,
  measuredLeadWeeks,
  onChange,
}: {
  value: StockForecastSettings;
  saved: StockForecastSettings;
  measuredLeadWeeks: number | null;
  onChange: (settings: StockForecastSettings) => void;
}): React.ReactElement {
  const router = useRouter();
  const formId = useId();
  // As typed: an emptied or out-of-range field keeps the last good forecast on screen.
  const [typed, setTyped] = useState<Partial<Record<NumberField, string>>>({});
  const [busy, setBusy] = useState(false);

  const change = (patch: Partial<StockForecastSettings>): boolean => {
    const next = StockForecastSettingsSchema.safeParse({ ...value, ...patch });
    if (next.success) onChange(next.data);
    return next.success;
  };
  const errorOf = (field: NumberField): string | undefined => {
    const raw = typed[field];
    if (raw === undefined) return undefined;
    const parsed = StockForecastSettingsSchema.shape[field].safeParse(raw.trim() === '' ? NaN : Number(raw));
    return parsed.success ? undefined : field === 'coverMonths' ? 'De 1 à 24 mois' : field === 'leadWeeks' ? 'De 1 à 30 semaines' : 'De 1 à 100 pièces';
  };
  const numberField = (field: NumberField, label: string, hint: string): React.ReactElement => (
    <AdminField label={label} htmlFor={`${formId}-${field}`} hint={hint} error={errorOf(field)}>
      <AdminInput
        id={`${formId}-${field}`}
        type="number"
        inputMode="numeric"
        min={1}
        className="tabular-nums"
        value={typed[field] ?? value[field]}
        onChange={(e) => {
          setTyped((prev) => ({ ...prev, [field]: e.target.value }));
          change({ [field]: Number(e.target.value) });
        }}
      />
    </AdminField>
  );

  const dirty = (Object.keys(value) as (keyof StockForecastSettings)[]).some((k) => value[k] !== saved[k]);
  const invalid = (['coverMonths', 'leadWeeks', 'minPerModel'] as const).some((f) => errorOf(f));

  const save = async (): Promise<void> => {
    setBusy(true);
    const res = await saveForecastSettingsAction(value);
    setBusy(false);
    if (!res.success) {
      toast.error(res.error);
      return;
    }
    toast.success('Réglages enregistrés');
    router.refresh();
  };

  return (
    <div className="border-b border-line px-5 py-4 dark:border-night-line">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {numberField('coverMonths', 'Mois entre deux commandes', 'Le stock doit tenir jusqu’à la suivante.')}
        {numberField(
          'leadWeeks',
          'Délai Gobik (semaines)',
          measuredLeadWeeks === null
            ? 'Estimation : aucun délai mesuré pour l’instant.'
            : `Délai mesuré : ${formatNumber(measuredLeadWeeks, 1)} semaines.`
        )}
        <AdminField label="Sécurité" htmlFor={`${formId}-level`} hint="Chance qu’une taille tienne jusqu’à l’arrivée.">
          <AdminSelect
            id={`${formId}-level`}
            value={String(value.serviceLevel)}
            onChange={(e) => change({ serviceLevel: Number(e.target.value) as StockForecastSettings['serviceLevel'] })}
          >
            <option value="90">90 % (stock léger)</option>
            <option value="95">95 % (conseillé)</option>
            <option value="99">99 % (stock large)</option>
          </AdminSelect>
        </AdminField>
        {numberField('minPerModel', 'Minimum par modèle', 'Gobik demande 5 pièces par modèle en réassort.')}
      </div>
      {dirty && (
        <div className="mt-4 flex justify-end">
          <Button
            type="button"
            variant="admin-secondary"
            size="sm"
            isLoading={busy}
            disabled={invalid}
            onClick={() => void save()}
          >
            Garder ces réglages
          </Button>
        </div>
      )}
    </div>
  );
}
