'use client';

import React, { useMemo, useState } from 'react';
import { CheckCircleIcon, PaperAirplaneIcon, PlusIcon, TrashIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import { fieldClass, labelClass } from '@/app/components/ui/Field';
import { Button } from '@/app/components/ui/Button';
import { Select } from '@/app/components/ui/Select';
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

/** Error only after the person left the field or tried to send (:user-invalid), never while typing. */
const FIELD = cn(fieldClass, 'user-invalid:border-brand-strong user-invalid:bg-brand-tint/40');
const CHOICE = 'size-4 shrink-0 accent-brand';
const HINT = 'mt-1.5 text-xs text-ink-3 dark:text-snow-3';
/** Numbered step title, as on the /rejoindre trial form. */
const LEGEND = 'block text-xs font-bold uppercase tracking-wider text-ink dark:text-white';
/** Keyboard focus of a visually hidden radio/checkbox drawn on its label. */
const CHOICE_FOCUS = 'has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand';
/** Pill choice (civility, disciplines): same pair as the bike/level pills of /rejoindre. */
const PILL = cn(
  'flex min-h-[44px] cursor-pointer items-center justify-center rounded-md border px-3 py-2.5 text-center text-xs font-semibold transition-colors',
  CHOICE_FOCUS
);
const PILL_IDLE = 'border-line bg-paper text-ink-2 hover:bg-paper-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2';
/** Selected option: the ink pill-active pair, never red (one red action per view). */
const PILL_SELECTED = 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night';
/** Card choice (membership type): same look as the pace-group cards of /rejoindre. */
const CARD_CHOICE = cn('flex min-h-[44px] cursor-pointer flex-col rounded-md border p-3.5 text-left transition-all', CHOICE_FOCUS);
const CARD_IDLE =
  'border-line bg-paper text-ink-3 hover:border-ink/30 dark:border-night-line dark:bg-night-2 dark:text-snow-3 dark:hover:border-white/30';
const CARD_SELECTED = 'border-ink bg-white text-ink ring-1 ring-ink dark:border-snow dark:bg-night-2 dark:text-snow dark:ring-snow';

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

/** id of the control an error path points at (['applicant','city'] → aff-applicant-city). */
function idForPath(path: ReadonlyArray<PropertyKey>): string {
  const [head, ...rest] = path.map(String);
  if (head === 'applicant') return `aff-applicant-${rest[0]}`;
  if (head === 'family') return `aff-family-${rest[0]}-${rest[1] ?? 'firstName'}`;
  if (head === 'answers') return `aff-q-${rest[0]}`;
  return `aff-${head}`;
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
    <label htmlFor={htmlFor} className={labelClass}>
      {children}
      {setting?.required !== false && <span aria-hidden="true"> *</span>}
      {setting?.required === false && <span className="font-normal normal-case tracking-normal text-ink-3 dark:text-snow-3"> (facultatif)</span>}
    </label>
  );
}

