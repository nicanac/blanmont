'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  CheckIcon,
  MinusIcon,
  PaperAirplaneIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { fieldClass, labelClass } from '@/app/components/ui/Field';
import { Button } from '@/app/components/ui/Button';
import { Select } from '@/app/components/ui/Select';
import {
  StepperFieldError,
  StepperNav,
  StepperProgress,
  StepperReviewSection,
  type StepperReviewItem,
  type StepperStepMeta,
} from '@/app/components/ui/FormStepper';
import { cn } from '@/app/utils/cn';
import { formatIban } from '@/app/lib/affiliation/config';
import { formatEuros, quoteAffiliation, toCents } from '@/app/lib/affiliation/pricing';
import { buildAffiliationRequestSchema, needsParentalConsent } from '@/app/lib/affiliation/request-schema';
import { CIVILITY_LABELS, DISCIPLINE_LABELS } from '@/app/lib/affiliation/status';
import type {
  AffiliationCivility,
  AffiliationConfig,
  AffiliationDiscipline,
  AffiliationFieldSetting,
  AffiliationMembershipType,
  AffiliationQuote,
} from '@/app/types/affiliation';
import { getBrusselsTodayIso } from '@/app/utils/date';

const BELGIAN_PROVINCES = [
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
const FIELD = cn(
  fieldClass,
  'user-invalid:border-brand-strong user-invalid:bg-brand-tint/40 aria-[invalid=true]:border-brand-strong aria-[invalid=true]:bg-brand-tint/40'
);
const CHOICE = 'size-4 shrink-0 accent-brand';
const HINT = 'mt-1.5 text-xs text-ink-3 dark:text-snow-3';
const CHOICE_FOCUS =
  'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand';
const PILL = cn(
  'flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-md border px-3 py-2.5 text-center text-xs font-semibold transition-colors',
  CHOICE_FOCUS
);
const PILL_IDLE =
  'border-line bg-paper text-ink-2 hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2';
/** Selected option: the ink pill-active pair, never red (one red action per view). */
const PILL_SELECTED = 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night';
const CARD_CHOICE = cn(
  'flex min-h-[44px] cursor-pointer flex-col rounded-md border p-3.5 text-left transition-all',
  CHOICE_FOCUS
);
const CARD_IDLE =
  'border-line bg-paper text-ink-3 hover:border-ink/30 dark:border-night-line dark:bg-night-2 dark:text-snow-3 dark:hover:border-white/30';
const CARD_SELECTED =
  'border-ink bg-white text-ink ring-1 ring-ink dark:border-snow dark:bg-night-2 dark:text-snow dark:ring-snow';

type StepId = 'applicant' | 'practice' | 'family' | 'options' | 'review';
type TransitionDirection = 'fwd' | 'bwd' | 'fade';

interface Applicant {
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

interface FamilyMember {
  /** Stable React key: members are added and removed. */
  uid: number;
  firstName: string;
  lastName: string;
  birthDate: string;
  profession: string;
  email: string;
  disciplines: AffiliationDiscipline[];
}

const EMPTY_APPLICANT: Applicant = {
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
function idForPath(path: ReadonlyArray<PropertyKey>): string {
  const [head, ...rest] = path.map(String);
  if (head === 'applicant') return `aff-applicant-${rest[0]}`;
  if (head === 'family') return `aff-family-${rest[0]}-${rest[1] ?? 'firstName'}`;
  if (head === 'answers') return `aff-q-${rest[0]}`;
  return `aff-${head}`;
}

/** Picks the error control that appears earliest in DOM order so focus always lands at the top of the step. */
function firstIdInDomOrder(ids: ReadonlyArray<string>): string | null {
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

function Label({
  htmlFor,
  setting,
  children,
}: {
  htmlFor: string;
  setting?: Pick<AffiliationFieldSetting, 'required'>;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <label htmlFor={htmlFor} className={cn(labelClass, 'flex flex-wrap items-baseline gap-x-2 gap-y-0.5')}>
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

function DisciplinesInput({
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

function formatAddressSummary(a: Applicant): string {
  const streetLine = [a.street.trim(), a.box.trim() ? `bte ${a.box.trim()}` : '']
    .filter(Boolean)
    .join(' ');
  const cityLine = [a.postalCode.trim(), a.city.trim()].filter(Boolean).join(' ');
  return [streetLine, cityLine].filter(Boolean).join(', ');
}

function formatDisciplines(list: ReadonlyArray<AffiliationDiscipline>): string {
  return list.length ? list.map((d) => DISCIPLINE_LABELS[d]).join(', ') : '';
}

export default function AffiliationForm({ config }: { config: AffiliationConfig }): React.ReactElement {
  const f = config.fields;
  const ff = config.familyFields;

  const [applicant, setApplicant] = useState<Applicant>(EMPTY_APPLICANT);
  const [family, setFamily] = useState<FamilyMember[]>([]);
  const [jerseys, setJerseys] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [parentalConsent, setParentalConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [nextUid, setNextUid] = useState(1);

  const [stepIndex, setStepIndex] = useState(0);
  const [direction, setDirection] = useState<TransitionDirection>('fade');
  const [returnToReview, setReturnToReview] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<{ quote: AffiliationQuote } | null>(null);

  const stepHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const doneHeadingRef = useRef<HTMLHeadingElement | null>(null);
  const didMountRef = useRef(false);

  const showPractice = f.disciplines.enabled || f.membershipType.enabled || f.ffbcNumber.enabled;
  const showFamily = config.maxPeople > 1;

  const steps = useMemo<StepperStepMeta[]>(() => {
    const list: StepperStepMeta[] = [
      {
        id: 'applicant',
        shortLabel: 'Affilié',
        title: 'Affilié principal',
        description: 'Vos coordonnées pour le registre du club et l’assurance FFBC.',
      },
    ];
    if (showPractice) {
      list.push({
        id: 'practice',
        shortLabel: 'Pratique',
        title: 'Pratique et affiliation',
        description: 'Choisissez vos disciplines et votre formule d’adhésion.',
      });
    }
    if (showFamily) {
      list.push({
        id: 'family',
        shortLabel: 'Famille',
        title: 'Membres de la famille',
        description: `Un seul bulletin pour toute la famille, jusqu’à ${config.maxPeople} personnes. Au-delà, remplissez un deuxième bulletin.`,
      });
    }
    list.push({
      id: 'options',
      shortLabel: 'Options',
      title: 'Options et accord',
      description: 'Maillot du club, questions complémentaires et validation.',
    });
    list.push({
      id: 'review',
      shortLabel: 'Vérification',
      title: 'Vérifiez vos réponses',
      description: 'Relisez votre bulletin avant de l’envoyer au secrétariat.',
    });
    return list;
  }, [showPractice, showFamily, config.maxPeople]);

  const safeStepIndex = Math.min(stepIndex, steps.length - 1);
  const currentStep = steps[safeStepIndex];

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    if (!sent) {
      stepHeadingRef.current?.focus({ preventScroll: false });
    }
  }, [safeStepIndex, sent]);

  useEffect(() => {
    if (sent) {
      doneHeadingRef.current?.focus({ preventScroll: false });
    }
  }, [sent]);

  const clearError = (id: string): void => {
    setFieldErrors((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  };

  const set = <K extends keyof Applicant>(key: K, value: Applicant[K]): void => {
    setApplicant((a) => ({ ...a, [key]: value }));
    clearError(`aff-applicant-${key}`);
  };

  const setMember = (uid: number, index: number, patch: Partial<FamilyMember>): void => {
    setFamily((list) => list.map((m) => (m.uid === uid ? { ...m, ...patch } : m)));
    for (const key of Object.keys(patch)) {
      clearError(`aff-family-${index}-${key}`);
    }
  };

  const people = 1 + family.length;
  const quote = useMemo(
    () => quoteAffiliation(config, { applicant, family, jerseys }),
    [config, applicant, family, jerseys]
  );
  const minors = needsParentalConsent(
    [applicant.birthDate, ...family.map((m) => m.birthDate)],
    config.minorAge
  );
  const isSupporter = f.membershipType.enabled && applicant.membershipType === 'supporter';

  const payload = (): Record<string, unknown> => ({
    applicant,
    family: family.map(({ uid: _uid, ...m }) => m),
    jerseys: Math.min(jerseys, people),
    answers,
    parentalConsent: minors && parentalConsent,
    consent,
    message,
    website,
  });

  const validateStep = (targetStepId: StepId): boolean => {
    const check = buildAffiliationRequestSchema(config).safeParse(payload());
    if (check.success) {
      setFieldErrors({});
      setAnnouncement('');
      return true;
    }

    const errors: Record<string, string> = {};
    for (const issue of check.error.issues) {
      if (stepIdForIssuePath(issue.path, showPractice) !== targetStepId) continue;
      const id = idForPath(issue.path);
      if (!(id in errors)) {
        errors[id] = issue.message;
      }
    }

    const firstId = firstIdInDomOrder(Object.keys(errors));
    if (!firstId) {
      setFieldErrors({});
      setAnnouncement('');
      return true;
    }

    setFieldErrors(errors);
    const count = Object.keys(errors).length;
    setAnnouncement(`${count} erreur${count > 1 ? 's' : ''} à corriger : ${errors[firstId]}`);
    document.getElementById(firstId)?.focus();
    return false;
  };

  const handleBack = (): void => {
    setReturnToReview(false);
    setDirection('bwd');
    setFieldErrors({});
    setSubmitError(null);
    setAnnouncement('');
    setStepIndex((i) => Math.max(0, i - 1));
  };

  const handleEditFromReview = (targetId: StepId): void => {
    const idx = steps.findIndex((s) => s.id === targetId);
    if (idx < 0) return;
    setReturnToReview(true);
    setDirection('bwd');
    setFieldErrors({});
    setSubmitError(null);
    setAnnouncement('');
    setStepIndex(idx);
  };

  const handleReset = (): void => {
    setApplicant(EMPTY_APPLICANT);
    setFamily([]);
    setJerseys(0);
    setAnswers({});
    setMessage('');
    setConsent(false);
    setParentalConsent(false);
    setWebsite('');
    setFieldErrors({});
    setSubmitError(null);
    setAnnouncement('');
    setReturnToReview(false);
    setDirection('fade');
    setStepIndex(0);
    setSent(null);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLFormElement>): void => {
    if (event.nativeEvent.isComposing && event.key === 'Enter') {
      event.preventDefault();
    }
  };

  const handleFormSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setSubmitError(null);

    if (currentStep.id !== 'review') {
      if (!validateStep(currentStep.id as StepId)) return;
      setDirection('fwd');
      if (returnToReview) {
        setStepIndex(steps.length - 1);
        setReturnToReview(false);
      } else {
        setStepIndex((i) => Math.min(steps.length - 1, i + 1));
      }
      return;
    }

    const body = payload();
    const check = buildAffiliationRequestSchema(config).safeParse(body);
    if (!check.success) {
      const firstIssue = check.error.issues[0];
      const targetStepId = stepIdForIssuePath(firstIssue.path, showPractice);
      const targetIdx = steps.findIndex((s) => s.id === targetStepId);
      const errors: Record<string, string> = {};
      for (const issue of check.error.issues) {
        if (stepIdForIssuePath(issue.path, showPractice) !== targetStepId) continue;
        const id = idForPath(issue.path);
        if (!(id in errors)) errors[id] = issue.message;
      }
      const firstId = idForPath(firstIssue.path);
      setFieldErrors(errors);
      setReturnToReview(false);
      setDirection('bwd');
      setStepIndex(targetIdx >= 0 ? targetIdx : 0);
      setAnnouncement(firstIssue.message);
      requestAnimationFrame(() => document.getElementById(firstId)?.focus());
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/affiliation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; quote?: AffiliationQuote };
      if (!res.ok || !data.quote) throw new Error(data.error || 'Envoi impossible. Réessayez dans un instant.');
      setSent({ quote: data.quote });
      document.getElementById('bulletin')?.scrollIntoView?.({ block: 'start' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Envoi impossible. Réessayez dans un instant.';
      setSubmitError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (sent) {
    const reference = `Affiliation ${config.season} ${applicant.firstName} ${applicant.lastName}`.trim();
    return (
      <div
        role="status"
        className="stepper-pane-fade mt-10 space-y-6 rounded-lg border border-line bg-white p-8 text-center shadow-xs sm:p-10 dark:border-night-line dark:bg-night-2"
      >
        <div className="stepper-ok-pop mx-auto flex size-16 items-center justify-center rounded-full border border-vert/25 bg-vert/10 text-vert">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="size-8"
            aria-hidden="true"
          >
            <path
              d="M5 13l4 4L19 7"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="stepper-check-draw"
            />
          </svg>
        </div>
        <div className="mx-auto max-w-md space-y-2">
          <h3
            ref={doneHeadingRef}
            tabIndex={-1}
            className="text-2xl font-extrabold tracking-tight text-ink focus:outline-none dark:text-white"
          >
            Bulletin bien reçu
          </h3>
          <p className="text-sm leading-relaxed text-ink-3 dark:text-snow-3">
            Merci <strong className="text-ink dark:text-white">{applicant.firstName}</strong>. Le trésorier vérifie votre bulletin
            et vous confirme le total par e-mail à <strong className="text-ink dark:text-white">{applicant.email}</strong>.
            Attendez sa confirmation avant de payer.
          </p>
        </div>
        <dl className="mx-auto max-w-lg divide-y divide-line rounded-md border border-line bg-paper px-5 text-left text-sm dark:divide-night-line dark:border-night-line dark:bg-night">
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-ink-2 dark:text-snow-2">Total estimé</dt>
            <dd className="font-bold tabular-nums text-ink dark:text-snow">{formatEuros(sent.quote.total)}</dd>
          </div>
          {config.payment.iban && (
            <div className="flex justify-between gap-4 py-2.5">
              <dt className="text-ink-2 dark:text-snow-2">Compte {config.payment.beneficiary}</dt>
              <dd className="whitespace-nowrap tabular-nums text-ink dark:text-snow">{formatIban(config.payment.iban)}</dd>
            </div>
          )}
          <div className="flex justify-between gap-4 py-2.5">
            <dt className="text-ink-2 dark:text-snow-2">Communication</dt>
            <dd className="text-right text-ink dark:text-snow">{reference}</dd>
          </div>
        </dl>
        {config.payment.note && <p className="mx-auto max-w-lg text-xs text-ink-3 dark:text-snow-3">{config.payment.note}</p>}
        <div>
          <Button type="button" variant="outline" onClick={handleReset}>
            Envoyer un autre bulletin
          </Button>
        </div>
      </div>
    );
  }

  const text = (
    key: keyof Applicant,
    setting: AffiliationFieldSetting,
    props: React.InputHTMLAttributes<HTMLInputElement> = {},
    labelOverride?: string
  ): React.ReactNode => {
    if (!setting.enabled) return null;
    const id = `aff-applicant-${key}`;
    const err = fieldErrors[id];
    const describedBy = [setting.hint ? `${id}-hint` : '', err ? `${id}-error` : '']
      .filter(Boolean)
      .join(' ');
    return (
      <div>
        <Label htmlFor={id} setting={setting}>
          {labelOverride ?? setting.label}
        </Label>
        <input
          id={id}
          name={`applicant.${key}`}
          className={FIELD}
          required={setting.required}
          value={applicant[key] as string}
          onChange={(e) => set(key, e.target.value as never)}
          aria-invalid={err ? 'true' : 'false'}
          aria-describedby={describedBy || undefined}
          {...props}
        />
        {setting.hint && (
          <p id={`${id}-hint`} className={HINT}>
            {setting.hint}
          </p>
        )}
        <StepperFieldError id={`${id}-error`} message={err} />
      </div>
    );
  };

  const paneAnimationClass =
    direction === 'fwd' ? 'stepper-pane-fwd' : direction === 'bwd' ? 'stepper-pane-bwd' : 'stepper-pane-fade';

  const primaryLabel =
    currentStep.id === 'review'
      ? submitting
        ? 'Envoi en cours…'
        : `Envoyer mon bulletin ${config.season}`
      : returnToReview
        ? 'Retour à la vérification'
        : 'Continuer';

  const primaryRightIcon =
    currentStep.id === 'review'
      ? PaperAirplaneIcon
      : returnToReview
        ? undefined
        : ArrowRightIcon;

  const applicantReviewItems: StepperReviewItem[] = [
    ...(f.civility.enabled
      ? [{ label: f.civility.label, value: applicant.civility ? CIVILITY_LABELS[applicant.civility] : '' }]
      : []),
    { label: 'Nom et prénom', value: `${applicant.firstName} ${applicant.lastName}`.trim() },
    { label: 'E-mail', value: applicant.email },
    ...(f.birthDate.enabled ? [{ label: f.birthDate.label, value: applicant.birthDate }] : []),
    ...(f.address.enabled ? [{ label: f.address.label, value: formatAddressSummary(applicant) }] : []),
    ...(f.province.enabled ? [{ label: f.province.label, value: applicant.province }] : []),
    ...(f.profession.enabled ? [{ label: f.profession.label, value: applicant.profession }] : []),
    ...(f.mobile.enabled ? [{ label: f.mobile.label, value: applicant.mobile }] : []),
    ...(f.phone.enabled ? [{ label: f.phone.label, value: applicant.phone }] : []),
    ...(f.emergencyPhone.enabled ? [{ label: f.emergencyPhone.label, value: applicant.emergencyPhone }] : []),
  ];

  const practiceReviewItems: StepperReviewItem[] = [
    ...(f.disciplines.enabled
      ? [{ label: f.disciplines.label, value: formatDisciplines(applicant.disciplines) }]
      : []),
    ...(f.membershipType.enabled
      ? [
          {
            label: f.membershipType.label,
            value: applicant.membershipType === 'supporter' ? 'Membre sympathisant' : 'Membre',
          },
        ]
      : []),
    ...(f.ffbcNumber.enabled ? [{ label: f.ffbcNumber.label, value: applicant.ffbcNumber }] : []),
  ];

  const familyReviewItems: StepperReviewItem[] =
    family.length === 0
      ? [{ label: 'Foyer', value: 'Aucun autre membre' }]
      : family.map((m, idx) => {
          const details = [
            `${m.firstName} ${m.lastName}`.trim(),
            ff.birthDate.enabled && m.birthDate ? m.birthDate : '',
            ff.email.enabled && m.email ? m.email : '',
            ff.disciplines.enabled ? formatDisciplines(m.disciplines) : '',
          ]
            .filter(Boolean)
            .join(' · ');
          return { label: `Membre ${idx + 2}`, value: details };
        });

  const optionsReviewItems: StepperReviewItem[] = [
    ...(config.jersey.enabled
      ? [
          {
            label: config.jersey.label,
            value:
              jerseys > 0
                ? `${jerseys} × ${formatEuros(toCents(config.jersey.price))}`
                : 'Aucun',
          },
        ]
      : []),
    ...config.questions.map((q) => {
      const val = answers[q.id];
      if (q.type === 'checkbox') {
        return { label: q.label, value: val === true ? 'Oui' : 'Non' };
      }
      return { label: q.label, value: typeof val === 'string' ? val : '' };
    }),
    { label: 'Mot pour le secrétariat', value: message },
    ...(minors ? [{ label: 'Autorisation parentale', value: parentalConsent ? 'Oui' : 'Non' }] : []),
    { label: 'Accord', value: consent ? 'Oui' : 'Non' },
  ];

  return (
    <form
      noValidate
      onSubmit={handleFormSubmit}
      onKeyDown={handleKeyDown}
      aria-labelledby="bulletin-title"
      className="space-y-8 rounded-lg border border-line bg-white p-6 shadow-xs sm:p-10 dark:border-night-line dark:bg-night-2"
    >
      <div className="space-y-1.5 border-b border-line pb-6 dark:border-night-line">
        <h2 id="bulletin-title" className="text-xl font-bold tracking-tight text-ink sm:text-2xl dark:text-white">
          Votre bulletin d’affiliation {config.season}
        </h2>
        <p className="text-xs text-ink-3 sm:text-sm dark:text-snow-3">
          Saison {config.season} &bull; Assurance FFBC comprise &bull; Total confirmé par le trésorier avant paiement
        </p>
      </div>

      <div className="sr-only" aria-live="polite">
        {announcement}
      </div>

      {/* Honeypot: off screen and out of the tab order; people never fill it. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="aff-website">Site web</label>
        <input
          id="aff-website"
          name="website"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:gap-12">
        <div className="stepper-shell min-w-0 lg:col-start-1">
          <StepperProgress steps={steps} currentIndex={safeStepIndex} />

          <div key={currentStep.id} className={paneAnimationClass}>
            <div className="mb-6 space-y-1">
              <h3
                ref={stepHeadingRef}
                tabIndex={-1}
                className="font-semiwide text-lg font-extrabold uppercase tracking-tight text-ink focus:outline-none dark:text-white"
              >
                {currentStep.title}
              </h3>
              {currentStep.description && (
                <p className="text-sm text-ink-3 dark:text-snow-3">{currentStep.description}</p>
              )}
            </div>

            {currentStep.id === 'applicant' && (
              <div className="space-y-4">
                {f.civility.enabled && (
                  <fieldset
                    id="aff-applicant-civility"
                    tabIndex={-1}
                    aria-invalid={fieldErrors['aff-applicant-civility'] ? 'true' : 'false'}
                    aria-describedby={
                      fieldErrors['aff-applicant-civility'] ? 'aff-applicant-civility-error' : undefined
                    }
                    className="focus:outline-none"
                  >
                    <legend className={cn(labelClass, 'flex flex-wrap items-baseline gap-x-2 gap-y-0.5')}>
                      <span>
                        {f.civility.label}
                        {f.civility.required && <span aria-hidden="true"> *</span>}
                      </span>
                      {!f.civility.required && (
                        <span className="font-normal normal-case tracking-normal text-ink-3 dark:text-snow-3">
                          Facultatif
                        </span>
                      )}
                    </legend>
                    <div className="grid max-w-md grid-cols-3 gap-2">
                      {(Object.keys(CIVILITY_LABELS) as AffiliationCivility[]).map((c) => {
                        const selected = applicant.civility === c;
                        return (
                          <label key={c} className={cn(PILL, selected ? PILL_SELECTED : PILL_IDLE)}>
                            <input
                              type="radio"
                              name="civility"
                              className="sr-only"
                              required={f.civility.required}
                              checked={selected}
                              onChange={() => set('civility', c)}
                            />
                            <span>{CIVILITY_LABELS[c]}</span>
                          </label>
                        );
                      })}
                    </div>
                    <StepperFieldError
                      id="aff-applicant-civility-error"
                      message={fieldErrors['aff-applicant-civility']}
                    />
                  </fieldset>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {text('lastName', { enabled: true, required: true, label: 'Nom' }, { autoComplete: 'family-name', maxLength: 80, placeholder: 'ex. : Dupont', enterKeyHint: 'next' })}
                  {text('firstName', { enabled: true, required: true, label: 'Prénom' }, { autoComplete: 'given-name', maxLength: 80, placeholder: 'ex. : Jean', enterKeyHint: 'next' })}
                  {text('email', { enabled: true, required: true, label: 'E-mail' }, { type: 'email', autoComplete: 'email', autoCorrect: 'off', autoCapitalize: 'none', spellCheck: false, maxLength: 120, placeholder: 'ex. : jean.dupont@email.be', enterKeyHint: 'next' })}
                  {text('birthDate', f.birthDate, { type: 'date', autoComplete: 'bday', max: getBrusselsTodayIso() })}
                </div>

                {f.address.enabled && (
                  <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
                    {text('street', f.address, { autoComplete: 'address-line1', maxLength: 120, enterKeyHint: 'next' }, 'Rue et numéro')}
                    {text('box', { ...f.address, required: false, hint: undefined }, { autoComplete: 'address-line2', maxLength: 10, enterKeyHint: 'next' }, 'Boîte')}
                    <div className="grid gap-4 sm:col-span-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
                      {text('postalCode', { ...f.address, hint: undefined }, { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: 10, enterKeyHint: 'next' }, 'Code postal')}
                      {text('city', { ...f.address, hint: undefined }, { autoComplete: 'address-level2', maxLength: 80, enterKeyHint: 'next' }, 'Commune')}
                    </div>
                    {f.address.hint && <p className={cn(HINT, 'sm:col-span-2')}>{f.address.hint}</p>}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {f.province.enabled && (
                    <>
                      {text('province', f.province, { autoComplete: 'address-level1', list: 'aff-provinces', maxLength: 60, enterKeyHint: 'next' })}
                      <datalist id="aff-provinces">
                        {BELGIAN_PROVINCES.map((p) => (
                          <option key={p} value={p} />
                        ))}
                      </datalist>
                    </>
                  )}
                  {text('profession', f.profession, { autoComplete: 'organization-title', maxLength: 80, enterKeyHint: 'next' })}
                  {text('mobile', f.mobile, { type: 'tel', autoComplete: 'mobile tel', maxLength: 25, placeholder: 'ex. : +32 470 12 34 56', enterKeyHint: 'next' })}
                  {text('phone', f.phone, { type: 'tel', autoComplete: 'home tel', maxLength: 25, enterKeyHint: 'next' })}
                  {text('emergencyPhone', f.emergencyPhone, { type: 'tel', autoComplete: 'off', maxLength: 25, enterKeyHint: 'next' })}
                </div>
              </div>
            )}

            {currentStep.id === 'practice' && (
              <div className="space-y-6">
                {f.disciplines.enabled && (
                  <DisciplinesInput
                    id="aff-applicant-disciplines"
                    setting={f.disciplines}
                    value={applicant.disciplines}
                    error={fieldErrors['aff-applicant-disciplines']}
                    onChange={(next) => set('disciplines', next)}
                  />
                )}
                {f.membershipType.enabled && (
                  <fieldset
                    id="aff-applicant-membershipType"
                    tabIndex={-1}
                    aria-invalid={fieldErrors['aff-applicant-membershipType'] ? 'true' : 'false'}
                    aria-describedby={
                      fieldErrors['aff-applicant-membershipType']
                        ? 'aff-applicant-membershipType-error'
                        : undefined
                    }
                    className="focus:outline-none"
                  >
                    <legend className={labelClass}>
                      {f.membershipType.label} <span aria-hidden="true">*</span>
                    </legend>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {(
                        [
                          { value: 'member', label: 'Membre', hint: 'Assurance FFBC et avantages via le club' },
                          ...(config.tariffs.supporter.enabled
                            ? [
                                {
                                  value: 'supporter',
                                  label: 'Membre sympathisant',
                                  hint: `${formatEuros(toCents(config.tariffs.supporter.amount))}, affiliation FFBC personnelle`,
                                },
                              ]
                            : []),
                        ] as { value: AffiliationMembershipType; label: string; hint: string }[]
                      ).map((o) => {
                        const selected = applicant.membershipType === o.value;
                        return (
                          <label key={o.value} className={cn(CARD_CHOICE, selected ? CARD_SELECTED : CARD_IDLE)}>
                            <input
                              type="radio"
                              name="membershipType"
                              className="sr-only"
                              checked={selected}
                              onChange={() => set('membershipType', o.value)}
                            />
                            <span className="mb-1 flex items-center justify-between gap-2">
                              <span className="text-sm font-bold text-ink dark:text-white">{o.label}</span>
                              <span
                                aria-hidden="true"
                                className={cn(
                                  'flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                                  selected
                                    ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                                    : 'border-line-strong bg-white dark:border-night-line-strong dark:bg-night-3'
                                )}
                              >
                                {selected && <CheckIcon className="size-3 stroke-[2.5]" />}
                              </span>
                            </span>
                            <span className="text-xs text-ink-3 dark:text-snow-3">{o.hint}</span>
                          </label>
                        );
                      })}
                    </div>
                    {f.membershipType.hint && <p className={HINT}>{f.membershipType.hint}</p>}
                    <StepperFieldError
                      id="aff-applicant-membershipType-error"
                      message={fieldErrors['aff-applicant-membershipType']}
                    />
                  </fieldset>
                )}
                {f.ffbcNumber.enabled && (
                  <div className="max-w-sm">
                    {text(
                      'ffbcNumber',
                      { ...f.ffbcNumber, required: f.ffbcNumber.required || isSupporter },
                      { autoComplete: 'off', maxLength: 30, inputMode: 'numeric', enterKeyHint: 'next' }
                    )}
                  </div>
                )}
              </div>
            )}

            {currentStep.id === 'family' && (
              <div className="space-y-5">
                {family.length === 0 && (
                  <p className="rounded-md border border-dashed border-line bg-paper p-4 text-sm text-ink-2 dark:border-night-line dark:bg-night dark:text-snow-2">
                    Vous pouvez continuer directement si vous vous affiliez seul, ou ajouter les autres membres de votre foyer.
                  </p>
                )}
                {family.map((m, index) => {
                  const base = `aff-family-${index}`;
                  const lastNameId = `${base}-lastName`;
                  const firstNameId = `${base}-firstName`;
                  const birthDateId = `${base}-birthDate`;
                  const emailId = `${base}-email`;
                  const professionId = `${base}-profession`;

                  return (
                    <div key={m.uid} className="space-y-4 border-l-2 border-ink pl-4 dark:border-snow-2">
                      <div className="flex items-center justify-between gap-3">
                        <p className="font-narrow text-sm font-bold uppercase tracking-[0.08em] text-ink dark:text-snow">
                          Membre {index + 2}
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setFamily((list) => {
                              const next = list.filter((x) => x.uid !== m.uid);
                              setJerseys((j) => Math.min(j, 1 + next.length));
                              return next;
                            })
                          }
                        >
                          <TrashIcon className="size-4" aria-hidden="true" />
                          Retirer<span className="sr-only"> le membre {index + 2}</span>
                        </Button>
                      </div>
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <Label htmlFor={lastNameId}>Nom</Label>
                          <input
                            id={lastNameId}
                            name={`family[${index}].lastName`}
                            className={FIELD}
                            required
                            autoComplete="off"
                            maxLength={80}
                            value={m.lastName}
                            aria-invalid={fieldErrors[lastNameId] ? 'true' : 'false'}
                            aria-describedby={fieldErrors[lastNameId] ? `${lastNameId}-error` : undefined}
                            onChange={(e) => setMember(m.uid, index, { lastName: e.target.value })}
                          />
                          <StepperFieldError id={`${lastNameId}-error`} message={fieldErrors[lastNameId]} />
                        </div>
                        <div>
                          <Label htmlFor={firstNameId}>Prénom</Label>
                          <input
                            id={firstNameId}
                            name={`family[${index}].firstName`}
                            className={FIELD}
                            required
                            autoComplete="off"
                            maxLength={80}
                            value={m.firstName}
                            aria-invalid={fieldErrors[firstNameId] ? 'true' : 'false'}
                            aria-describedby={fieldErrors[firstNameId] ? `${firstNameId}-error` : undefined}
                            onChange={(e) => setMember(m.uid, index, { firstName: e.target.value })}
                          />
                          <StepperFieldError id={`${firstNameId}-error`} message={fieldErrors[firstNameId]} />
                        </div>
                        {ff.birthDate.enabled && (
                          <div>
                            <Label htmlFor={birthDateId} setting={ff.birthDate}>
                              {ff.birthDate.label}
                            </Label>
                            <input
                              id={birthDateId}
                              name={`family[${index}].birthDate`}
                              type="date"
                              className={FIELD}
                              required={ff.birthDate.required}
                              max={getBrusselsTodayIso()}
                              value={m.birthDate}
                              aria-invalid={fieldErrors[birthDateId] ? 'true' : 'false'}
                              aria-describedby={fieldErrors[birthDateId] ? `${birthDateId}-error` : undefined}
                              onChange={(e) => setMember(m.uid, index, { birthDate: e.target.value })}
                            />
                            <StepperFieldError id={`${birthDateId}-error`} message={fieldErrors[birthDateId]} />
                          </div>
                        )}
                        {ff.email.enabled && (
                          <div>
                            <Label htmlFor={emailId} setting={ff.email}>
                              {ff.email.label}
                            </Label>
                            <input
                              id={emailId}
                              name={`family[${index}].email`}
                              type="email"
                              className={FIELD}
                              required={ff.email.required}
                              autoComplete="off"
                              autoCorrect="off"
                              autoCapitalize="none"
                              spellCheck={false}
                              maxLength={120}
                              value={m.email}
                              aria-invalid={fieldErrors[emailId] ? 'true' : 'false'}
                              aria-describedby={
                                [ff.email.hint ? `${emailId}-hint` : '', fieldErrors[emailId] ? `${emailId}-error` : '']
                                  .filter(Boolean)
                                  .join(' ') || undefined
                              }
                              onChange={(e) => setMember(m.uid, index, { email: e.target.value })}
                            />
                            {ff.email.hint && (
                              <p id={`${emailId}-hint`} className={HINT}>
                                {ff.email.hint}
                              </p>
                            )}
                            <StepperFieldError id={`${emailId}-error`} message={fieldErrors[emailId]} />
                          </div>
                        )}
                        {ff.profession.enabled && (
                          <div>
                            <Label htmlFor={professionId} setting={ff.profession}>
                              {ff.profession.label}
                            </Label>
                            <input
                              id={professionId}
                              name={`family[${index}].profession`}
                              className={FIELD}
                              required={ff.profession.required}
                              autoComplete="off"
                              maxLength={80}
                              value={m.profession}
                              aria-invalid={fieldErrors[professionId] ? 'true' : 'false'}
                              aria-describedby={fieldErrors[professionId] ? `${professionId}-error` : undefined}
                              onChange={(e) => setMember(m.uid, index, { profession: e.target.value })}
                            />
                            <StepperFieldError id={`${professionId}-error`} message={fieldErrors[professionId]} />
                          </div>
                        )}
                      </div>
                      {ff.disciplines.enabled && (
                        <DisciplinesInput
                          id={`${base}-disciplines`}
                          setting={ff.disciplines}
                          value={m.disciplines}
                          error={fieldErrors[`${base}-disciplines`]}
                          onChange={(next) => setMember(m.uid, index, { disciplines: next })}
                        />
                      )}
                    </div>
                  );
                })}
                {people < config.maxPeople && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setFamily((list) => [
                        ...list,
                        {
                          uid: nextUid,
                          firstName: '',
                          lastName: applicant.lastName,
                          birthDate: '',
                          profession: '',
                          email: '',
                          disciplines: [],
                        },
                      ]);
                      setNextUid((n) => n + 1);
                    }}
                  >
                    <PlusIcon className="size-4" aria-hidden="true" />
                    Ajouter un membre de la famille
                  </Button>
                )}
              </div>
            )}

            {currentStep.id === 'options' && (
              <div className="space-y-5">
                {config.jersey.enabled && (
                  <div className="max-w-md">
                    <label htmlFor="aff-jerseys" className={labelClass}>
                      {config.jersey.label} · {formatEuros(toCents(config.jersey.price))} pièce
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Retirer un maillot"
                        disabled={jerseys <= 0}
                        onClick={() => {
                          setJerseys((j) => Math.max(0, j - 1));
                          clearError('aff-jerseys');
                        }}
                        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line bg-paper text-ink transition-colors hover:bg-paper-2 disabled:pointer-events-none disabled:opacity-40 dark:border-night-line dark:bg-night dark:text-snow dark:hover:bg-night-3"
                      >
                        <MinusIcon className="size-4" aria-hidden="true" />
                      </button>
                      <input
                        id="aff-jerseys"
                        name="jerseys"
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={people}
                        className={cn(FIELD, 'w-24 text-center tabular-nums')}
                        value={jerseys}
                        aria-invalid={fieldErrors['aff-jerseys'] ? 'true' : 'false'}
                        aria-describedby={
                          [
                            'aff-jerseys-hint',
                            fieldErrors['aff-jerseys'] ? 'aff-jerseys-error' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')
                        }
                        onChange={(e) => {
                          setJerseys(Math.max(0, Math.min(people, Number(e.target.value) || 0)));
                          clearError('aff-jerseys');
                        }}
                      />
                      <button
                        type="button"
                        aria-label="Ajouter un maillot"
                        disabled={jerseys >= people}
                        onClick={() => {
                          setJerseys((j) => Math.min(people, j + 1));
                          clearError('aff-jerseys');
                        }}
                        className="flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-md border border-line bg-paper text-ink transition-colors hover:bg-paper-2 disabled:pointer-events-none disabled:opacity-40 dark:border-night-line dark:bg-night dark:text-snow dark:hover:bg-night-3"
                      >
                        <PlusIcon className="size-4" aria-hidden="true" />
                      </button>
                    </div>
                    <p id="aff-jerseys-hint" className={HINT}>
                      {config.jersey.note}
                    </p>
                    <StepperFieldError id="aff-jerseys-error" message={fieldErrors['aff-jerseys']} />
                  </div>
                )}

                {config.questions.map((q) => {
                  const id = `aff-q-${q.id}`;
                  const err = fieldErrors[id];
                  const describedBy = [q.hint ? `${id}-hint` : '', err ? `${id}-error` : '']
                    .filter(Boolean)
                    .join(' ');
                  if (q.type === 'checkbox') {
                    return (
                      <div key={q.id}>
                        <label className="flex cursor-pointer items-start gap-3 text-sm text-ink dark:text-snow">
                          <input
                            id={id}
                            name={`answers.${q.id}`}
                            type="checkbox"
                            className={cn(CHOICE, 'mt-0.5')}
                            required={q.required}
                            checked={answers[q.id] === true}
                            aria-invalid={err ? 'true' : 'false'}
                            aria-describedby={describedBy || undefined}
                            onChange={(e) => {
                              setAnswers((a) => ({ ...a, [q.id]: e.target.checked }));
                              clearError(id);
                            }}
                          />
                          <span>
                            {q.label}
                            {q.required && <span aria-hidden="true"> *</span>}
                            {q.hint && (
                              <span id={`${id}-hint`} className="mt-0.5 block text-xs text-ink-3 dark:text-snow-3">
                                {q.hint}
                              </span>
                            )}
                          </span>
                        </label>
                        <StepperFieldError id={`${id}-error`} message={err} />
                      </div>
                    );
                  }
                  return (
                    <div key={q.id} className="max-w-xl">
                      <Label htmlFor={id} setting={q}>
                        {q.label}
                      </Label>
                      {q.type === 'select' ? (
                        <Select
                          id={id}
                          name={`answers.${q.id}`}
                          className={FIELD}
                          placeholder="Choisir…"
                          required={q.required}
                          aria-invalid={err ? 'true' : 'false'}
                          aria-describedby={describedBy || undefined}
                          value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                          onValueChange={(value) => {
                            setAnswers((a) => ({ ...a, [q.id]: value }));
                            clearError(id);
                          }}
                          options={(q.options ?? []).map((o) => ({ value: o, label: o }))}
                        />
                      ) : (
                        <input
                          id={id}
                          name={`answers.${q.id}`}
                          className={FIELD}
                          required={q.required}
                          maxLength={500}
                          aria-invalid={err ? 'true' : 'false'}
                          aria-describedby={describedBy || undefined}
                          value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                          onChange={(e) => {
                            setAnswers((a) => ({ ...a, [q.id]: e.target.value }));
                            clearError(id);
                          }}
                        />
                      )}
                      {q.hint && (
                        <p id={`${id}-hint`} className={HINT}>
                          {q.hint}
                        </p>
                      )}
                      <StepperFieldError id={`${id}-error`} message={err} />
                    </div>
                  );
                })}

                <div className="max-w-xl">
                  <Label htmlFor="aff-message" setting={{ required: false }}>
                    Un mot pour le secrétariat
                  </Label>
                  <textarea
                    id="aff-message"
                    name="message"
                    rows={3}
                    maxLength={1000}
                    className={FIELD}
                    value={message}
                    aria-invalid={fieldErrors['aff-message'] ? 'true' : 'false'}
                    aria-describedby={fieldErrors['aff-message'] ? 'aff-message-error' : undefined}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      clearError('aff-message');
                    }}
                    placeholder="Ex : Je roule déjà avec le groupe du samedi, mon fils commence le VTT…"
                  />
                  <StepperFieldError id="aff-message-error" message={fieldErrors['aff-message']} />
                </div>

                {minors && (
                  <div>
                    <label className="flex cursor-pointer items-start gap-3 rounded-md border border-ambre/40 bg-ambre/10 p-3 text-sm text-ink dark:text-snow">
                      <input
                        id="aff-parentalConsent"
                        name="parentalConsent"
                        type="checkbox"
                        className={cn(CHOICE, 'mt-0.5')}
                        required
                        checked={parentalConsent}
                        aria-invalid={fieldErrors['aff-parentalConsent'] ? 'true' : 'false'}
                        aria-describedby={
                          fieldErrors['aff-parentalConsent'] ? 'aff-parentalConsent-error' : undefined
                        }
                        onChange={(e) => {
                          setParentalConsent(e.target.checked);
                          clearError('aff-parentalConsent');
                        }}
                      />
                      <span>
                        Je suis parent ou tuteur légal des membres de moins de {config.minorAge} ans de ce bulletin et j’autorise leur affiliation.
                        <span aria-hidden="true"> *</span>
                      </span>
                    </label>
                    <StepperFieldError
                      id="aff-parentalConsent-error"
                      message={fieldErrors['aff-parentalConsent']}
                    />
                  </div>
                )}

                <div>
                  <label className="flex cursor-pointer items-start gap-3 text-sm text-ink dark:text-snow">
                    <input
                      id="aff-consent"
                      name="consent"
                      type="checkbox"
                      className={cn(CHOICE, 'mt-0.5')}
                      required
                      checked={consent}
                      aria-invalid={fieldErrors['aff-consent'] ? 'true' : 'false'}
                      aria-describedby={fieldErrors['aff-consent'] ? 'aff-consent-error' : undefined}
                      onChange={(e) => {
                        setConsent(e.target.checked);
                        clearError('aff-consent');
                      }}
                    />
                    <span>
                      {config.consentText}
                      <span aria-hidden="true"> *</span>{' '}
                      <a
                        href="/confidentialite"
                        className="font-semibold text-brand-strong underline-offset-2 hover:underline dark:text-brand-soft"
                      >
                        Politique de confidentialité
                      </a>
                    </span>
                  </label>
                  <StepperFieldError id="aff-consent-error" message={fieldErrors['aff-consent']} />
                </div>
              </div>
            )}

            {currentStep.id === 'review' && (
              <div className="space-y-4">
                <StepperReviewSection
                  title="Affilié principal"
                  onEdit={() => handleEditFromReview('applicant')}
                  items={applicantReviewItems}
                />
                {showPractice && (
                  <StepperReviewSection
                    title="Pratique et affiliation"
                    onEdit={() => handleEditFromReview('practice')}
                    items={practiceReviewItems}
                  />
                )}
                {showFamily && (
                  <StepperReviewSection
                    title="Membres de la famille"
                    onEdit={() => handleEditFromReview('family')}
                    items={familyReviewItems}
                  />
                )}
                <StepperReviewSection
                  title="Options et accord"
                  onEdit={() => handleEditFromReview('options')}
                  items={optionsReviewItems}
                />
              </div>
            )}
          </div>

          {submitError && (
            <p role="alert" className="mt-4 text-sm font-semibold text-brand-strong dark:text-brand-soft">
              {submitError}
            </p>
          )}

          <StepperNav
            showBack={safeStepIndex > 0}
            onBack={handleBack}
            primaryLabel={primaryLabel}
            primaryRightIcon={primaryRightIcon}
            submitting={submitting}
          />
        </div>

        {/* ── Décompte: kept visible beside every step (before the controls on narrow screens via grid order) ── */}
        <aside aria-labelledby="aff-total-title" className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:self-start">
          <div className="corner-ticks rounded-md border border-ink bg-paper p-5 dark:border-snow-3 dark:bg-night">
            <h3 id="aff-total-title" className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-2 dark:text-snow-2">
              Décompte {config.season}
            </h3>
            <table className="mt-3 w-full text-sm">
              <caption className="sr-only">Estimation de la cotisation</caption>
              <tbody className="divide-y divide-line dark:divide-night-line">
                {quote.lines.map((line, i) => (
                  <tr key={i}>
                    <td className="py-2 pr-3 align-top text-ink-2 dark:text-snow-2">{line.label}</td>
                    <td className="py-2 text-right align-top font-semibold tabular-nums text-ink dark:text-snow">
                      {formatEuros(line.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink dark:border-snow-2">
                  <th
                    scope="row"
                    className="pt-3 text-left font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-snow"
                  >
                    Total estimé
                  </th>
                  <td
                    className="pt-3 text-right text-xl font-extrabold tabular-nums text-ink dark:text-snow"
                    aria-live="polite"
                  >
                    {formatEuros(quote.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
            {config.payment.note && (
              <p className="mt-3 text-xs leading-relaxed text-ink-3 dark:text-snow-3">{config.payment.note}</p>
            )}
          </div>
        </aside>
      </div>
    </form>
  );
}
