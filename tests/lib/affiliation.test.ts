import { describe, expect, it } from 'vitest';
import {
  AffiliationConfigSchema,
  defaultAffiliationConfig,
  formatIban,
  newQuestionId,
  resolveAffiliationConfig,
} from '@/app/lib/affiliation/config';
import { ageInSeason, ageOn, quoteAffiliation } from '@/app/lib/affiliation/pricing';
import { buildAffiliationRequestSchema, needsParentalConsent } from '@/app/lib/affiliation/request-schema';
import { requestTotal } from '@/app/lib/affiliation/status';
import type { AffiliationConfig } from '@/app/types/affiliation';

const TODAY = new Date('2026-12-14T10:00:00Z');

function config(patch: Partial<AffiliationConfig> = {}): AffiliationConfig {
  return { ...defaultAffiliationConfig(2027), ...patch };
}

const adult = {
  civility: 'monsieur',
  firstName: 'Jean',
  lastName: 'Dupont',
  email: 'Jean.Dupont@example.be',
  street: 'Rue de la Station 12',
  box: '',
  postalCode: '1450',
  city: 'Chastre',
  province: 'Brabant wallon',
  birthDate: '1980-05-02',
  profession: '',
  phone: '',
  mobile: '+32 470 12 34 56',
  emergencyPhone: '+32 470 98 76 54',
  disciplines: ['route'],
  membershipType: 'member',
  ffbcNumber: '',
};

const valid = (patch: Record<string, unknown> = {}) => ({
  applicant: adult,
  family: [],
  jerseys: 0,
  answers: {},
  parentalConsent: false,
  consent: true,
  message: '',
  website: '',
  ...patch,
});

describe('affiliation setup', () => {
  it('defaults to the 2027 paper bulletin and passes its own schema', () => {
    const c = defaultAffiliationConfig();
    expect(c.season).toBe(2027);
    expect(c.title).toContain('2027');
    expect(c.tariffs.single.amount).toBe(50);
    expect(c.tariffs.youth.description).toContain('31 décembre 2011');
    expect(c.tariffs.family.perExtraMember).toBe(10);
    expect(AffiliationConfigSchema.safeParse(c).success).toBe(true);
  });

  it('fills what an older saved setup lacks and never requires a hidden field', () => {
    const resolved = resolveAffiliationConfig({
      season: 2028,
      fields: { profession: { enabled: false, required: true, label: 'Métier' } } as never,
    });
    expect(resolved.season).toBe(2028);
    expect(resolved.fields.profession).toEqual({ enabled: false, required: false, label: 'Métier' });
    expect(resolved.fields.mobile.enabled).toBe(true);
    expect(resolved.questions).toEqual([]);
    expect(resolved.tariffs.supporter.amount).toBe(10);
  });

  it('rejects an invalid IBAN, a select question with one choice and duplicated question ids', () => {
    const base = defaultAffiliationConfig();
    expect(AffiliationConfigSchema.safeParse({ ...base, payment: { ...base.payment, iban: 'BE00 1234' } }).success).toBe(false);
    const q = { id: 'taille', label: 'Taille', type: 'select' as const, required: true, options: ['M'] };
    expect(AffiliationConfigSchema.safeParse({ ...base, questions: [q] }).success).toBe(false);
    const ok = { ...q, options: ['M', 'L'] };
    expect(AffiliationConfigSchema.safeParse({ ...base, questions: [ok] }).success).toBe(true);
    expect(AffiliationConfigSchema.safeParse({ ...base, questions: [ok, ok] }).success).toBe(false);
  });

  it('normalises the IBAN and makes slug ids for questions', () => {
    const parsed = AffiliationConfigSchema.parse({ ...defaultAffiliationConfig(), payment: { beneficiary: 'CC', iban: 'be70 0682 2496 2225', note: '' } });
    expect(parsed.payment.iban).toBe('BE70068224962225');
    expect(formatIban('BE70068224962225')).toBe('BE70 0682 2496 2225');
    expect(newQuestionId('Comment avez-vous connu le club ?', 36)).toBe('comment-avez-vous-connu-le-club-10');
  });
});

