'use client';

import * as React from 'react';
import { ArrowLeftIcon, CheckIcon, ExclamationTriangleIcon } from '@heroicons/react/24/outline';
import { Button } from './Button';
import { cn } from '@/app/utils/cn';

export interface StepperStepMeta {
  id: string;
  shortLabel: string;
  title: string;
  description?: string;
}

export interface StepperProgressProps {
  steps: ReadonlyArray<StepperStepMeta>;
  currentIndex: number;
  ariaLabel?: string;
  className?: string;
}

/**
 * Horizontal numbered stepper header modeled on StepwiseForm and styled in Carte IGN tokens.
 * On narrow containers only the active step shows its label; wide containers expand every label.
 */
export function StepperProgress({
  steps,
  currentIndex,
  ariaLabel = 'Progression du formulaire',
  className,
}: StepperProgressProps): React.ReactElement {
  return (
    <nav aria-label={ariaLabel} className={cn('mb-6', className)}>
      <ol className="stepper-list flex items-center">
        {steps.map((step, index) => {
          const isPast = index < currentIndex;
          const isCurrent = index === currentIndex;
          const isLast = index === steps.length - 1;

          return (
            <li
              key={step.id}
              aria-current={isCurrent ? 'step' : undefined}
              className={cn('flex items-center gap-2', !isLast && 'flex-1')}
            >
              <span
                className={cn(
                  'flex size-7 shrink-0 items-center justify-center rounded-full border-[1.5px] font-narrow text-xs font-extrabold tabular-nums transition-colors duration-300',
                  isPast &&
                    'border-brand bg-brand text-white dark:border-brand-soft dark:bg-brand-soft dark:text-night',
                  isCurrent &&
                    'border-brand bg-white text-brand ring-4 ring-brand/15 dark:border-brand-soft dark:bg-night-2 dark:text-brand-soft dark:ring-brand-soft/20',
                  !isPast &&
                    !isCurrent &&
                    'border-line-strong bg-paper text-ink-3 dark:border-night-line-strong dark:bg-night dark:text-snow-3'
                )}
              >
                {isPast ? (
                  <>
                    <CheckIcon className="size-3.5 stroke-[2.5]" aria-hidden="true" />
                    <span className="sr-only"> (terminée)</span>
                  </>
                ) : (
                  index + 1
                )}
              </span>

              <span
                className={cn(
                  'stepper-label font-narrow text-xs font-bold uppercase tracking-[0.06em]',
                  isCurrent ? 'text-ink dark:text-snow' : 'text-ink-3 dark:text-snow-3'
                )}
              >
                {step.shortLabel}
              </span>

              {!isLast && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'mx-2 h-0.5 min-w-3 flex-1 rounded-xs transition-colors duration-300',
                    isPast ? 'bg-brand dark:bg-brand-soft' : 'bg-line dark:bg-night-line'
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export interface StepperNavProps {
  showBack: boolean;
  onBack: () => void;
  primaryLabel: string;
  primaryRightIcon?: React.ComponentType<{ className?: string }>;
  submitting?: boolean;
}

/** Bottom navigation bar for a form step: optional Retour on the left, primary submit on the right. */
export function StepperNav({
  showBack,
  onBack,
  primaryLabel,
  primaryRightIcon,
  submitting = false,
}: StepperNavProps): React.ReactElement {
  return (
    <div className="stepper-nav mt-8 flex flex-wrap items-center gap-3 border-t border-line pt-6 dark:border-night-line">
      {showBack && (
        <Button type="button" variant="outline" onClick={onBack} leftIcon={ArrowLeftIcon}>
          Retour
        </Button>
      )}
      <Button type="submit" className="ml-auto" isLoading={submitting} rightIcon={primaryRightIcon}>
        {primaryLabel}
      </Button>
    </div>
  );
}

export interface StepperReviewItem {
  label: string;
  value?: string | null;
}

export interface StepperReviewSectionProps {
  title: string;
  onEdit: () => void;
  items: ReadonlyArray<StepperReviewItem>;
}

/** Grouped answer summary card with an explicit Modifier jump-back button. */
export function StepperReviewSection({
  title,
  onEdit,
  items,
}: StepperReviewSectionProps): React.ReactElement {
  return (
    <section className="rounded-md border border-line bg-paper p-4 dark:border-night-line dark:bg-night">
      <div className="flex items-center justify-between gap-3">
        <h4 className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink dark:text-snow">
          {title}
        </h4>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Modifier : ${title}`}
          className="min-h-8 cursor-pointer rounded-sm px-2 font-narrow text-xs font-bold uppercase tracking-[0.06em] text-brand-strong transition-colors hover:bg-brand-tint/60 dark:text-brand-soft dark:hover:bg-night-3"
        >
          Modifier
        </button>
      </div>
      <dl className="stepper-review-dl mt-3 grid gap-x-4 gap-y-2 text-sm">
        {items.map((item, idx) => {
          const empty = !item.value || !item.value.trim();
          return (
            <React.Fragment key={`${item.label}-${idx}`}>
              <dt className="text-ink-3 dark:text-snow-3">{item.label}</dt>
              <dd
                className={cn(
                  'min-w-0 break-words',
                  empty ? 'text-ink-3 dark:text-snow-3' : 'font-medium text-ink dark:text-snow'
                )}
              >
                {empty ? '—' : item.value}
              </dd>
            </React.Fragment>
          );
        })}
      </dl>
    </section>
  );
}

export interface StepperFieldErrorProps {
  id: string;
  message?: string;
}

/** Inline field error message with warning triangle icon and subtle slide-in animation. */
export function StepperFieldError({ id, message }: StepperFieldErrorProps): React.ReactElement | null {
  if (!message) return null;
  return (
    <p
      id={id}
      className="stepper-err-in mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-brand-strong dark:text-brand-soft"
    >
      <ExclamationTriangleIcon className="size-4 shrink-0" aria-hidden="true" />
      <span>{message}</span>
    </p>
  );
}
