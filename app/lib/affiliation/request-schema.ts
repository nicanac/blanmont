import { z } from 'zod';
import type {
  AffiliationApplicant,
  AffiliationConfig,
  AffiliationFamilyMember,
  AffiliationFieldSetting,
} from '@/app/types/affiliation';
import { ageOn } from './pricing';

/**
 * Client-safe: the validation of a bulletin, built from the admin's setup, so the page and the
 * API apply the same rules (shown fields, required fields, extra questions).
 */

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const PHONE = /^[+\d][\d\s./()-]{5,24}$/;

const trimmed = (max: number, label: string) => z.string().trim().max(max, `${label} : ${max} caractères maximum`);

/** A text field the admin can hide (always dropped), make optional ('' → undefined) or require. */
function textField(setting: AffiliationFieldSetting, schema: z.ZodString, requiredMessage: string) {
  if (!setting.enabled) return z.any().transform(() => undefined);
  if (setting.required) return schema.min(1, requiredMessage);
  return z
    .union([schema, z.literal('')])
    .optional()
    .transform((v) => (v ? v : undefined));
}

function dateField(setting: AffiliationFieldSetting, label: string, today: Date) {
  const valid = z
    .string()
    .trim()
    .regex(DATE, `${label} : date invalide`)
    .refine((v) => {
      const year = Number(v.slice(0, 4));
      const age = ageOn(v, today);
      return year >= 1900 && age !== null && age >= 0;
    }, `${label} : date invalide`);
  return textField(setting, valid, `${label} requise`);
}

function disciplinesField(setting: AffiliationFieldSetting) {
  if (!setting.enabled) return z.any().transform(() => undefined);
  const list = z.array(z.enum(['route', 'vtt'])).max(2);
  return setting.required
    ? list.min(1, 'Choisissez au moins une discipline').transform((v) => [...new Set(v)])
    : list.optional().transform((v) => (v && v.length ? [...new Set(v)] : undefined));
}

const NAME = (label: string) => trimmed(80, label).min(1, `${label} requis`);

