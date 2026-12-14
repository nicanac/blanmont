/**
 * Yearly affiliation bulletin (« Bulletin d'affiliation »): the form the admins set up on
 * /admin/affiliations/formulaire, the requests sent from /affiliation and their review.
 * Spec: docs/affiliation.md.
 */

/** Fields of the main applicant the admin can show, hide, require and rename. Name and e-mail are always asked. */
export const AFFILIATION_FIELD_KEYS = [
  'civility',
  'address',
  'province',
  'birthDate',
  'profession',
  'phone',
  'mobile',
  'emergencyPhone',
  'disciplines',
  'membershipType',
  'ffbcNumber',
] as const;
export type AffiliationFieldKey = (typeof AFFILIATION_FIELD_KEYS)[number];

/** Fields asked for every other family member (name always asked). */
export const AFFILIATION_FAMILY_FIELD_KEYS = ['birthDate', 'profession', 'email', 'disciplines'] as const;
export type AffiliationFamilyFieldKey = (typeof AFFILIATION_FAMILY_FIELD_KEYS)[number];

export interface AffiliationFieldSetting {
  enabled: boolean;
  required: boolean;
  label: string;
  hint?: string;
}

export type AffiliationTariffKind = 'single' | 'youth' | 'supporter' | 'family';

export interface AffiliationTariff {
  enabled: boolean;
  label: string;
  description: string;
  /** Euros. For the family tariff: the base for the first member. */
  amount: number;
  /** Family only: euros added for each member after the first. */
  perExtraMember?: number;
}

export type AffiliationQuestionType = 'text' | 'checkbox' | 'select';

/** A question the admin adds to the bulletin (« Comment avez-vous connu le club ? »). */
export interface AffiliationQuestion {
  id: string;
  label: string;
  type: AffiliationQuestionType;
  required: boolean;
  hint?: string;
  /** Select only. */
  options?: string[];
}

export interface AffiliationConfig {
  /** Year the bulletin covers (« Bulletin d'affiliation 2027 »). */
  season: number;
  /** Closed: the public page says so and the API refuses requests. */
  open: boolean;
  title: string;
  intro: string;
  fields: Record<AffiliationFieldKey, AffiliationFieldSetting>;
  familyFields: Record<AffiliationFamilyFieldKey, AffiliationFieldSetting>;
  /** Most people on one bulletin, the applicant included (the paper form has 4). */
  maxPeople: number;
  /** A member strictly under this age on 31 December of the season gets the youth tariff. */
  youthAge: number;
  /** A member under this age needs a parent's consent. */
  minorAge: number;
  tariffs: Record<AffiliationTariffKind, AffiliationTariff>;
  jersey: { enabled: boolean; label: string; price: number; note: string };
  payment: { beneficiary: string; iban: string; note: string };
  /** Text the applicant must accept before sending. */
  consentText: string;
  questions: AffiliationQuestion[];
  updatedAt?: string;
  updatedBy?: string;
}

export type AffiliationDiscipline = 'route' | 'vtt';
export type AffiliationMembershipType = 'member' | 'supporter';
export type AffiliationCivility = 'madame' | 'mademoiselle' | 'monsieur';

export interface AffiliationApplicant {
  civility?: AffiliationCivility;
  firstName: string;
  lastName: string;
  email: string;
  street?: string;
  box?: string;
  postalCode?: string;
  city?: string;
  province?: string;
  birthDate?: string;
  profession?: string;
  phone?: string;
  mobile?: string;
  emergencyPhone?: string;
  disciplines?: AffiliationDiscipline[];
  membershipType?: AffiliationMembershipType;
  ffbcNumber?: string;
}

export interface AffiliationFamilyMember {
  firstName: string;
  lastName: string;
  birthDate?: string;
  profession?: string;
  email?: string;
  disciplines?: AffiliationDiscipline[];
}

export interface AffiliationQuoteLine {
  label: string;
  /** Cents. */
  amount: number;
}

export interface AffiliationQuote {
  tariff: AffiliationTariffKind;
  lines: AffiliationQuoteLine[];
  /** Cents. */
  total: number;
}

/**
 * new: to review · confirmed: total confirmed by the treasurer, waiting for the transfer ·
 * paid · converted: member records created · rejected.
 */
export type AffiliationRequestStatus = 'new' | 'confirmed' | 'paid' | 'converted' | 'rejected';

export interface AffiliationRequest {
  id: string;
  season: number;
  status: AffiliationRequestStatus;
  applicant: AffiliationApplicant;
  family: AffiliationFamilyMember[];
  jerseys: number;
  /** Answers to the admin's extra questions, by question id. */
  answers?: Record<string, string | boolean>;
  /** Label of each question when the request was sent, so a renamed or deleted question still reads. */
  questionLabels?: Record<string, string>;
  /** Estimate shown to the applicant when sending. */
  quote: AffiliationQuote;
  /** Cents, set by the treasurer. */
  confirmedTotal?: number;
  parentalConsent?: boolean;
  message?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt?: string;
  paidAt?: string;
  convertedAt?: string;
  /** Member created for each person of the bulletin: key `p0` is the applicant, `p1`… the family. */
  convertedMembers?: Record<string, string>;
}
