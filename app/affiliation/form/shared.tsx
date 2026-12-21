'use client';

import React from 'react';
import { CheckIcon } from '@heroicons/react/24/outline';
import { fieldClass, labelClass } from '@/app/components/ui/Field';
import { StepperFieldError } from '@/app/components/ui/FormStepper';
import { cn } from '@/app/utils/cn';
import { DISCIPLINE_LABELS } from '@/app/lib/affiliation/status';
import type {
  AffiliationCivility,
  AffiliationDiscipline,
  AffiliationFieldSetting,
  AffiliationMembershipType,
} from '@/app/types/affiliation';

export const BELGIAN_PROVINCES = [
  'Brabant wallon',
  'Bruxelles-Capitale',
  'Hainaut',
  'Liège',
  'Luxembourg',
  'Namur',
  'Brabant flamand',
  'Anvers',
  'Limbourg',
  'Flandre orientale',
  'Flandre occidentale',
];

/** Error cue on blur/submit (:user-invalid) or active Zod step validation (aria-invalid=true). */
export const FIELD = cn(
  fieldClass,
  'user-invalid:border-brand-strong user-invalid:bg-brand-tint/40 aria-[invalid=true]:border-brand-strong aria-[invalid=true]:bg-brand-tint/40'
);
export const CHOICE = 'size-4 shrink-0 accent-brand';
export const HINT = 'mt-1.5 text-xs text-ink-3 dark:text-snow-3';
export const CHOICE_FOCUS =
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand';
export const PILL = cn(
  'flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2.5 text-center text-xs font-semibold transition-colors',
  CHOICE_FOCUS
);
export const PILL_IDLE =
  'border-line bg-paper text-ink-2 hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2';
/** Selected option: the ink pill-active pair, never red (one red action per view). */
export const PILL_SELECTED =
  'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night';
export const CARD_CHOICE = cn(
  'flex min-h-[44px] cursor-pointer flex-col rounded-md border p-3.5 text-left transition-all',
  CHOICE_FOCUS
);
export const CARD_IDLE =
  'border-line bg-paper text-ink-3 hover:border-ink/30 dark:border-night-line dark:bg-night-2 dark:text-snow-3 dark:hover:border-white/30';
export const CARD_SELECTED =
  'border-ink bg-white text-ink ring-1 ring-ink dark:border-snow dark:bg-night-2 dark:text-snow dark:ring-snow';

export type StepId = 'applicant' | 'practice' | 'family' | 'options' | 'review';
export type TransitionDirection = 'fwd' | 'bwd' | 'fade';

export interface Applicant {
  civility: AffiliationCivility | '';
  firstName: string;
  lastName: string;
  email: string;
  street: string;
  box: string;
  postalCode: string;
  city: string;
  province: string;
  birthDate: string;
  profession: string;
  phone: string;
  mobile: string;
  emergencyPhone: string;
  disciplines: AffiliationDiscipline[];
  membershipType: AffiliationMembershipType;
  ffbcNumber: string;
}

export interface FamilyMember {
  /** Stable React key: members are added and removed. */
  uid: number;
  firstName: string;
  lastName: string;
  birthDate: string;
  profession: string;
  email: string;
  disciplines: AffiliationDiscipline[];
}

export const EMPTY_APPLICANT: Applicant = {
  civility: '',
  firstName: '',
  lastName: '',
  email: '',
  street: '',
  box: '',
  postalCode: '',
  city: '',
  province: '',
  birthDate: '',
  profession: '',
  phone: '',
  mobile: '',
  emergencyPhone: '',
  disciplines: [],
  membershipType: 'member',
  ffbcNumber: '',
};

const PRACTICE_APPLICANT_FIELDS = new Set(['disciplines', 'membershipType', 'ffbcNumber']);
const OPTIONS_ROOT_FIELDS = new Set([
  'jerseys',
  'answers',
  'parentalConsent',
  'consent',
  'message',
  'website',
]);

/** Maps a Zod error path back to the control id in the DOM. */
export function idForPath(path: ReadonlyArray<PropertyKey>): string {
  const [head, ...rest] = path.map(String);
  if (head === 'applicant') return `aff-applicant-${rest[0]}`;
  if (head === 'family') return `aff-family-${rest[0]}-${rest[1] ?? 'firstName'}`;
  if (head === 'answers') return `aff-q-${rest[0]}`;
  return `aff-${head}`;
}

/** Picks the error control that appears earliest in DOM order so focus always lands at the top of the step. */
export function firstIdInDomOrder(ids: ReadonlyArray<string>): string | null {
  let firstId: string | null = null;
  let firstEl: HTMLElement | null = null;
  for (const id of ids) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (!firstEl || (firstEl.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING)) {
      firstId = id;
      firstEl = el;
    }
  }
  return firstId ?? ids[0] ?? null;
}

