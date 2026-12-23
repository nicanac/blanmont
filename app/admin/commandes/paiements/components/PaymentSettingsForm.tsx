'use client';

import React, { useId, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import AdminSection from '@/app/admin/components/AdminSection';
import { adminCardTitleClass } from '@/app/admin/components/admin-ui';
import { Button } from '@/app/components/ui/Button';
import { cn } from '@/app/utils/cn';
import PaymentCard from '@/app/components/payments/PaymentCard';
import { formatDate } from '@/app/components/payments/format';
import { isValidIban } from '@/app/lib/payments/epc';
import {
  DEFAULT_CASH_INSTRUCTIONS,
  DEFAULT_PICKUP_PLACE,
  MAX_DEADLINE_DAYS,
  PaymentSettingsSchema,
  epcPayloadFor,
  toPaymentInfo,
  type PaymentSettingsInput,
} from '@/app/lib/payments/settings';
import type { OgmPlacement } from '@/app/types/equipment';
import { savePaymentSettingsAction } from '../actions';
import { TEST_PAYMENT_REFERENCE } from '@/app/lib/payments/ogm';

/** Form state: every field as typed (the deadline stays a string until it is parsed). */
export interface PaymentFormValues {
  beneficiary: string;
  iban: string;
  bic: string;
  ogmPlacement: OgmPlacement;
  cashEnabled: boolean;
  cashInstructions: string;
  paymentDeadlineDays: string;
  pickupPlace: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
}

type Field = keyof PaymentFormValues;
type Errors = Partial<Record<Field, string>>;

// Valid OGM used only for the 1,00 EUR test QR of the preview.

// Groups of the settings band, cut by hairlines like the dashboard rows. Floated legend: it sits in
// the group instead of on its top border.
const CARD =
  'min-w-0 space-y-4 border-t border-line pt-5 first-of-type:border-t-0 first-of-type:pt-0 dark:border-night-line [&>legend+*]:clear-both';
const LEGEND = cn('float-left mb-1 w-full', adminCardTitleClass);
const INTRO = 'text-xs text-ink-3 dark:text-snow-3';
const FIELD =
  'min-h-[44px] w-full rounded-md border border-line bg-paper px-3.5 py-2.5 text-base text-ink focus:border-brand focus:outline-hidden aria-[invalid=true]:border-brand-strong sm:text-sm dark:border-night-line dark:bg-night dark:text-white';
const LABEL = 'mb-1 block text-xs font-semibold text-ink-2 dark:text-snow-2';
const HINT = 'mt-1 text-xs text-ink-3 dark:text-snow-3';
const ERROR = 'mt-1 text-xs font-semibold text-brand-strong dark:text-brand-soft';
const CHOICE =
  'flex min-h-[44px] cursor-pointer items-start gap-3 rounded-md border border-line bg-paper p-3 has-[:checked]:border-ink dark:border-night-line dark:bg-night dark:has-[:checked]:border-white';

/** Form values → the shape the server schema validates. */
function toInput(values: PaymentFormValues): PaymentSettingsInput {
  const days = values.paymentDeadlineDays.trim();
  return { ...values, paymentDeadlineDays: days === '' ? 0 : Number(days) };
}

function firstErrors(values: PaymentFormValues): Errors {
  const parsed = PaymentSettingsSchema.safeParse(toInput(values));
  if (parsed.success) return {};
  const errors: Errors = {};
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as Field | undefined;
    if (field && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

/**
 * /admin/commandes/paiements: everything a member sees to pay an order, with a live preview of
 * the member payment card (1,00 € test QR to scan once with a banking app).
 */
export default function PaymentSettingsForm({
  initial,
  updatedAt,
}: {
  initial: PaymentFormValues;
  updatedAt: string | null;
}): React.ReactElement {
  const router = useRouter();
  const uid = useId();
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState(updatedAt);

  const id = (field: Field): string => `${uid}-${field}`;
  const dirty = (Object.keys(values) as Field[]).some((k) => values[k] !== saved[k]);

  const set = <K extends Field>(field: K, value: PaymentFormValues[K]): void => {
    setValues((v) => ({ ...v, [field]: value }));
    // Clear the error as soon as the value changes; it is checked again on blur or save.
    if (errors[field]) setErrors((e) => ({ ...e, [field]: undefined }));
  };

  /** Validate one field when the treasurer leaves it, if it was edited. */
  const check = (field: Field) => (): void => {
    if (values[field] === saved[field]) return;
    if (field === 'iban' && values.iban.trim() !== '' && !isValidIban(values.iban)) {
      setErrors((e) => ({ ...e, iban: 'IBAN invalide : vérifiez les chiffres.' }));
      return;
    }
    const message = firstErrors(values)[field];
    if (message && field !== 'iban' && field !== 'beneficiary')
      setErrors((e) => ({ ...e, [field]: message }));
  };

  // The preview follows the form, so the treasurer checks what members will see before saving.
  const preview = useMemo(() => {
    const info = toPaymentInfo({
      ...toInput(values),
      paymentDeadlineDays: Number(values.paymentDeadlineDays) || 0,
    });
    return { info, epc: epcPayloadFor(info, 1, TEST_PAYMENT_REFERENCE) };
  }, [values]);

  const focusField = (field: string | undefined): void => {
    if (field) document.getElementById(`${uid}-${field}`)?.focus();
  };

  const save = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const found = firstErrors(values);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      focusField(Object.keys(found)[0]);
      toast.error('Corrigez les champs signalés.');
      return;
    }
    setSaving(true);
    const res = await savePaymentSettingsAction(toInput(values));
    setSaving(false);
    if (res.success) {
      setSaved(values);
      setSavedAt(new Date().toISOString());
      toast.success('Paiements enregistrés : les membres voient déjà la nouvelle version.');
      router.refresh();
    } else {
      if (res.field) {
        setErrors({ [res.field]: res.error });
        focusField(res.field);
      }
      toast.error(res.error || "Impossible d'enregistrer.");
    }
  };

  /** Label + input + hint/error, wired with aria-describedby. */
  const text = (
    field: Exclude<Field, 'ogmPlacement' | 'cashEnabled'>,
    label: string,
    opts: {
      hint?: string;
      required?: boolean;
      mono?: boolean;
    } & React.InputHTMLAttributes<HTMLInputElement> = {}
  ): React.ReactElement => {
    const { hint, required, mono, ...input } = opts;
    const error = errors[field];
    const describedBy =
      [hint && `${id(field)}-hint`, error && `${id(field)}-error`].filter(Boolean).join(' ') ||
      undefined;
    return (
      <div>
        <label htmlFor={id(field)} className={LABEL}>
          {label}
          {required && <span aria-hidden="true"> *</span>}
        </label>
        <input
          id={id(field)}
          name={field}
          className={`${FIELD} ${mono ? 'font-narrow tabular-nums' : ''}`}
          value={values[field] as string}
          onChange={(e) => set(field, e.target.value)}
          onBlur={check(field)}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          required={required}
          {...input}
        />
        {hint && (
          <p id={`${id(field)}-hint`} className={HINT}>
            {hint}
          </p>
        )}
        {error && (
          <p id={`${id(field)}-error`} className={ERROR}>
            {error}
          </p>
        )}
      </div>
    );
  };

  const accountRequired = values.beneficiary.trim() !== '' || values.iban.trim() !== '';
  const identifier = {
    autoComplete: 'off',
    autoCorrect: 'off',
    autoCapitalize: 'characters',
    spellCheck: false,
  } as const;

  return (
    // Dashboard split: the settings are the sheet (band), the member preview a card beside it.
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
      <AdminSection tone="band" title="Réglages de paiement" className="lg:col-span-8">
        <form onSubmit={save} noValidate aria-label="Paramètres de paiement" className="space-y-6">
          <fieldset className={CARD}>
            <legend className={LEGEND}>Compte bancaire du club</legend>
            <p className={INTRO}>
              Encodé dans le QR code de chaque commande. Videz le bénéficiaire et l’IBAN pour couper
              les virements : les membres gardent leur communication structurée.
            </p>
            {text('beneficiary', 'Bénéficiaire', {
              required: accountRequired,
              maxLength: 70,
              hint: 'Nom du titulaire du compte, tel que la banque l’affiche (70 caractères maximum).',
            })}
            {text('iban', 'IBAN', {
              required: accountRequired,
              mono: true,
              inputMode: 'text',
              ...identifier,
            })}
            {text('bic', 'BIC (optionnel)', {
              mono: true,
              ...identifier,
              hint: 'Inutile pour un virement belge ; certaines apps le préremplissent.',
            })}
          </fieldset>

          <fieldset className={CARD}>
            <legend className={LEGEND}>Communication dans le QR code</legend>
            <p className={INTRO}>
              Où le QR range la communication structurée. Si une application bancaire de membre ne
              la reprend pas, essayez l’autre option et scannez à nouveau l’aperçu.
            </p>
            <label className={CHOICE}>
              <input
                type="radio"
                name="ogmPlacement"
                value="structured"
                checked={values.ogmPlacement === 'structured'}
                onChange={() => set('ogmPlacement', 'structured')}
                className="mt-1 h-4 w-4 accent-brand"
              />
              <span className="text-sm">
                <span className="block font-bold text-ink dark:text-white">
                  Champ « communication structurée » (recommandé)
                </span>
                <span className="block text-xs text-ink-3 dark:text-snow-3">
                  Lu par la plupart des banques belges.
                </span>
              </span>
            </label>
            <label className={CHOICE}>
              <input
                type="radio"
                name="ogmPlacement"
                value="unstructured"
                checked={values.ogmPlacement === 'unstructured'}
                onChange={() => set('ogmPlacement', 'unstructured')}
                className="mt-1 h-4 w-4 accent-brand"
              />
              <span className="text-sm">
                <span className="block font-bold text-ink dark:text-white">
                  Texte libre +++…+++
                </span>
                <span className="block text-xs text-ink-3 dark:text-snow-3">
                  Pour une banque qui ignore le champ structuré. Le rapprochement CODA lit les deux.
                </span>
              </span>
            </label>
          </fieldset>

          <fieldset className={CARD}>
            <legend className={LEGEND}>Espèces</legend>
            <label className={CHOICE}>
              <input
                type="checkbox"
                name="cashEnabled"
                checked={values.cashEnabled}
                onChange={(e) => set('cashEnabled', e.target.checked)}
                className="mt-1 h-4 w-4 accent-brand"
              />
              <span className="text-sm">
                <span className="block font-bold text-ink dark:text-white">
                  Accepter les espèces
                </span>
                <span className="block text-xs text-ink-3 dark:text-snow-3">
                  Le trésorier marque ensuite la commande payée dans Commandes Équipement.
                </span>
              </span>
            </label>
            {values.cashEnabled &&
              text('cashInstructions', 'Où et à qui payer', {
                maxLength: 120,
                placeholder: DEFAULT_CASH_INSTRUCTIONS,
                hint: `Complète la phrase « Espèces acceptées … ». Vide : « ${DEFAULT_CASH_INSTRUCTIONS} ».`,
              })}
          </fieldset>

          <fieldset className={CARD}>
            <legend className={LEGEND}>Délai et remise</legend>
            {text('paymentDeadlineDays', 'Délai de paiement (jours)', {
              type: 'number',
              inputMode: 'numeric',
              min: 0,
              max: MAX_DEADLINE_DAYS,
              step: 1,
              className: `${FIELD} max-w-32 tabular-nums`,
              hint: '0 : aucun délai affiché. Sinon « À régler dans les N jours » sous le montant.',
            })}
            {text('pickupPlace', 'Lieu de remise', {
              required: true,
              maxLength: 80,
              placeholder: DEFAULT_PICKUP_PLACE,
              hint: 'Affiché sur le catalogue et le bon de commande.',
            })}
          </fieldset>

          <fieldset className={CARD}>
            <legend className={LEGEND}>Contact paiements</legend>
            <p className={INTRO}>
              Affiché sous « Comment commander et payer ». Vide : « Contactez le trésorier du club
              ».
            </p>
            {text('contactName', 'Nom', { autoComplete: 'off' })}
            <div className="grid gap-4 sm:grid-cols-2">
              {text('contactEmail', 'Email', {
                type: 'email',
                autoComplete: 'off',
                autoCapitalize: 'none',
                spellCheck: false,
              })}
              {text('contactPhone', 'Téléphone', {
                type: 'tel',
                autoComplete: 'off',
                placeholder: '0470 12 34 56',
              })}
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-4 border-t border-line pt-5 dark:border-night-line">
            <Button type="submit" variant="admin-primary" isLoading={saving}>
              Enregistrer les paiements
            </Button>
            <p className="text-xs text-ink-3 dark:text-snow-3" aria-live="polite">
              {dirty
                ? 'Modifications non enregistrées.'
                : savedAt
                  ? `Enregistré le ${formatDate(savedAt)}.`
                  : 'Jamais enregistré : les membres voient les valeurs par défaut.'}
            </p>
          </div>
        </form>
      </AdminSection>

      <AdminSection
        id={`${uid}-preview`}
        title="Aperçu membre · test 1,00 €"
        description={
          preview.epc
            ? 'Scannez ce QR une fois avec une application bancaire : vérifiez bénéficiaire, IBAN, montant et communication, puis annulez le virement.'
            : 'Le QR apparaît dès que le bénéficiaire et un IBAN valide sont remplis.'
        }
        className="lg:sticky lg:top-24 lg:col-span-4"
      >
        <PaymentCard
          reference={TEST_PAYMENT_REFERENCE}
          amountEur={1}
          epcPayload={preview.epc}
          info={preview.info}
        />
      </AdminSection>
    </div>
  );
}
