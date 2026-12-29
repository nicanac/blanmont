'use client';

import React, { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { AdminCheckbox, AdminField, AdminInput, AdminSelect } from '@/app/admin/components/AdminFields';
import { adminInputClass } from '@/app/admin/components/admin-field-classes';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminInsetClass, adminQuietLinkClass } from '@/app/admin/components/admin-ui';
import { Button } from '@/app/components/ui/Button';
import type { Equipment } from '@/app/types/equipment';
import { cn } from '@/app/utils/cn';
import { savePurchasesAction } from '../actions';

/** One order, article by article, with a quantity per size. */
export default function PurchaseForm({ equipment, today }: { equipment: Equipment[]; today: string }): React.ReactElement {
  const router = useRouter();
  const formId = useId();
  const [orderedAt, setOrderedAt] = useState('');
  const [reference, setReference] = useState('');
  const [received, setReceived] = useState(true);
  const [receivedAt, setReceivedAt] = useState('');
  /** Article id → size → quantity as typed, in the order the articles were added. */
  const [chosen, setChosen] = useState<[string, Record<string, string>][]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setError('');
    const lines = chosen.flatMap(([equipmentId, sizes]) =>
      Object.entries(sizes)
        .map(([size, raw]) => ({ equipmentId, size, quantity: Number(raw) }))
        .filter((l) => l.quantity > 0)
    );
    setBusy(true);
    const res = await savePurchasesAction([
      {
        orderedAt,
        reference,
        status: received ? 'received' : 'ordered',
        ...(received && receivedAt ? { receivedAt } : {}),
        lines,
      },
    ]);
    setBusy(false);
    if (!res.success) {
      setError(res.error);
      return;
    }
    if (res.added === 0) {
      setError('Cette commande est déjà enregistrée.');
      return;
    }
    setOrderedAt('');
    setReference('');
    setReceivedAt('');
    setChosen([]);
    toast.success('Commande ajoutée');
    router.refresh();
  };

  return (
    <AdminSection id="ajouter-commande-gobik" title="Ajouter une commande" description="Une commande passée pour le stock du club.">
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <AdminField label="Date de commande" htmlFor={`${formId}-date`} required>
            <AdminInput id={`${formId}-date`} type="date" max={today} required value={orderedAt} onChange={(e) => setOrderedAt(e.target.value)} />
          </AdminField>
          <AdminField label="Référence" htmlFor={`${formId}-ref`} hint="Numéro de commande ou de facture.">
            <AdminInput id={`${formId}-ref`} maxLength={60} value={reference} onChange={(e) => setReference(e.target.value)} />
          </AdminField>
        </div>
        <AdminCheckbox
          label="Déjà reçue"
          hint={
            received
              ? 'Le stock du catalogue ne change pas : il compte déjà ces pièces.'
              : 'Elle compte comme « en route ». À l’arrivée, « Reçue » ajoutera les pièces au stock.'
          }
          checked={received}
          onChange={(e) => setReceived(e.target.checked)}
        />
        {received && (
          <AdminField label="Reçue le" htmlFor={`${formId}-received`} hint="Si vous la connaissez : elle mesure le délai de Gobik.">
            <AdminInput id={`${formId}-received`} type="date" min={orderedAt || undefined} max={today} value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} />
          </AdminField>
        )}

        {chosen.map(([id, sizes]) => {
          const item = equipment.find((e) => e.id === id);
          if (!item) return null;
          return (
            <fieldset key={id} className={cn(adminInsetClass, 'p-3')}>
              <legend className="sr-only">{item.name}</legend>
              <div className="mb-2 flex items-start justify-between gap-3">
                <p className="text-sm font-bold text-ink dark:text-snow">{item.name}</p>
                <button
                  type="button"
                  className={cn(adminQuietLinkClass, 'cursor-pointer')}
                  aria-label={`Retirer ${item.name}`}
                  onClick={() => setChosen((prev) => prev.filter(([other]) => other !== id))}
                >
                  Retirer
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {item.sizes.map((size) => (
                  <div key={size} className="w-16">
                    <label htmlFor={`${formId}-${id}-${size}`} className="mb-1 block text-center font-narrow text-xs font-bold text-ink-2 dark:text-snow-2">
                      {size}
                      <span className="sr-only">, {item.name}</span>
                    </label>
                    <input
                      id={`${formId}-${id}-${size}`}
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={999}
                      className={cn(adminInputClass, 'px-1 text-center tabular-nums')}
                      value={sizes[size] ?? ''}
                      onChange={(e) =>
                        setChosen((prev) => prev.map(([other, q]) => (other === id ? [other, { ...q, [size]: e.target.value }] : [other, q])))
                      }
                    />
                  </div>
                ))}
              </div>
            </fieldset>
          );
        })}

        <AdminField label="Ajouter un article" htmlFor={`${formId}-article`}>
          <AdminSelect
            id={`${formId}-article`}
            value=""
            placeholder="Choisir un article"
            onValueChange={(id) => id && setChosen((prev) => [...prev, [id, {}]])}
            options={equipment.filter((e) => !chosen.some(([id]) => id === e.id)).map((e) => ({ value: e.id, label: e.name, keywords: e.gobikReference }))}
          />
        </AdminField>

        <p role="alert" className="text-sm font-semibold text-brand-strong empty:hidden dark:text-brand-soft">
          {error}
        </p>
        <div className="flex justify-end border-t border-line pt-4 dark:border-night-line">
          <Button type="submit" variant="admin-primary" isLoading={busy} disabled={chosen.length === 0} className="w-full sm:w-auto">
            Ajouter la commande
          </Button>
        </div>
      </form>
    </AdminSection>
  );
}
