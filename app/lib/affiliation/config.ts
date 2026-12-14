import { z } from 'zod';
import {
  AFFILIATION_FAMILY_FIELD_KEYS,
  AFFILIATION_FIELD_KEYS,
  type AffiliationConfig,
  type AffiliationFamilyFieldKey,
  type AffiliationFieldKey,
  type AffiliationFieldSetting,
  type AffiliationTariff,
  type AffiliationTariffKind,
} from '@/app/types/affiliation';
import { isValidIban } from '../payments/epc';

/**
 * Client-safe: the default bulletin (the paper form of the club, moved to the 2027 season), the
 * schema the admin saves and `resolveAffiliationConfig`, which fills what a saved setup lacks.
 */

export const DEFAULT_AFFILIATION_SEASON = 2027;
export const MAX_PEOPLE_LIMIT = 8;
export const MAX_QUESTIONS = 12;

export const DEFAULT_FIELDS: Record<AffiliationFieldKey, AffiliationFieldSetting> = {
  civility: { enabled: true, required: false, label: 'Civilité' },
  address: { enabled: true, required: true, label: 'Adresse' },
  province: { enabled: true, required: false, label: 'Province' },
  birthDate: { enabled: true, required: true, label: 'Date de naissance' },
  profession: { enabled: true, required: false, label: 'Profession' },
  phone: { enabled: true, required: false, label: 'Téléphone fixe' },
  mobile: { enabled: true, required: true, label: 'GSM' },
  emergencyPhone: {
    enabled: true,
    required: true,
    label: 'Téléphone en cas d’urgence',
    hint: 'Une personne à prévenir si vous chutez pendant une sortie.',
  },
  disciplines: { enabled: true, required: true, label: 'Discipline(s) pratiquée(s)' },
  membershipType: { enabled: true, required: true, label: 'Fonction' },
  ffbcNumber: {
    enabled: true,
    required: false,
    label: 'N° d’affiliation FFBC',
    hint: 'Si vous avez déjà été affilié dans un autre club ou en individuel. Obligatoire pour les membres sympathisants.',
  },
};

export const DEFAULT_FAMILY_FIELDS: Record<AffiliationFamilyFieldKey, AffiliationFieldSetting> = {
  birthDate: { enabled: true, required: true, label: 'Date de naissance' },
  profession: { enabled: true, required: false, label: 'Profession' },
  email: { enabled: true, required: false, label: 'E-mail' },
  disciplines: { enabled: true, required: true, label: 'Discipline(s) pratiquée(s)' },
};

export function defaultTariffs(season: number): Record<AffiliationTariffKind, AffiliationTariff> {
  const period = `du 01-01-${season} au 31-12-${season}`;
  return {
    single: {
      enabled: true,
      label: 'Membre unique avec assurance dommages corporels',
      description: `Cotisation + assurances R.C. et dommages corporels (${period}), 4 revues CYCLO et Passion VTT + 1 calendrier. 10 € pour l’affiliation Club et 40 € pour l’affiliation FFBC, assurances comprises.`,
      amount: 50,
    },
    youth: {
      enabled: true,
      label: 'Membre unique de moins de 16 ans avec assurance dommages corporels',
      description: `Né après le 31 décembre ${season - 16}. 10 € pour l’affiliation Club et 15 € pour l’affiliation FFBC.`,
      amount: 25,
    },
    supporter: {
      enabled: true,
      label: 'Membre unique sympathisant',
      description:
        'Le membre sympathisant ne dispose pas des avantages FFBC via le CC Blanmont : il doit disposer de sa propre affiliation FFBC et communiquer son numéro.',
      amount: 10,
    },
    family: {
      enabled: true,
      label: 'Toute la famille avec assurance dommages corporels',
      description: `Ne se cumule pas avec la cotisation de membre unique : elle couvre toute la famille. Cotisation + assurances R.C. et dommages corporels (${period}), 4 revues CYCLO et Passion VTT + 1 calendrier.`,
      amount: 50,
      perExtraMember: 10,
    },
  };
}

export function defaultAffiliationConfig(season: number = DEFAULT_AFFILIATION_SEASON): AffiliationConfig {
  return {
    season,
    open: true,
    title: `Bulletin d’affiliation ${season}`,
    intro:
      'Un bulletin par personne ou par famille. Le trésorier confirme le total par e-mail avant tout paiement : ne versez rien avant sa confirmation.',
    fields: structuredClone(DEFAULT_FIELDS),
    familyFields: structuredClone(DEFAULT_FAMILY_FIELDS),
    maxPeople: 4,
    youthAge: 16,
    minorAge: 18,
    tariffs: defaultTariffs(season),
    jersey: {
      enabled: true,
      label: 'Maillot courte manche',
      price: 58,
      note: 'Un maillot par membre, remboursé après les 20 premières sorties du calendrier officiel du club.',
    },
    payment: {
      beneficiary: 'CC Saint-Martin Blanmont',
      iban: 'BE70068224962225',
      note: 'Total à confirmer par le trésorier du club avant paiement.',
    },
    consentText:
      'Je certifie l’exactitude des informations ci-dessus et j’accepte que le club les utilise pour mon affiliation à la FFBC et la vie du club.',
    questions: [],
  };
}

const text = (max: number, label: string): z.ZodString =>
  z.string().trim().max(max, `${label} : ${max} caractères maximum`);
const euros = (label: string) =>
  z.coerce.number().min(0, `${label} : montant positif`).max(10_000, `${label} : 10 000 € maximum`);

const FieldSettingSchema = z.object({
  enabled: z.boolean(),
  required: z.boolean(),
  label: text(80, 'Libellé').min(1, 'Libellé requis'),
  hint: text(240, 'Aide').optional(),
});

