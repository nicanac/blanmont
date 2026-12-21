'use client';

import React from 'react';
import { CheckIcon } from '@heroicons/react/24/outline';
import { labelClass } from '@/app/components/ui/Field';
import { StepperFieldError } from '@/app/components/ui/FormStepper';
import { cn } from '@/app/utils/cn';
import { formatEuros, toCents } from '@/app/lib/affiliation/pricing';
import type { AffiliationConfig, AffiliationMembershipType } from '@/app/types/affiliation';
import {
  ApplicantTextField,
  CARD_CHOICE,
  CARD_IDLE,
  CARD_SELECTED,
  DisciplinesInput,
  HINT,
  type Applicant,
} from './shared';

interface PracticeStepProps {
  config: AffiliationConfig;
  applicant: Applicant;
  isSupporter: boolean;
  fieldErrors: Record<string, string>;
  onChange: <K extends keyof Applicant>(key: K, value: Applicant[K]) => void;
}

export default function PracticeStep({
  config,
  applicant,
  isSupporter,
  fieldErrors,
  onChange,
}: PracticeStepProps): React.ReactElement {
  const f = config.fields;
  const membershipOptions: { value: AffiliationMembershipType; label: string; hint: string }[] = [
    { value: 'member', label: 'Membre', hint: 'Assurance FFBC et avantages via le club' },
    ...(config.tariffs.supporter.enabled
      ? [
          {
            value: 'supporter' as const,
            label: 'Membre sympathisant',
            hint: `${formatEuros(toCents(config.tariffs.supporter.amount))}, affiliation FFBC personnelle`,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {f.disciplines.enabled && (
        <DisciplinesInput
          id="aff-applicant-disciplines"
          setting={f.disciplines}
          value={applicant.disciplines}
          error={fieldErrors['aff-applicant-disciplines']}
          onChange={(next) => onChange('disciplines', next)}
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
            {membershipOptions.map((o) => {
              const selected = applicant.membershipType === o.value;
              return (
                <label key={o.value} className={cn(CARD_CHOICE, selected ? CARD_SELECTED : CARD_IDLE)}>
                  <input
                    type="radio"
                    name="membershipType"
                    className="sr-only"
                    checked={selected}
                    onChange={() => onChange('membershipType', o.value)}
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
          <ApplicantTextField
            fieldKey="ffbcNumber"
            setting={{ ...f.ffbcNumber, required: f.ffbcNumber.required || isSupporter }}
            value={applicant.ffbcNumber}
            error={fieldErrors['aff-applicant-ffbcNumber']}
            onChange={(v) => onChange('ffbcNumber', v)}
            inputProps={{ autoComplete: 'off', maxLength: 30, inputMode: 'numeric', enterKeyHint: 'next' }}
          />
        </div>
      )}
    </div>
  );
}
