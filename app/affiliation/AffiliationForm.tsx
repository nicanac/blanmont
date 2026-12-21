'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRightIcon, PaperAirplaneIcon } from '@heroicons/react/24/outline';
import { toast } from 'sonner';
import {
  StepperNav,
  StepperProgress,
  StepperReviewSection,
  type StepperReviewItem,
  type StepperStepMeta,
} from '@/app/components/ui/FormStepper';
import { formatEuros, quoteAffiliation, toCents } from '@/app/lib/affiliation/pricing';
import { buildAffiliationRequestSchema, needsParentalConsent } from '@/app/lib/affiliation/request-schema';
import { CIVILITY_LABELS } from '@/app/lib/affiliation/status';
import type { AffiliationConfig, AffiliationQuote } from '@/app/types/affiliation';
import {
  EMPTY_APPLICANT,
  firstIdInDomOrder,
  formatAddressSummary,
  formatDisciplines,
  idForPath,
  stepIdForIssuePath,
  type Applicant,
  type FamilyMember,
  type StepId,
  type TransitionDirection,
} from './form/shared';
import ApplicantStep from './form/ApplicantStep';
import PracticeStep from './form/PracticeStep';
import FamilyStep from './form/FamilyStep';
import OptionsStep from './form/OptionsStep';
import { QuoteSummaryAside, SubmissionConfirmation } from './form/SummaryPanels';

export { stepIdForIssuePath };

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
    return (
      <SubmissionConfirmation
        config={config}
        applicant={applicant}
        quote={sent.quote}
        doneHeadingRef={doneHeadingRef}
        onReset={handleReset}
      />
    );
  }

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
              <ApplicantStep
                fields={f}
                applicant={applicant}
                fieldErrors={fieldErrors}
                onChange={set}
              />
            )}

            {currentStep.id === 'practice' && (
              <PracticeStep
                config={config}
                applicant={applicant}
                isSupporter={isSupporter}
                fieldErrors={fieldErrors}
                onChange={set}
              />
            )}

            {currentStep.id === 'family' && (
              <FamilyStep
                familyFields={ff}
                family={family}
                people={people}
                maxPeople={config.maxPeople}
                fieldErrors={fieldErrors}
                onUpdateMember={setMember}
                onRemoveMember={(uid) =>
                  setFamily((list) => {
                    const next = list.filter((x) => x.uid !== uid);
                    setJerseys((j) => Math.min(j, 1 + next.length));
                    return next;
                  })
                }
                onAddMember={() => {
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
              />
            )}

            {currentStep.id === 'options' && (
              <OptionsStep
                config={config}
                people={people}
                jerseys={jerseys}
                answers={answers}
                message={message}
                minors={minors}
                parentalConsent={parentalConsent}
                consent={consent}
                fieldErrors={fieldErrors}
                onJerseysChange={(next) => {
                  setJerseys(next);
                  clearError('aff-jerseys');
                }}
                onAnswerChange={(questionId, value) => {
                  setAnswers((a) => ({ ...a, [questionId]: value }));
                  clearError(`aff-q-${questionId}`);
                }}
                onMessageChange={(value) => {
                  setMessage(value);
                  clearError('aff-message');
                }}
                onParentalConsentChange={(checked) => {
                  setParentalConsent(checked);
                  clearError('aff-parentalConsent');
                }}
                onConsentChange={(checked) => {
                  setConsent(checked);
                  clearError('aff-consent');
                }}
              />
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

        <QuoteSummaryAside config={config} quote={quote} />
      </div>
    </form>
  );
}
