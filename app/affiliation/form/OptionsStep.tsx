'use client';

import React from 'react';
import { MinusIcon, PlusIcon } from '@heroicons/react/24/outline';
import { labelClass } from '@/app/components/ui/Field';
import { Select } from '@/app/components/ui/Select';
import { StepperFieldError } from '@/app/components/ui/FormStepper';
import { cn } from '@/app/utils/cn';
import { formatEuros, toCents } from '@/app/lib/affiliation/pricing';
import type { AffiliationConfig } from '@/app/types/affiliation';
import { CHOICE, FIELD, FieldLabel, HINT } from './shared';

interface OptionsStepProps {
  config: AffiliationConfig;
  people: number;
  jerseys: number;
  answers: Record<string, string | boolean>;
  message: string;
  minors: boolean;
  parentalConsent: boolean;
  consent: boolean;
  fieldErrors: Record<string, string>;
  onJerseysChange: (next: number) => void;
  onAnswerChange: (questionId: string, value: string | boolean) => void;
  onMessageChange: (value: string) => void;
  onParentalConsentChange: (checked: boolean) => void;
  onConsentChange: (checked: boolean) => void;
}

export default function OptionsStep({
  config,
  people,
  jerseys,
  answers,
  message,
  minors,
  parentalConsent,
  consent,
  fieldErrors,
  onJerseysChange,
  onAnswerChange,
  onMessageChange,
  onParentalConsentChange,
  onConsentChange,
}: OptionsStepProps): React.ReactElement {
  return (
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
              onClick={() => onJerseysChange(Math.max(0, jerseys - 1))}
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
                ['aff-jerseys-hint', fieldErrors['aff-jerseys'] ? 'aff-jerseys-error' : '']
                  .filter(Boolean)
                  .join(' ')
              }
              onChange={(e) => onJerseysChange(Math.max(0, Math.min(people, Number(e.target.value) || 0)))}
            />
            <button
              type="button"
              aria-label="Ajouter un maillot"
              disabled={jerseys >= people}
              onClick={() => onJerseysChange(Math.min(people, jerseys + 1))}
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
                  onChange={(e) => onAnswerChange(q.id, e.target.checked)}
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
            <FieldLabel htmlFor={id} setting={q}>
              {q.label}
            </FieldLabel>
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
                onValueChange={(value) => onAnswerChange(q.id, value)}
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
                onChange={(e) => onAnswerChange(q.id, e.target.value)}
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
        <FieldLabel htmlFor="aff-message" setting={{ required: false }}>
          Un mot pour le secrétariat
        </FieldLabel>
        <textarea
          id="aff-message"
          name="message"
          rows={3}
          maxLength={1000}
          className={FIELD}
          value={message}
          aria-invalid={fieldErrors['aff-message'] ? 'true' : 'false'}
          aria-describedby={fieldErrors['aff-message'] ? 'aff-message-error' : undefined}
          onChange={(e) => onMessageChange(e.target.value)}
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
              onChange={(e) => onParentalConsentChange(e.target.checked)}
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
            onChange={(e) => onConsentChange(e.target.checked)}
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
  );
}
