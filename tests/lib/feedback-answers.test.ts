import { beforeEach, describe, expect, it, vi } from 'vitest';

const saveRecord = vi.fn();
const updateRecord = vi.fn();

vi.mock('@/app/lib/firebase/client', () => ({
  isMockMode: false,
  snapshotToArray: vi.fn(() => []),
}));
vi.mock('@/app/lib/firebase/admin', () => ({
  getAdminDatabase: () => {
    throw new Error('no admin in unit tests');
  },
}));
vi.mock('@/app/lib/firebase/rtdbService', () => ({
  fetchCollection: vi.fn(async () => []),
  saveRecord: (...a: unknown[]) => saveRecord(...a),
  updateRecord: (...a: unknown[]) => updateRecord(...a),
  deleteRecord: vi.fn(),
}));

import { submitFeedback } from '@/app/lib/firebase/feedback';

describe('submitFeedback quick answers', () => {
  beforeEach(() => vi.clearAllMocks());

  it('stores the answers on a new review, only when there are some', async () => {
    await submitFeedback('trace_1', 'member_1', 4, 'Belle boucle', undefined, undefined, {
      surface: 'lisse',
    });
    expect(saveRecord.mock.calls[0][2]).toMatchObject({ answers: { surface: 'lisse' } });

    saveRecord.mockClear();
    await submitFeedback('trace_1', 'member_1', 4, 'Belle boucle', undefined, undefined, {});
    expect(saveRecord.mock.calls[0][2]).not.toHaveProperty('answers');
  });

  it('replaces the answers of an updated review, and clears them when none is left', async () => {
    await submitFeedback('trace_1', 'member_1', 5, 'Mieux en été', 'feedback_1', undefined, {
      traffic: 'calme',
    });
    expect(updateRecord).toHaveBeenLastCalledWith(
      'feedback',
      'feedback_1',
      expect.objectContaining({ answers: { traffic: 'calme' } })
    );

    await submitFeedback('trace_1', 'member_1', 5, 'Mieux en été', 'feedback_1', undefined, {});
    expect(updateRecord.mock.calls[1][2]).toHaveProperty('answers', null);
  });

  it('leaves saved answers alone when a caller does not pass any', async () => {
    await submitFeedback('trace_1', 'member_1', 5, 'Mieux en été', 'feedback_1');
    expect(updateRecord.mock.calls[0][2]).not.toHaveProperty('answers');
  });
});
