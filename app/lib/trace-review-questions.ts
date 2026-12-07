/**
 * Quick multiple-choice questions asked with a route review (stars + comment).
 * All optional: a member can answer none, one or all of them. The answers are stored on the
 * feedback record as `answers: { <questionId>: <optionId> }`, and shown as chips on the review.
 *
 * Question and option ids are the stored values: never rename one, add a new id instead.
 */

export interface ReviewQuestionOption {
  id: string;
  /** Short enough to share a line with two others on a 360px phone. */
  label: string;
}

export interface ReviewQuestion {
  id: string;
  /** Legend of the form group. */
  label: string;
  /** Prefix of the chip shown on a published review. */
  short: string;
  options: readonly ReviewQuestionOption[];
}

export const REVIEW_QUESTIONS = [
  {
    id: 'surface',
    label: 'Revêtement',
    short: 'Revêtement',
    options: [
      { id: 'lisse', label: 'Lisse' },
      { id: 'correct', label: 'Correct' },
      { id: 'abime', label: 'Abîmé' },
    ],
  },
  {
    id: 'traffic',
    label: 'Circulation',
    short: 'Circulation',
    options: [
      { id: 'calme', label: 'Calme' },
      { id: 'moyenne', label: 'Moyenne' },
      { id: 'dense', label: 'Dense' },
    ],
  },
  {
    id: 'effort',
    label: 'Difficulté ressentie',
    short: 'Difficulté',
    options: [
      { id: 'facile', label: 'Plus facile' },
      { id: 'prevu', label: 'Comme prévu' },
      { id: 'dur', label: 'Plus dur' },
    ],
  },
] as const satisfies readonly ReviewQuestion[];

/** What is stored: only known question ids, each with a known option id. */
export type ReviewAnswers = Record<string, string>;

/** Name of the form field carrying the answer of a question. */
export const answerFieldName = (questionId: string): string => `q_${questionId}`;

/**
 * Reads the answers out of a submitted form. A missing, empty, unknown or tampered value is
 * dropped silently: the questions are optional, so a bad answer is just no answer.
 */
export function parseReviewAnswers(get: (field: string) => unknown): ReviewAnswers {
  const answers: ReviewAnswers = {};
  for (const question of REVIEW_QUESTIONS) {
    const value = get(answerFieldName(question.id));
    if (typeof value === 'string' && question.options.some((o) => o.id === value)) {
      answers[question.id] = value;
    }
  }
  return answers;
}

/** Same filter for what comes back from the database (an older or hand-edited record). */
export function sanitizeReviewAnswers(raw: unknown): ReviewAnswers {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  return parseReviewAnswers((field) => source[field.replace(/^q_/, '')]);
}

/** The answers of a review as display chips, in question order. */
export function describeReviewAnswers(
  raw: unknown
): { questionId: string; question: string; answer: string }[] {
  const answers = sanitizeReviewAnswers(raw);
  return REVIEW_QUESTIONS.flatMap((question) => {
    const optionId = answers[question.id];
    const option = question.options.find((o) => o.id === optionId);
    return option ? [{ questionId: question.id, question: question.short, answer: option.label }] : [];
  });
}
