'use client';

import React, { useId } from 'react';
import {
  REVIEW_QUESTIONS,
  answerFieldName,
  type ReviewAnswers,
} from '@/app/lib/trace-review-questions';
import { cn } from '@/app/utils/cn';

export interface ReviewQuickQuestionsProps {
  value: ReviewAnswers;
  onChange: (next: ReviewAnswers) => void;
}

/**
 * The optional quick questions of a route review: one row of three choices per question.
 * Each choice is a toggle (a second tap clears it), so a member can skip any of them.
 * The answers travel in hidden `q_<question id>` fields of the surrounding form.
 */
export function ReviewQuickQuestions({
  value,
  onChange,
}: ReviewQuickQuestionsProps): React.ReactElement {
  const uid = useId();

  return (
    <div className="space-y-3">
      <p className="font-narrow text-legend font-bold uppercase tracking-[0.12em] text-ink-3 dark:text-snow-3">
        En un clic <span className="font-normal normal-case tracking-normal">· facultatif</span>
      </p>

      {REVIEW_QUESTIONS.map((question) => {
        const legendId = `${uid}-${question.id}`;
        const chosen = value[question.id];
        return (
          <div key={question.id} role="group" aria-labelledby={legendId} className="space-y-1.5">
            <p id={legendId} className="text-sm font-semibold text-ink dark:text-snow">
              {question.label}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {question.options.map((option) => {
                const selected = chosen === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => {
                      const next = { ...value };
                      if (selected) delete next[question.id];
                      else next[question.id] = option.id;
                      onChange(next);
                    }}
                    className={cn(
                      'min-h-11 cursor-pointer rounded-md border px-2 py-1.5 text-center text-sm font-semibold leading-tight transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand motion-reduce:transition-none',
                      selected
                        ? 'border-ink bg-ink text-white dark:border-snow dark:bg-snow dark:text-night'
                        : 'border-line bg-white text-ink-2 hover:border-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:border-snow-3'
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            {chosen && <input type="hidden" name={answerFieldName(question.id)} value={chosen} />}
          </div>
        );
      })}
    </div>
  );
}