function DisciplinesInput({
  id,
  setting,
  value,
  onChange,
}: {
  id: string;
  setting: AffiliationFieldSetting;
  value: AffiliationDiscipline[];
  onChange: (next: AffiliationDiscipline[]) => void;
}): React.ReactElement {
  return (
    <fieldset id={id} tabIndex={-1} className="focus:outline-none">
      <legend className={labelClass}>
        {setting.label}
        {setting.required ? <span aria-hidden="true"> *</span> : <span className="font-normal normal-case tracking-normal text-ink-3"> (facultatif)</span>}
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
                onChange={(e) => onChange(e.target.checked ? [...value, d] : value.filter((x) => x !== d))}
              />
              {DISCIPLINE_LABELS[d]}
            </label>
          );
        })}
      </div>
      {setting.hint && <p className={HINT}>{setting.hint}</p>}
    </fieldset>
  );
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
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState<{ quote: AffiliationQuote } | null>(null);
  const [nextUid, setNextUid] = useState(1);

  const set = <K extends keyof Applicant>(key: K, value: Applicant[K]): void => setApplicant((a) => ({ ...a, [key]: value }));
  const setMember = (uid: number, patch: Partial<FamilyMember>): void =>
    setFamily((list) => list.map((m) => (m.uid === uid ? { ...m, ...patch } : m)));

  const people = 1 + family.length;
  const quote = useMemo(
    () => quoteAffiliation(config, { applicant, family, jerseys }),
    [config, applicant, family, jerseys]
  );
  const minors = needsParentalConsent([applicant.birthDate, ...family.map((m) => m.birthDate)], config.minorAge);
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

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    setError(null);
    const body = payload();
    // Same rules as the server, so the person sees the first problem next to its field.
    const check = buildAffiliationRequestSchema(config).safeParse(body);
    if (!check.success) {
      const issue = check.error.issues[0];
      setError(issue.message);
      document.getElementById(idForPath(issue.path))?.focus();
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
      document.getElementById('bulletin')?.scrollIntoView({ block: 'start' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Envoi impossible. Réessayez dans un instant.';
      setError(msg);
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
        className="mt-10 space-y-6 rounded-lg border border-line bg-white p-8 text-center shadow-xs sm:p-10 dark:border-night-line dark:bg-night-2"
      >
        <div className="mx-auto flex size-16 items-center justify-center rounded-full border border-vert/20 bg-vert/10 text-vert">
          <CheckCircleIcon className="size-8" aria-hidden="true" />
        </div>
        <div className="mx-auto max-w-md space-y-2">
          <h3 className="text-2xl font-extrabold tracking-tight text-ink dark:text-white">Bulletin bien reçu</h3>
          <p className="text-sm leading-relaxed text-ink-3 dark:text-snow-3">
            Merci <strong className="text-ink dark:text-white">{applicant.firstName}</strong>. Le trésorier vérifie votre bulletin
            et vous confirme le total par e-mail à <strong className="text-ink dark:text-white">{applicant.email}</strong>.
            Attendez sa confirmation avant de payer.
          </p>
        </div>
        <dl className="mx-auto max-w-lg divide-y divide-line rounded-md border border-line bg-paper px-5 text-left text-sm dark:divide-night-line dark:border-night-line dark:bg-night-2">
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
    return (
      <div>
        <Label htmlFor={id} setting={setting}>
          {labelOverride ?? setting.label}
        </Label>
        <input
          id={id}
          className={FIELD}
          required={setting.required}
          value={applicant[key] as string}
          onChange={(e) => set(key, e.target.value as never)}
          aria-describedby={setting.hint ? `${id}-hint` : undefined}
          {...props}
        />
        {setting.hint && (
          <p id={`${id}-hint`} className={HINT}>
            {setting.hint}
          </p>
        )}
      </div>
    );
  };

  // Steps are numbered like the /rejoindre form; a section the setup turns off takes no number.
  const showPractice = f.disciplines.enabled || f.membershipType.enabled || f.ffbcNumber.enabled;
  const showFamily = config.maxPeople > 1;
  let step = 0;
  const stepTitle = (title: string): string => `${++step}. ${title}`;

  return (
    <form
      onSubmit={handleSubmit}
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

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:gap-12">
        <div className="space-y-8 lg:col-start-1">
          {/* ── Affilié principal ─────────────────────────────── */}
          <fieldset className="space-y-4">
            <legend className={cn(LEGEND, 'mb-3')}>{stepTitle('Affilié principal')}</legend>

            {f.civility.enabled && (
              <fieldset id="aff-applicant-civility" tabIndex={-1} className="focus:outline-none">
                <legend className={labelClass}>
                  {f.civility.label}
                  {!f.civility.required && <span className="font-normal normal-case tracking-normal text-ink-3"> (facultatif)</span>}
                </legend>
                <div className="grid max-w-md grid-cols-3 gap-2">
                  {(Object.keys(CIVILITY_LABELS) as AffiliationCivility[]).map((c) => (
                    <label key={c} className={cn(PILL, applicant.civility === c ? PILL_SELECTED : PILL_IDLE)}>
                      <input
                        type="radio"
                        name="civility"
                        className="sr-only"
                        required={f.civility.required}
                        checked={applicant.civility === c}
                        onChange={() => set('civility', c)}
                      />
                      {CIVILITY_LABELS[c]}
                    </label>
                  ))}
                </div>
              </fieldset>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              {text('lastName', { enabled: true, required: true, label: 'Nom' }, { autoComplete: 'family-name', maxLength: 80, placeholder: 'ex. : Dupont' })}
              {text('firstName', { enabled: true, required: true, label: 'Prénom' }, { autoComplete: 'given-name', maxLength: 80, placeholder: 'ex. : Jean' })}
              {text('email', { enabled: true, required: true, label: 'E-mail' }, { type: 'email', autoComplete: 'email', maxLength: 120, placeholder: 'ex. : jean.dupont@email.be' })}
              {text('birthDate', f.birthDate, { type: 'date', autoComplete: 'bday', max: new Date().toISOString().slice(0, 10) })}
            </div>

            {f.address.enabled && (
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem]">
                {text('street', f.address, { autoComplete: 'address-line1', maxLength: 120 }, 'Rue et numéro')}
                {text('box', { ...f.address, required: false, hint: undefined }, { autoComplete: 'address-line2', maxLength: 10 }, 'Boîte')}
                <div className="grid gap-4 sm:col-span-2 sm:grid-cols-[8rem_minmax(0,1fr)]">
                  {text('postalCode', { ...f.address, hint: undefined }, { autoComplete: 'postal-code', inputMode: 'numeric', maxLength: 10 }, 'Code postal')}
                  {text('city', { ...f.address, hint: undefined }, { autoComplete: 'address-level2', maxLength: 80 }, 'Commune')}
                </div>
                {f.address.hint && <p className={cn(HINT, 'sm:col-span-2')}>{f.address.hint}</p>}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              {f.province.enabled && (
                <>
                  {text('province', f.province, { autoComplete: 'address-level1', list: 'aff-provinces', maxLength: 60 })}
                  <datalist id="aff-provinces">
                    {BELGIAN_PROVINCES.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </>
              )}
              {text('profession', f.profession, { autoComplete: 'organization-title', maxLength: 80 })}
              {text('mobile', f.mobile, { type: 'tel', autoComplete: 'mobile tel', maxLength: 25, placeholder: 'ex. : +32 470 12 34 56' })}
              {text('phone', f.phone, { type: 'tel', autoComplete: 'home tel', maxLength: 25 })}
              {text('emergencyPhone', f.emergencyPhone, { type: 'tel', autoComplete: 'off', maxLength: 25 })}
            </div>
          </fieldset>

          {/* ── Pratique ─────────────────────────────────────── */}
          {showPractice && (
            <fieldset className="space-y-4">
              <legend className={cn(LEGEND, 'mb-3')}>{stepTitle('Pratique et affiliation')}</legend>
              {f.disciplines.enabled && (
                <DisciplinesInput
                  id="aff-applicant-disciplines"
                  setting={f.disciplines}
                  value={applicant.disciplines}
                  onChange={(next) => set('disciplines', next)}
                />
              )}
              {f.membershipType.enabled && (
                <fieldset id="aff-applicant-membershipType" tabIndex={-1} className="focus:outline-none">
                  <legend className={labelClass}>
                    {f.membershipType.label} <span aria-hidden="true">*</span>
                  </legend>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {(
                      [
                        { value: 'member', label: 'Membre', hint: 'Assurance FFBC et avantages via le club' },
                        ...(config.tariffs.supporter.enabled
                          ? [{ value: 'supporter', label: 'Membre sympathisant', hint: `${formatEuros(toCents(config.tariffs.supporter.amount))}, affiliation FFBC personnelle` }]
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
                          <span className="mb-1 flex items-center justify-between">
                            <span className="text-sm font-bold text-ink dark:text-white">{o.label}</span>
                            <span
                              aria-hidden="true"
                              className={cn('size-2 rounded-full', selected ? 'bg-ink dark:bg-snow' : 'bg-transparent')}
                            />
                          </span>
                          <span className="text-xs text-ink-3 dark:text-snow-3">{o.hint}</span>
                        </label>
                      );
                    })}
                  </div>
                  {f.membershipType.hint && <p className={HINT}>{f.membershipType.hint}</p>}
                </fieldset>
              )}
              {f.ffbcNumber.enabled && (
                <div className="max-w-sm">
                  {text(
                    'ffbcNumber',
                    { ...f.ffbcNumber, required: f.ffbcNumber.required || isSupporter },
                    { autoComplete: 'off', maxLength: 30, inputMode: 'numeric' }
                  )}
                </div>
              )}
            </fieldset>
          )}

          {/* ── Famille ──────────────────────────────────────── */}
          {showFamily && (
            <fieldset className="space-y-4">
              <legend className={cn(LEGEND, 'mb-3')}>{stepTitle('Membres de la famille')}</legend>
              <p className="max-w-[62ch] text-xs text-ink-3 sm:text-sm dark:text-snow-3">
                Un seul bulletin pour toute la famille, jusqu’à {config.maxPeople} personnes. Au-delà, remplissez un deuxième bulletin.
              </p>
              {family.map((m, index) => {
                const base = `aff-family-${index}`;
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
                        onClick={() => setFamily((list) => list.filter((x) => x.uid !== m.uid))}
                      >
                        <TrashIcon className="size-4" aria-hidden="true" />
                        Retirer<span className="sr-only"> le membre {index + 2}</span>
                      </Button>
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Label htmlFor={`${base}-lastName`}>Nom</Label>
                        <input id={`${base}-lastName`} className={FIELD} required autoComplete="off" maxLength={80} value={m.lastName} onChange={(e) => setMember(m.uid, { lastName: e.target.value })} />
                      </div>
                      <div>
                        <Label htmlFor={`${base}-firstName`}>Prénom</Label>
                        <input id={`${base}-firstName`} className={FIELD} required autoComplete="off" maxLength={80} value={m.firstName} onChange={(e) => setMember(m.uid, { firstName: e.target.value })} />
                      </div>
                      {ff.birthDate.enabled && (
                        <div>
                          <Label htmlFor={`${base}-birthDate`} setting={ff.birthDate}>{ff.birthDate.label}</Label>
                          <input id={`${base}-birthDate`} type="date" className={FIELD} required={ff.birthDate.required} max={new Date().toISOString().slice(0, 10)} value={m.birthDate} onChange={(e) => setMember(m.uid, { birthDate: e.target.value })} />
                        </div>
                      )}
                      {ff.email.enabled && (
                        <div>
                          <Label htmlFor={`${base}-email`} setting={ff.email}>{ff.email.label}</Label>
                          <input id={`${base}-email`} type="email" className={FIELD} required={ff.email.required} autoComplete="off" maxLength={120} value={m.email} onChange={(e) => setMember(m.uid, { email: e.target.value })} />
                          {ff.email.hint && <p className={HINT}>{ff.email.hint}</p>}
                        </div>
                      )}
                      {ff.profession.enabled && (
                        <div>
                          <Label htmlFor={`${base}-profession`} setting={ff.profession}>{ff.profession.label}</Label>
                          <input id={`${base}-profession`} className={FIELD} required={ff.profession.required} autoComplete="off" maxLength={80} value={m.profession} onChange={(e) => setMember(m.uid, { profession: e.target.value })} />
                        </div>
                      )}
                    </div>
                    {ff.disciplines.enabled && (
                      <DisciplinesInput
                        id={`${base}-disciplines`}
                        setting={ff.disciplines}
                        value={m.disciplines}
                        onChange={(next) => setMember(m.uid, { disciplines: next })}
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
                      { uid: nextUid, firstName: '', lastName: applicant.lastName, birthDate: '', profession: '', email: '', disciplines: [] },
                    ]);
                    setNextUid((n) => n + 1);
                  }}
                >
                  <PlusIcon className="size-4" aria-hidden="true" />
                  Ajouter un membre de la famille
                </Button>
              )}
            </fieldset>
          )}

          {/* ── Options, questions, accord ───────────────────── */}
          <fieldset className="space-y-4">
            <legend className={cn(LEGEND, 'mb-3')}>{stepTitle('Pour finir')}</legend>

            {config.jersey.enabled && (
              <div className="max-w-md">
                <label htmlFor="aff-jerseys" className={labelClass}>
                  {config.jersey.label} · {formatEuros(toCents(config.jersey.price))} pièce
                </label>
                <input
                  id="aff-jerseys"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={people}
                  className={cn(FIELD, 'w-28 tabular-nums')}
                  value={jerseys}
                  onChange={(e) => setJerseys(Math.max(0, Math.min(people, Number(e.target.value) || 0)))}
                  aria-describedby="aff-jerseys-hint"
                />
                <p id="aff-jerseys-hint" className={HINT}>
                  {config.jersey.note}
                </p>
              </div>
            )}

            {config.questions.map((q) => {
              const id = `aff-q-${q.id}`;
              if (q.type === 'checkbox') {
                return (
                  <label key={q.id} className="flex cursor-pointer items-start gap-3 text-sm text-ink dark:text-snow">
                    <input
                      id={id}
                      type="checkbox"
                      className={cn(CHOICE, 'mt-0.5')}
                      required={q.required}
                      checked={answers[q.id] === true}
                      onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.checked }))}
                    />
                    <span>
                      {q.label}
                      {q.required && <span aria-hidden="true"> *</span>}
                      {q.hint && <span className="mt-0.5 block text-xs text-ink-3 dark:text-snow-3">{q.hint}</span>}
                    </span>
                  </label>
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
                      className={FIELD}
                      placeholder="Choisir…"
                      value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                      onValueChange={(value) => setAnswers((a) => ({ ...a, [q.id]: value }))}
                      options={(q.options ?? []).map((o) => ({ value: o, label: o }))}
                    />
                  ) : (
                    <input
                      id={id}
                      className={FIELD}
                      required={q.required}
                      maxLength={500}
                      value={typeof answers[q.id] === 'string' ? (answers[q.id] as string) : ''}
                      onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                    />
                  )}
                  {q.hint && <p className={HINT}>{q.hint}</p>}
                </div>
              );
            })}

            <div className="max-w-xl">
              <Label htmlFor="aff-message" setting={{ required: false }}>
                Un mot pour le secrétariat
              </Label>
              <textarea
                id="aff-message"
                rows={3}
                maxLength={1000}
                className={FIELD}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Ex : Je roule déjà avec le groupe du samedi, mon fils commence le VTT…"
              />
            </div>

            {minors && (
              <label className="flex cursor-pointer items-start gap-3 rounded-md border border-ambre/40 bg-ambre/10 p-3 text-sm text-ink dark:text-snow">
                <input
                  id="aff-parentalConsent"
                  type="checkbox"
                  className={cn(CHOICE, 'mt-0.5')}
                  required
                  checked={parentalConsent}
                  onChange={(e) => setParentalConsent(e.target.checked)}
                />
                <span>
                  Je suis parent ou tuteur légal des membres de moins de {config.minorAge} ans de ce bulletin et j’autorise leur affiliation.
                  <span aria-hidden="true"> *</span>
                </span>
              </label>
            )}

            <label className="flex cursor-pointer items-start gap-3 text-sm text-ink dark:text-snow">
              <input
                id="aff-consent"
                type="checkbox"
                className={cn(CHOICE, 'mt-0.5')}
                required
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>
                {config.consentText}
                <span aria-hidden="true"> *</span>{' '}
                <a href="/confidentialite" className="font-semibold text-brand-strong underline-offset-2 hover:underline dark:text-brand-soft">
                  Politique de confidentialité
                </a>
              </span>
            </label>

            {/* Honeypot: off screen and out of the tab order; people never fill it. */}
            <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
              <label htmlFor="aff-website">Site web</label>
              <input id="aff-website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </div>
          </fieldset>
        </div>

        {/* ── Décompte: the estimate, kept in view on wide screens (before the send button on phones) ── */}
        <aside aria-labelledby="aff-total-title" className="lg:sticky lg:top-24 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:self-start">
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
                    <td className="py-2 text-right align-top font-semibold tabular-nums text-ink dark:text-snow">{formatEuros(line.amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-ink dark:border-snow-2">
                  <th scope="row" className="pt-3 text-left font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-snow">
                    Total estimé
                  </th>
                  <td className="pt-3 text-right text-xl font-extrabold tabular-nums text-ink dark:text-snow" aria-live="polite">
                    {formatEuros(quote.total)}
                  </td>
                </tr>
              </tfoot>
            </table>
            {config.payment.note && <p className="mt-3 text-xs leading-relaxed text-ink-3 dark:text-snow-3">{config.payment.note}</p>}
          </div>

        </aside>

        {/* ── Envoi: at the end of the form, like /rejoindre ── */}
        <div className="space-y-4 lg:col-start-1">
          {error && (
            <p role="alert" className="text-sm font-semibold text-brand-strong dark:text-brand-soft">
              {error}
            </p>
          )}
          <Button type="submit" className="w-full sm:w-auto" isLoading={submitting} rightIcon={PaperAirplaneIcon}>
            {submitting ? 'Envoi en cours…' : `Envoyer mon bulletin ${config.season}`}
          </Button>
        </div>
      </div>
    </form>
  );
}