describe('affiliation estimate', () => {
  it('reads ages in the season and on a day', () => {
    expect(ageInSeason('2011-06-01', 2027)).toBe(16);
    expect(ageInSeason('2012-01-01', 2027)).toBe(15);
    expect(ageInSeason(undefined, 2027)).toBeNull();
    expect(ageOn('2008-12-15', TODAY)).toBe(17);
    expect(ageOn('2008-12-14', TODAY)).toBe(18);
  });

  it('charges a single adult, a youth and a sympathisant', () => {
    const c = config();
    expect(quoteAffiliation(c, { applicant: { firstName: 'Ana', birthDate: '1980-01-01' }, family: [], jerseys: 0 })).toMatchObject({ tariff: 'single', total: 5000 });
    expect(quoteAffiliation(c, { applicant: { firstName: 'Ana', birthDate: '2012-03-01' }, family: [], jerseys: 0 })).toMatchObject({ tariff: 'youth', total: 2500 });
    expect(
      quoteAffiliation(c, { applicant: { firstName: 'Ana', birthDate: '1980-01-01', membershipType: 'supporter' }, family: [], jerseys: 0 })
    ).toMatchObject({ tariff: 'supporter', total: 1000 });
  });

  it('charges a family base + 10 € per extra member, and caps jerseys at one per person', () => {
    const q = quoteAffiliation(config(), {
      applicant: { firstName: 'Ana', birthDate: '1980-01-01' },
      family: [{ firstName: 'Léa' }, { firstName: 'Tom' }],
      jerseys: 5,
    });
    expect(q.tariff).toBe('family');
    expect(q.lines.map((l) => l.amount)).toEqual([5000, 2000, 3 * 5800]);
    expect(q.total).toBe(5000 + 2000 + 17400);
  });

  it('sums single tariffs when the family tariff is off', () => {
    const c = config();
    c.tariffs = { ...c.tariffs, family: { ...c.tariffs.family, enabled: false } };
    const q = quoteAffiliation(c, { applicant: { firstName: 'Ana', birthDate: '1980-01-01' }, family: [{ firstName: 'Tom', birthDate: '2014-01-01' }], jerseys: 0 });
    expect(q.total).toBe(5000 + 2500);
  });

  it('prefers the treasurer’s confirmed total', () => {
    const quote = { tariff: 'single' as const, lines: [], total: 5000 };
    expect(requestTotal({ quote })).toEqual({ cents: 5000, confirmed: false });
    expect(requestTotal({ quote, confirmedTotal: 0 })).toEqual({ cents: 0, confirmed: true });
  });
});

describe('affiliation request validation', () => {
  it('accepts a complete bulletin and cleans optional empties', () => {
    const res = buildAffiliationRequestSchema(config(), TODAY).safeParse(valid());
    expect(res.success).toBe(true);
    if (!res.success) return;
    expect(res.data.applicant.email).toBe('jean.dupont@example.be');
    expect(res.data.applicant.box).toBeUndefined();
    expect(res.data.applicant.profession).toBeUndefined();
  });

  it('requires the FFBC number of a sympathisant', () => {
    const res = buildAffiliationRequestSchema(config(), TODAY).safeParse(
      valid({ applicant: { ...adult, membershipType: 'supporter' } })
    );
    expect(res.success).toBe(false);
    expect(res.error?.issues[0].path).toEqual(['applicant', 'ffbcNumber']);
  });

  it('drops hidden fields and enforces required ones', () => {
    const c = config();
    c.fields = { ...c.fields, profession: { ...c.fields.profession, enabled: false }, mobile: { ...c.fields.mobile, required: true } };
    const hidden = buildAffiliationRequestSchema(c, TODAY).parse(valid({ applicant: { ...adult, profession: 'Boulanger' } }));
    expect(hidden.applicant.profession).toBeUndefined();
    const missing = buildAffiliationRequestSchema(c, TODAY).safeParse(valid({ applicant: { ...adult, mobile: '' } }));
    expect(missing.success).toBe(false);
  });

  it('checks the admin’s questions', () => {
    const c = config({
      questions: [
        { id: 'taille', label: 'Taille', type: 'select', required: true, options: ['M', 'L'] },
        { id: 'photo', label: 'Photos', type: 'checkbox', required: true },
      ],
    });
    const schema = buildAffiliationRequestSchema(c, TODAY);
    expect(schema.safeParse(valid({ answers: { taille: 'XXL', photo: true } })).success).toBe(false);
    expect(schema.safeParse(valid({ answers: { taille: 'M' } })).success).toBe(false);
    expect(schema.safeParse(valid({ answers: { taille: 'M', photo: true } })).success).toBe(true);
  });

  it('asks a parent’s consent when a minor is on the bulletin, and caps family size', () => {
    const c = config();
    const schema = buildAffiliationRequestSchema(c, TODAY);
    const kid = { firstName: 'Tom', lastName: 'Dupont', birthDate: '2014-02-01', disciplines: ['vtt'] };
    expect(schema.safeParse(valid({ family: [kid] })).success).toBe(false);
    expect(schema.safeParse(valid({ family: [kid], parentalConsent: true })).success).toBe(true);
    expect(schema.safeParse(valid({ family: [kid, kid, kid, kid], parentalConsent: true })).success).toBe(false);
    expect(needsParentalConsent(['1980-01-01', undefined], 18, TODAY)).toBe(false);
  });

  it('refuses the honeypot, a missing consent and too many jerseys', () => {
    const schema = buildAffiliationRequestSchema(config(), TODAY);
    expect(schema.safeParse(valid({ website: 'http://spam' })).success).toBe(false);
    expect(schema.safeParse(valid({ consent: false })).success).toBe(false);
    expect(schema.safeParse(valid({ jerseys: 2 })).success).toBe(false);
  });
});