export function buildAffiliationRequestSchema(config: AffiliationConfig, today: Date = new Date()) {
  const f = config.fields;
  const ff = config.familyFields;

  const applicant = z
    .object({
      civility: f.civility.enabled
        ? f.civility.required
          ? z.enum(['madame', 'mademoiselle', 'monsieur'], { message: 'Civilité requise' })
          : z
              .union([z.enum(['madame', 'mademoiselle', 'monsieur']), z.literal('')])
              .optional()
              .transform((v) => (v ? v : undefined))
        : z.any().transform(() => undefined),
      firstName: NAME('Prénom'),
      lastName: NAME('Nom'),
      email: z.string().trim().toLowerCase().pipe(z.email('Adresse e-mail invalide')),
      street: textField(f.address, trimmed(120, 'Rue'), 'Rue et numéro requis'),
      box: f.address.enabled
        ? z
            .union([trimmed(10, 'Boîte'), z.literal('')])
            .optional()
            .transform((v) => (v ? v : undefined))
        : z.any().transform(() => undefined),
      postalCode: textField(
        f.address,
        z.string().trim().regex(/^[A-Za-z0-9 -]{3,10}$/, 'Code postal invalide'),
        'Code postal requis'
      ),
      city: textField(f.address, trimmed(80, 'Commune'), 'Commune requise'),
      province: textField(f.province, trimmed(60, 'Province'), 'Province requise'),
      birthDate: dateField(f.birthDate, 'Date de naissance', today),
      profession: textField(f.profession, trimmed(80, 'Profession'), 'Profession requise'),
      phone: textField(f.phone, z.string().trim().regex(PHONE, 'Numéro de téléphone invalide'), 'Téléphone requis'),
      mobile: textField(f.mobile, z.string().trim().regex(PHONE, 'Numéro de GSM invalide'), 'GSM requis'),
      emergencyPhone: textField(
        f.emergencyPhone,
        z.string().trim().regex(PHONE, 'Numéro d’urgence invalide'),
        'Téléphone d’urgence requis'
      ),
      disciplines: disciplinesField(f.disciplines),
      membershipType: f.membershipType.enabled
        ? z.enum(['member', 'supporter'], { message: 'Choisissez membre ou membre sympathisant' })
        : z.any().transform(() => 'member' as const),
      ffbcNumber: textField(f.ffbcNumber, trimmed(30, 'N° FFBC'), 'N° FFBC requis'),
    })
    .superRefine((a, ctx) => {
      // The paper form: the FFBC number is compulsory for a sympathisant.
      if (a.membershipType === 'supporter' && !a.ffbcNumber) {
        ctx.addIssue({ code: 'custom', path: ['ffbcNumber'], message: 'N° FFBC obligatoire pour un membre sympathisant' });
      }
    });

  const familyMember = z.object({
    firstName: NAME('Prénom'),
    lastName: NAME('Nom'),
    birthDate: dateField(ff.birthDate, 'Date de naissance', today),
    profession: textField(ff.profession, trimmed(80, 'Profession'), 'Profession requise'),
    email: ff.email.enabled
      ? ff.email.required
        ? z.string().trim().toLowerCase().pipe(z.email('Adresse e-mail invalide'))
        : z
            .union([z.string().trim().toLowerCase().pipe(z.email('Adresse e-mail invalide')), z.literal('')])
            .optional()
            .transform((v) => (v ? v : undefined))
      : z.any().transform(() => undefined),
    disciplines: disciplinesField(ff.disciplines),
  });

  const answers = z.record(z.string(), z.union([z.string().trim().max(500), z.boolean()])).optional().default({});

  return z
    .object({
      applicant,
      family: z
        .array(familyMember)
        .max(Math.max(0, config.maxPeople - 1), `${config.maxPeople} personnes maximum par bulletin`)
        .default([]),
      jerseys: config.jersey.enabled
        ? z.coerce.number().int().min(0).max(config.maxPeople).default(0)
        : z.any().transform(() => 0),
      answers,
      parentalConsent: z.boolean().optional().default(false),
      consent: z.literal(true, { message: 'Vous devez accepter les conditions pour envoyer le bulletin' }),
      message: z
        .union([trimmed(1000, 'Message'), z.literal('')])
        .optional()
        .transform((v) => (v ? v : undefined)),
      /** Honeypot: hidden from people, filled by bots. */
      website: z.string().max(0, 'Champ réservé').optional(),
    })
    .superRefine((data, ctx) => {
      if (data.jerseys > 1 + data.family.length) {
        ctx.addIssue({ code: 'custom', path: ['jerseys'], message: 'Un maillot par membre au maximum' });
      }
      for (const q of config.questions) {
        const value = data.answers[q.id];
        if (q.type === 'checkbox') {
          if (q.required && value !== true) {
            ctx.addIssue({ code: 'custom', path: ['answers', q.id], message: `« ${q.label} » : à cocher` });
          }
          continue;
        }
        const str = typeof value === 'string' ? value : '';
        if (q.required && !str) {
          ctx.addIssue({ code: 'custom', path: ['answers', q.id], message: `« ${q.label} » : réponse requise` });
        }
        if (q.type === 'select' && str && !(q.options ?? []).includes(str)) {
          ctx.addIssue({ code: 'custom', path: ['answers', q.id], message: `« ${q.label} » : choix invalide` });
        }
      }
      const people = [data.applicant.birthDate, ...data.family.map((m) => m.birthDate)];
      if (needsParentalConsent(people, config.minorAge, today) && !data.parentalConsent) {
        ctx.addIssue({
          code: 'custom',
          path: ['parentalConsent'],
          message: `Un parent doit autoriser l’affiliation des moins de ${config.minorAge} ans`,
        });
      }
    });
}

/** True when one of the birth dates is a minor's on `today`. */
export function needsParentalConsent(
  birthDates: ReadonlyArray<string | undefined>,
  minorAge: number,
  today: Date = new Date()
): boolean {
  return birthDates.some((d) => {
    const age = ageOn(d, today);
    return age !== null && age < minorAge;
  });
}

export interface ParsedAffiliationRequest {
  applicant: AffiliationApplicant;
  family: AffiliationFamilyMember[];
  jerseys: number;
  answers: Record<string, string | boolean>;
  parentalConsent: boolean;
  message?: string;
}

/** Drops undefined keys, which RTDB refuses. */
export function cleanAffiliationPayload<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
