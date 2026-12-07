'use server';

import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { submitMapPreview } from '../lib/firebase';
import {
  UploadMapPreviewSchema,
  GenerateMapPreviewSchema,
  validateFormData,
} from '../lib/validation';
import { getSessionUser } from '../lib/auth/session';
import { requireSectionAccess } from '../lib/auth/admin-access';
import { isKomootUrl, isWebPageUrl } from '../lib/urlUtils';
import { parseReviewAnswers } from '../lib/trace-review-questions';

/**
 * Server Action to manually upload a map preview image URL for a trace.
 * Revalidates the traces paths upon success.
 *
 * @param formData - FormData containing 'traceId' and 'imageUrl'.
 */
export async function uploadMapPreview(formData: FormData) {
  await requireSectionAccess('traces');
  const validation = validateFormData(formData, UploadMapPreviewSchema);

  if (!validation.success) {
    throw new Error(
      `Validation failed: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join(', ')}`
    );
  }

  const { traceId, imageUrl } = validation.data;
  if (isWebPageUrl(imageUrl)) {
    throw new Error("Cette URL pointe vers une page web et non vers une image directe.");
  }

  try {
    await submitMapPreview(traceId, imageUrl);
    revalidateTag?.('traces', { expire: 0 });
    revalidatePath(`/traces/${traceId}`);
    revalidatePath('/traces');
  } catch (error) {
    console.error('Failed to update map preview:', error);
    throw error;
  }

  redirect(`/traces/${traceId}`);
}

/**
 * Server Action to generate a map preview from the trace's Komoot URL or polyline.
 *
 * @param formData - FormData containing 'traceId'.
 */
export async function generateMapPreview(formData: FormData) {
  await requireSectionAccess('traces');
  const validation = validateFormData(formData, GenerateMapPreviewSchema);

  if (!validation.success) {
    throw new Error(
      `Validation failed: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join(', ')}`
    );
  }

  const { traceId } = validation.data;

  try {
    const { getTrace, getKomootImage, submitMapPreview } = await import('../lib/firebase');
    const { generateAndUploadTraceMapImage } = await import('../lib/trace-map-image');
    const trace = await getTrace(traceId);

    if (!trace) {
      throw new Error('Trace not found');
    }

    let imageUrl: string | undefined;
    if (trace.mapUrl && isKomootUrl(trace.mapUrl)) {
      imageUrl = await getKomootImage(trace.mapUrl);
    }

    if (!imageUrl && trace.polyline?.trim()) {
      imageUrl = await generateAndUploadTraceMapImage(traceId, trace.polyline);
    }

    if (!imageUrl) {
      throw new Error('Impossible de générer un aperçu cartographique pour ce parcours');
    }

    // 3. Save to Firebase
    await submitMapPreview(traceId, imageUrl);

    revalidateTag?.('traces', { expire: 0 });
    revalidatePath(`/traces/${traceId}`);
    revalidatePath('/traces');
  } catch (error) {
    console.error('Failed to auto-generate map preview:', error);
    throw error;
  }

  redirect(`/traces/${traceId}`);
}

export interface TraceReviewResult {
  ok: boolean;
  /** French message for the form when `ok` is false. */
  message?: string;
  /** True when the member already had a review on this route (it was updated). */
  updated?: boolean;
}

/**
 * Posts or updates the signed-in member's review of a route (/traces/[id]).
 * The author is always the session member: a member id or review id sent by the
 * browser is ignored, so nobody can post or overwrite a review in someone else's name.
 *
 * @param formData - FormData with 'traceId', 'rating' (1–5), 'comment' and the optional
 *   quick-question fields 'q_<question id>' (see trace-review-questions.ts).
 */
export async function submitTraceReview(formData: FormData): Promise<TraceReviewResult> {
  const session = await getSessionUser();
  if (!session) {
    return { ok: false, message: 'Connectez-vous pour donner votre avis.' };
  }

  const traceId = String(formData.get('traceId') ?? '');
  const rating = Number(formData.get('rating'));
  const comment = String(formData.get('comment') ?? '').trim();
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { ok: false, message: 'Choisissez une note de 1 à 5 étoiles.' };
  }
  if (!comment) {
    return { ok: false, message: 'Écrivez quelques mots sur le parcours.' };
  }
  if (comment.length > 1000) {
    return { ok: false, message: 'Votre avis dépasse 1 000 caractères.' };
  }

  const { getTrace, getFeedbackForTrace, submitFeedback, syncTraceRatingStats } = await import(
    '../lib/firebase'
  );
  const trace = await getTrace(traceId);
  if (!trace) {
    return { ok: false, message: 'Ce parcours n’existe plus.' };
  }

  try {
    let livePhotoUrl = session.photoUrl;
    try {
      const { getAdminDatabase } = await import('../lib/firebase/admin');
      const snapshot = await getAdminDatabase().ref(`members/${session.id}/photoUrl`).once('value');
      const storedPhoto: unknown = snapshot.val();
      if (typeof storedPhoto === 'string' && storedPhoto.trim()) {
        livePhotoUrl = storedPhoto;
      }
    } catch {
      // Keep the session photo when the member record cannot be read.
    }

    const existing = (await getFeedbackForTrace(trace.id)).find((f) => f.memberId === session.id);
    await submitFeedback(
      trace.id,
      session.id,
      rating,
      comment,
      existing?.id,
      { memberName: session.name, memberPhotoUrl: livePhotoUrl },
      parseReviewAnswers((field) => formData.get(field))
    );
    await syncTraceRatingStats?.(trace.id);
    revalidateTag?.('traces', { expire: 0 });
    revalidatePath('/traces');
    revalidatePath(`/traces/${trace.id}`);
    return { ok: true, updated: Boolean(existing) };
  } catch (error) {
    console.error('Failed to save trace review:', error);
    return { ok: false, message: 'Votre avis n’a pas pu être enregistré. Réessayez dans un instant.' };
  }
}
