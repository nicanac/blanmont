import { Feedback } from '../../types';
import { isMockMode, snapshotToArray } from './client';
import {
  fetchCollection,
  saveRecord,
  updateRecord,
  deleteRecord,
} from './rtdbService';
import { SubmitFeedbackSchema, safeValidate } from '../validation';

function sortFeedbackNewestFirst(items: Feedback[]): Feedback[] {
  return [...items].sort((a, b) => {
    const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return dateB - dateA;
  });
}

/**
 * Fetches all feedback for a specific trace.
 * Uses an indexed RTDB query on the server when available, falling back to full collection filter.
 */
export const getFeedbackForTrace = async (traceId: string): Promise<Feedback[]> => {
  if (isMockMode || !traceId) {
    return [];
  }

  if (typeof window === 'undefined') {
    try {
      const { getAdminDatabase } = await import('./admin');
      const db = getAdminDatabase();
      const snap = await db
        .ref('feedback')
        .orderByChild('traceId')
        .equalTo(traceId)
        .once('value');
      if (snap.exists()) {
        return sortFeedbackNewestFirst(snapshotToArray<Feedback>(snap));
      }
      return [];
    } catch {
      // Fallback if RTDB .indexOn("traceId") is not configured or in unit test mocks.
    }
  }

  return fetchCollection<Feedback>('feedback', {
    filter: (f) => f.traceId === traceId,
    sort: (a, b) => {
      const dateA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const dateB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return dateB - dateA;
    },
  });
};

/**
 * Every trace review a member left, newest first (the « Mes avis » tab of /messages).
 * Same indexed-query-then-scan strategy as getFeedbackForTrace.
 */
export const getFeedbackByMember = async (memberId: string): Promise<Feedback[]> => {
  if (isMockMode || !memberId) {
    return [];
  }

  if (typeof window === 'undefined') {
    try {
      const { getAdminDatabase } = await import('./admin');
      const snap = await getAdminDatabase()
        .ref('feedback')
        .orderByChild('memberId')
        .equalTo(memberId)
        .once('value');
      return snap.exists() ? sortFeedbackNewestFirst(snapshotToArray<Feedback>(snap)) : [];
    } catch {
      // Fallback if RTDB .indexOn("memberId") is not configured or in unit test mocks.
    }
  }

  const all = await fetchCollection<Feedback>('feedback', { filter: (f) => f.memberId === memberId });
  return sortFeedbackNewestFirst(all);
};

/**
 * Submits or updates feedback for a trace.
 */
export const submitFeedback = async (
  traceId: string,
  memberId: string,
  rating: number,
  comment: string,
  feedbackId?: string,
  author?: { memberName?: string; memberPhotoUrl?: string },
  answers?: Record<string, string>
): Promise<void> => {
  const validation = safeValidate(SubmitFeedbackSchema, {
    traceId,
    memberId,
    rating,
    comment,
    feedbackId,
    answers,
  });

  if (!validation.success) {
    throw new Error(
      `Validation failed: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join(', ')}`
    );
  }

  const validData = validation.data;

  if (isMockMode) {
    console.log('Mock feedback submission:', validData);
    return;
  }

  let targetId = validData.feedbackId;

  // Check for existing feedback from this member
  if (!targetId && validData.memberId) {
    const existingFeedback = await getFeedbackForTrace(validData.traceId);
    const match = existingFeedback.find((f) => f.memberId === validData.memberId);
    if (match) {
      targetId = match.id;
    }
  }

  const authorFields: Record<string, unknown> = {};
  if (author?.memberName) authorFields.memberName = author.memberName;
  if (author?.memberPhotoUrl) authorFields.memberPhotoUrl = author.memberPhotoUrl;

  // Answers are optional. On an update, an empty set clears the ones saved before (null deletes
  // the key); callers that do not pass `answers` at all leave them untouched.
  const answered = Boolean(validData.answers && Object.keys(validData.answers).length > 0);

  if (targetId) {
    await updateRecord('feedback', targetId, {
      comment: validData.comment,
      rating: validData.rating,
      ...authorFields,
      ...(answers === undefined ? {} : { answers: answered ? validData.answers : null }),
      updatedAt: new Date().toISOString(),
    });
  } else {
    const newId = `feedback_${crypto.randomUUID().replace(/-/g, '')}`;
    await saveRecord('feedback', newId, {
      traceId: validData.traceId,
      memberId: validData.memberId,
      comment: validData.comment,
      rating: validData.rating,
      ...authorFields,
      ...(answered ? { answers: validData.answers } : {}),
      createdAt: new Date().toISOString(),
    });
  }
};

/**
 * Recomputes `reviewCount` and `averageRating` from `/feedback` and persists them on `/traces/<id>`.
 */
export const syncTraceRatingStats = async (traceId: string): Promise<void> => {
  if (isMockMode || !traceId) return;
  try {
    const list = await getFeedbackForTrace(traceId);
    const reviewCount = list.length;
    const sum = list.reduce((acc, f) => acc + (Number(f.rating) || 0), 0);
    const averageRating =
      reviewCount > 0 ? Math.round((sum / reviewCount) * 10) / 10 : null;

    await updateRecord('traces', traceId, {
      reviewCount,
      averageRating,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error(`Failed to sync rating stats for trace ${traceId}:`, error);
  }
};

/**
 * Deletes all feedback entries associated with a trace (cascade cleanup on trace delete).
 */
export const deleteFeedbackForTrace = async (traceId: string): Promise<void> => {
  if (isMockMode || !traceId) return;
  try {
    const list = await getFeedbackForTrace(traceId);
    await Promise.allSettled(list.map((fb) => deleteRecord('feedback', fb.id)));
  } catch (error) {
    console.error(`Failed to cascade-delete feedback for trace ${traceId}:`, error);
  }
};

/**
 * Deletes feedback.
 */
export const deleteFeedback = async (
  feedbackId: string
): Promise<{ success: boolean; error?: string }> => {
  if (isMockMode) {
    console.log('Mock delete feedback:', feedbackId);
    return { success: true };
  }

  try {
    await deleteRecord('feedback', feedbackId);
    return { success: true };
  } catch (error) {
    console.error('Failed to delete feedback:', error);
    return { success: false, error: String(error) };
  }
};

/**
 * Gets all feedback (for admin purposes).
 */
export const getAllFeedback = async (): Promise<Feedback[]> => {
  return fetchCollection<Feedback>('feedback');
};