const TariffSchema = z.object({
  enabled: z.boolean(),
  label: text(120, 'Intitulé du tarif').min(1, 'Intitulé du tarif requis'),
  description: text(600, 'Description du tarif'),
  amount: euros('Tarif'),
  perExtraMember: euros('Supplément par membre').optional(),
});

const QuestionSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,60}$/, 'Identifiant de question invalide'),
    label: text(160, 'Question').min(1, 'Texte de la question requis'),
    type: z.enum(['text', 'checkbox', 'select']),
    required: z.boolean(),
    hint: text(240, 'Aide').optional(),
    options: z.array(text(80, 'Choix').min(1, 'Choix vide')).max(20).optional(),
  })
  .refine((q) => q.type !== 'select' || (q.options?.length ?? 0) >= 2, {
    message: 'Une liste de choix compte au moins deux options',
    path: ['options'],
  });

function recordOf<K extends string>(keys: readonly K[]) {
  return z.object(Object.fromEntries(keys.map((k) => [k, FieldSettingSchema])) as Record<K, typeof FieldSettingSchema>);
}

/** What the admin saves on /admin/affiliations/formulaire. */
export const AffiliationConfigSchema = z
  .object({
    season: z.coerce.number().int().min(2024, 'Saison invalide').max(2100, 'Saison invalide'),
    open: z.boolean(),
    title: text(120, 'Titre').min(1, 'Titre requis'),
    intro: text(1500, 'Introduction'),
    fields: recordOf(AFFILIATION_FIELD_KEYS),
    familyFields: recordOf(AFFILIATION_FAMILY_FIELD_KEYS),
    maxPeople: z.coerce.number().int().min(1, 'Au moins une personne').max(MAX_PEOPLE_LIMIT, `${MAX_PEOPLE_LIMIT} personnes maximum`),
    youthAge: z.coerce.number().int().min(1).max(30),
    minorAge: z.coerce.number().int().min(1).max(30),
    tariffs: z.object({ single: TariffSchema, youth: TariffSchema, supporter: TariffSchema, family: TariffSchema }),
    jersey: z.object({
      enabled: z.boolean(),
      label: text(80, 'Maillot').min(1, 'Libellé du maillot requis'),
      price: euros('Prix du maillot'),
      note: text(300, 'Note du maillot'),
    }),
    payment: z.object({
      beneficiary: text(70, 'Bénéficiaire'),
      iban: z
        .string()
        .transform((v) => v.replace(/\s+/g, '').toUpperCase())
        .refine((v) => v === '' || isValidIban(v), 'IBAN invalide'),
      note: text(300, 'Note de paiement'),
    }),
    consentText: text(800, 'Texte d’accord').min(1, 'Texte d’accord requis'),
    questions: z.array(QuestionSchema).max(MAX_QUESTIONS, `${MAX_QUESTIONS} questions maximum`),
  })
  .refine((c) => c.tariffs.single.enabled || c.tariffs.family.enabled || c.tariffs.supporter.enabled, {
    message: 'Activez au moins un tarif membre unique, sympathisant ou famille',
    path: ['tariffs'],
  })
  .refine((c) => new Set(c.questions.map((q) => q.id)).size === c.questions.length, {
    message: 'Deux questions portent le même identifiant',
    path: ['questions'],
  });

export type AffiliationConfigInput = z.input<typeof AffiliationConfigSchema>;

function mergeFields<K extends string>(
  defaults: Record<K, AffiliationFieldSetting>,
  saved: Partial<Record<K, Partial<AffiliationFieldSetting>>> | undefined
): Record<K, AffiliationFieldSetting> {
  const out = {} as Record<K, AffiliationFieldSetting>;
  for (const key of Object.keys(defaults) as K[]) {
    const s = saved?.[key];
    const merged = { ...defaults[key], ...(s ?? {}) };
    // A hidden field is never required.
    out[key] = { ...merged, required: merged.enabled && merged.required };
  }
  return out;
}

/** A saved setup (any vintage, or none) with every default filled in. */
export function resolveAffiliationConfig(saved: Partial<AffiliationConfig> | null | undefined): AffiliationConfig {
  const season = Number.isInteger(saved?.season) ? (saved!.season as number) : DEFAULT_AFFILIATION_SEASON;
  const base = defaultAffiliationConfig(season);
  if (!saved) return base;
  const tariffs = { ...base.tariffs };
  for (const kind of Object.keys(tariffs) as AffiliationTariffKind[]) {
    tariffs[kind] = { ...tariffs[kind], ...(saved.tariffs?.[kind] ?? {}) };
  }
  return {
    ...base,
    ...saved,
    season,
    fields: mergeFields(DEFAULT_FIELDS, saved.fields),
    familyFields: mergeFields(DEFAULT_FAMILY_FIELDS, saved.familyFields),
    tariffs,
    jersey: { ...base.jersey, ...(saved.jersey ?? {}) },
    payment: { ...base.payment, ...(saved.payment ?? {}) },
    // RTDB drops empty arrays: an absent list is an empty one.
    questions: Array.isArray(saved.questions)
      ? saved.questions.map((q) => ({ ...q, options: Array.isArray(q.options) ? q.options : undefined }))
      : [],
  };
}

/** Stable id of a new question ("comment-connu-m3x8k2"): it stays the same when the question is renamed. */
export function newQuestionId(label: string, now: number = Date.now()): string {
  const slug = label
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${slug || 'question'}-${now.toString(36)}`;
}

/** 'BE70068224962225' → 'BE70 0682 2496 2225' */
export function formatIban(iban: string): string {
  return iban.replace(/\s+/g, '').replace(/(.{4})/g, '$1 ').trim();
}
