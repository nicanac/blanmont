import { z } from 'zod';
import type { OgmPlacement, PaymentSettings } from '../../types/equipment';
import { buildEpcPayload, DEFAULT_OGM_PLACEMENT, isValidBic, isValidIban } from './epc';

/** Client-safe: the payment setup schema, its defaults and the view members get. No server imports. */

export const DEFAULT_PICKUP_PLACE = 'Place de Blanmont';
export const DEFAULT_CASH_INSTRUCTIONS = 'auprès du trésorier';
export const MAX_DEADLINE_DAYS = 90;

const compact = (value: string): string => value.replace(/\s+/g, '').toUpperCase();
const oneLine = (max: number, label: string): z.ZodString =>
  z
    .string()
    .trim()
    .max(max, `${label} : ${max} caractères maximum`)
    .regex(/^[^\r\n]*$/, `${label} sur une seule ligne`);

/**
 * What the treasurer saves. The account is all or nothing: beneficiary and IBAN both filled
 * (IBAN checked with ISO 13616 mod-97), or both empty to switch bank transfers off.
 */
export const PaymentSettingsSchema = z
  .object({
    beneficiary: oneLine(70, 'Bénéficiaire').default(''),
    iban: z
      .string()
      .default('')
      .transform(compact)
      .refine((iban) => iban === '' || isValidIban(iban), 'IBAN invalide'),
    bic: z
      .string()
      .default('')
      .transform(compact)
      .refine((bic) => bic === '' || isValidBic(bic), 'BIC invalide'),
    ogmPlacement: z.enum(['structured', 'unstructured']).default(DEFAULT_OGM_PLACEMENT),
    cashEnabled: z.boolean().default(true),
    cashInstructions: oneLine(120, 'Consigne espèces').default(''),
    paymentDeadlineDays: z.coerce
      .number()
      .int('Délai en jours entiers')
      .min(0, 'Délai : 0 jour minimum')
      .max(MAX_DEADLINE_DAYS, `Délai : ${MAX_DEADLINE_DAYS} jours maximum`)
      .default(0),
    pickupPlace: oneLine(80, 'Lieu de remise').min(1, 'Lieu de remise requis').default(DEFAULT_PICKUP_PLACE),
    contactName: oneLine(80, 'Nom du contact').default(''),
    contactEmail: z
      .string()
      .trim()
      .toLowerCase()
      .default('')
      .refine((email) => email === '' || z.email().safeParse(email).success, 'Email du contact invalide'),
    contactPhone: oneLine(30, 'Téléphone du contact').default(''),
  })
  .refine((s) => (s.beneficiary === '') === (s.iban === ''), {
    message: 'Renseignez le bénéficiaire et l’IBAN, ou videz les deux pour couper les virements',
    path: ['iban'],
  });

export type PaymentSettingsInput = z.input<typeof PaymentSettingsSchema>;
export type PaymentSettingsValues = z.output<typeof PaymentSettingsSchema>;

export interface ClubAccount {
  beneficiary: string;
  iban: string;
  bic?: string;
}

export interface PaymentContact {
  name: string;
  email: string;
  phone: string;
}

/** What member pages need to show how to pay. IBAN and beneficiary are not secret: members pay to them. */
export interface PaymentInfo {
  /** null: no bank transfer, no QR. */
  account: ClubAccount | null;
  ogmPlacement: OgmPlacement;
  /** null: cash not accepted. */
  cash: { instructions: string } | null;
  /** 0 = no deadline. */
  deadlineDays: number;
  pickupPlace: string;
  /** null when no contact field is filled. */
  contact: PaymentContact | null;
}

/** Saved settings (any vintage, or none) → the member view, with every default applied. */
export function toPaymentInfo(settings: Partial<PaymentSettings> | null | undefined): PaymentInfo {
  const s = settings ?? {};
  const beneficiary = s.beneficiary?.trim() ?? '';
  const iban = s.iban ? compact(s.iban) : '';
  const account = beneficiary && isValidIban(iban) ? { beneficiary, iban, ...(s.bic ? { bic: compact(s.bic) } : {}) } : null;
  const contact = {
    name: s.contactName?.trim() ?? '',
    email: s.contactEmail?.trim() ?? '',
    phone: s.contactPhone?.trim() ?? '',
  };
  const days = Number(s.paymentDeadlineDays ?? 0);
  return {
    account,
    ogmPlacement: s.ogmPlacement === 'unstructured' ? 'unstructured' : DEFAULT_OGM_PLACEMENT,
    cash: s.cashEnabled === false ? null : { instructions: s.cashInstructions?.trim() || DEFAULT_CASH_INSTRUCTIONS },
    deadlineDays: Number.isInteger(days) && days > 0 && days <= MAX_DEADLINE_DAYS ? days : 0,
    pickupPlace: s.pickupPlace?.trim() || DEFAULT_PICKUP_PLACE,
    contact: contact.name || contact.email || contact.phone ? contact : null,
  };
}

/** EPC QR text for one order, or null when the club has no account (or the data is unusable). */
export function epcPayloadFor(info: PaymentInfo, amountEur: number, reference: string | undefined): string | null {
  if (!info.account || !reference) return null;
  try {
    return buildEpcPayload({ ...info.account, amountEur, reference, ogmPlacement: info.ogmPlacement });
  } catch (error) {
    console.error('EPC payload not built:', error);
    return null;
  }
}
