import { describe, expect, it } from 'vitest';
import {
  REVIEW_QUESTIONS,
  describeReviewAnswers,
  parseReviewAnswers,
  sanitizeReviewAnswers,
} from '@/app/lib/trace-review-questions';

describe('trace review quick questions', () => {
  it('asks at most three questions, each with a few short choices', () => {
    expect(REVIEW_QUESTIONS.length).toBeLessThanOrEqual(3);
    for (const q of REVIEW_QUESTIONS) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(new Set(q.options.map((o) => o.id)).size).toBe(q.options.length);
    }
  });

  it('reads the answers of a submitted form', () => {
    const fields: Record<string, string> = { q_surface: 'lisse', q_traffic: 'dense' };
    expect(parseReviewAnswers((f) => fields[f])).toEqual({ surface: 'lisse', traffic: 'dense' });
  });

  it('treats no answer at all as a valid, empty review', () => {
    expect(parseReviewAnswers(() => null)).toEqual({});
    expect(parseReviewAnswers(() => '')).toEqual({});
  });

  it('drops unknown options, unknown questions and non-text values', () => {
    const fields: Record<string, unknown> = {
      q_surface: 'inconnu',
      q_traffic: 42,
      q_effort: 'dur',
      q_other: 'calme',
    };
    expect(parseReviewAnswers((f) => fields[f])).toEqual({ effort: 'dur' });
  });

  it('cleans what comes back from the database', () => {
    expect(sanitizeReviewAnswers({ surface: 'abime', traffic: 'x', extra: 'y' })).toEqual({
      surface: 'abime',
    });
    expect(sanitizeReviewAnswers(undefined)).toEqual({});
    expect(sanitizeReviewAnswers('lisse')).toEqual({});
  });

  it('describes the answers as chips, in question order', () => {
    expect(describeReviewAnswers({ effort: 'prevu', surface: 'correct' })).toEqual([
      { questionId: 'surface', question: 'Revêtement', answer: 'Correct' },
      { questionId: 'effort', question: 'Difficulté', answer: 'Comme prévu' },
    ]);
    expect(describeReviewAnswers(undefined)).toEqual([]);
  });
});
