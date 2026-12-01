import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CASH_INSTRUCTIONS,
  DEFAULT_PICKUP_PLACE,
  PaymentSettingsSchema,
  epcPayloadFor,
  toPaymentInfo,
} from '@/app/lib/payments/settings';

const IBAN = 'BE68539007547034';
const REF = '100000001246';

describe('PaymentSettingsSchema', () => {
  it('fills the defaults for an account-only record (the pre-2026-12 shape)', () => {
    expect(PaymentSettingsSchema.parse({ beneficiary: 'CC', iban: 'be68 5390 0754 7034' })).toEqual({
      beneficiary: 'CC',
      iban: IBAN,
      bic: '',
      ogmPlacement: 'structured',
      cashEnabled: true,
      cashInstructions: '',
      paymentDeadlineDays: 0,
      pickupPlace: DEFAULT_PICKUP_PLACE,
      contactName: '',
      contactEmail: '',
      contactPhone: '',
    });
  });

  it('accepts no account at all, but not half of one', () => {
    expect(PaymentSettingsSchema.safeParse({ cashEnabled: true }).success).toBe(true);
    const half = PaymentSettingsSchema.safeParse({ beneficiary: 'CC', iban: '' });
    expect(half.success).toBe(false);
    expect(half.error?.issues[0].path).toEqual(['iban']);
  });

  it('reports the field of each invalid value', () => {
    const cases: [Record<string, unknown>, string, RegExp][] = [
      [{ beneficiary: 'CC', iban: 'BE68539007547035' }, 'iban', /IBAN invalide/],
      [{ bic: 'XX' }, 'bic', /BIC invalide/],
      [{ paymentDeadlineDays: 91 }, 'paymentDeadlineDays', /90 jours/],
      [{ paymentDeadlineDays: 2.5 }, 'paymentDeadlineDays', /entiers/],
      [{ pickupPlace: '  ' }, 'pickupPlace', /requis/],
      [{ contactEmail: 'pas-un-email' }, 'contactEmail', /invalide/],
      [{ beneficiary: 'a\nb', iban: IBAN }, 'beneficiary', /une seule ligne/],
    ];
    for (const [input, field, message] of cases) {
      const result = PaymentSettingsSchema.safeParse(input);
      expect(result.success, field).toBe(false);
      expect(result.error?.issues[0].path[0]).toBe(field);
      expect(result.error?.issues[0].message).toMatch(message);
    }
  });
});

describe('toPaymentInfo', () => {
  it('gives the defaults when nothing is saved', () => {
    expect(toPaymentInfo(null)).toEqual({
      account: null,
      ogmPlacement: 'structured',
      cash: { instructions: DEFAULT_CASH_INSTRUCTIONS },
      deadlineDays: 0,
      pickupPlace: DEFAULT_PICKUP_PLACE,
      contact: null,
    });
  });

  it('maps a full record', () => {
    expect(
      toPaymentInfo({
        beneficiary: 'CC Blanmont',
        iban: IBAN,
        bic: 'gkccbebb',
        ogmPlacement: 'unstructured',
        cashEnabled: false,
        paymentDeadlineDays: 7,
        pickupPlace: 'Local du club',
        contactName: 'Marc',
        contactEmail: 'tresorier@example.org',
      })
    ).toEqual({
      account: { beneficiary: 'CC Blanmont', iban: IBAN, bic: 'GKCCBEBB' },
      ogmPlacement: 'unstructured',
      cash: null,
      deadlineDays: 7,
      pickupPlace: 'Local du club',
      contact: { name: 'Marc', email: 'tresorier@example.org', phone: '' },
    });
  });

  it('drops an account with an invalid IBAN instead of building a broken QR', () => {
    expect(toPaymentInfo({ beneficiary: 'CC', iban: 'BE68539007547035' }).account).toBeNull();
    expect(toPaymentInfo({ beneficiary: '', iban: IBAN }).account).toBeNull();
  });
});

describe('epcPayloadFor', () => {
  it('builds the QR text with the chosen OGM placement', () => {
    const info = toPaymentInfo({ beneficiary: 'CC', iban: IBAN, ogmPlacement: 'unstructured' });
    expect(epcPayloadFor(info, 10, REF)).toBe('BCD\n002\n1\nSCT\n\nCC\nBE68539007547034\nEUR10.00\n\n\n+++100/0000/01246+++');
  });

  it('returns null without an account, a reference or a valid amount', () => {
    const info = toPaymentInfo({ beneficiary: 'CC', iban: IBAN });
    expect(epcPayloadFor(toPaymentInfo(null), 10, REF)).toBeNull();
    expect(epcPayloadFor(info, 10, undefined)).toBeNull();
    expect(epcPayloadFor(info, 0, REF)).toBeNull();
  });
});