/** Routes a Zod issue path to the owning step so per-step and review validation target the right pane. */
export function stepIdForIssuePath(path: ReadonlyArray<PropertyKey>, hasPractice: boolean): StepId {
  const head = String(path[0] ?? '');
  const field = String(path[1] ?? '');
  if (head === 'applicant') {
    return hasPractice && PRACTICE_APPLICANT_FIELDS.has(field) ? 'practice' : 'applicant';
  }
  if (head === 'family') return 'family';
  if (OPTIONS_ROOT_FIELDS.has(head)) return 'options';
  return 'applicant';
}

export function formatAddressSummary(a: Applicant): string {
  const streetLine = [a.street.trim(), a.box.trim() ? `bte ${a.box.trim()}` : '']
    .filter(Boolean)
    .join(' ');
  const cityLine = [a.postalCode.trim(), a.city.trim()].filter(Boolean).join(' ');
  return [streetLine, cityLine].filter(Boolean).join(', ');
}

export function formatDisciplines(list: ReadonlyArray<AffiliationDiscipline>): string {
  return list.length ? list.map((d) => DISCIPLINE_LABELS[d]).join(', ') : '';
}

export function FieldLabel({
  htmlFor,
  setting,
  children,
}: {
  htmlFor: string;
  setting?: Pick<AffiliationFieldSetting, 'required'>;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <label
      htmlFor={htmlFor}
      className={cn(labelClass, 'flex flex-wrap items-baseline gap-x-2 gap-y-0.5')}
    >
      <span>
        {children}
        {setting?.required !== false && <span aria-hidden="true"> *</span>}
      </span>
      {setting?.required === false && (
        <span className="font-normal normal-case tracking-normal text-ink-3 dark:text-snow-3">
          Facultatif
        </span>
      )}
    </label>
  );
}

export function ApplicantTextField({
  fieldKey,
  setting,
  value,
  error,
  onChange,
  inputProps = {},
  labelOverride,
}: {
  fieldKey: keyof Applicant;
  setting: AffiliationFieldSetting;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  inputProps?: React.InputHTMLAttributes<HTMLInputElement>;
  labelOverride?: string;
}): React.ReactElement | null {
  if (!setting.enabled) return null;
  const id = `aff-applicant-${fieldKey}`;
  const describedBy = [setting.hint ? `${id}-hint` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ');
  return (
    <div>
      <FieldLabel htmlFor={id} setting={setting}>
        {labelOverride ?? setting.label}
      </FieldLabel>
      <input
        id={id}
        name={`applicant.${fieldKey}`}
        className={FIELD}
        required={setting.required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error ? 'true' : 'false'}
        aria-describedby={describedBy || undefined}
        {...inputProps}
      />
      {setting.hint && (
        <p id={`${id}-hint`} className={HINT}>
          {setting.hint}
        </p>
      )}
      <StepperFieldError id={`${id}-error`} message={error} />
    </div>
  );
}

export function DisciplinesInput({
  id,
  setting,
  value,
  error,
  onChange,
}: {
  id: string;
  setting: AffiliationFieldSetting;
  value: AffiliationDiscipline[];
  error?: string;
  onChange: (next: AffiliationDiscipline[]) => void;
}): React.ReactElement {
  const describedBy = [setting.hint ? `${id}-hint` : '', error ? `${id}-error` : '']
    .filter(Boolean)
    .join(' ');
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      aria-invalid={error ? 'true' : 'false'}
      aria-describedby={describedBy || undefined}
      className="focus:outline-none"
    >
      <legend className={cn(labelClass, 'flex flex-wrap items-baseline gap-x-2 gap-y-0.5')}>
        <span>
          {setting.label}
          {setting.required && <span aria-hidden="true"> *</span>}
        </span>
        {!setting.required && (
          <span className="font-normal normal-case tracking-normal text-ink-3 dark:text-snow-3">
            Facultatif
          </span>
        )}
      </legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(Object.keys(DISCIPLINE_LABELS) as AffiliationDiscipline[]).map((d) => {
          const checked = value.includes(d);
          return (
            <label key={d} className={cn(PILL, checked ? PILL_SELECTED : PILL_IDLE)}>
              <input
                type="checkbox"
                className="sr-only"
                checked={checked}
                onChange={(e) =>
                  onChange(e.target.checked ? [...value, d] : value.filter((x) => x !== d))
                }
              />
              {checked && <CheckIcon className="size-3.5 shrink-0 stroke-[2.5]" aria-hidden="true" />}
              <span>{DISCIPLINE_LABELS[d]}</span>
            </label>
          );
        })}
      </div>
      {setting.hint && (
        <p id={`${id}-hint`} className={HINT}>
          {setting.hint}
        </p>
      )}
      <StepperFieldError id={`${id}-error`} message={error} />
    </fieldset>
  );
}
