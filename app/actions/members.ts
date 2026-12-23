'use server';

import { revalidatePath } from 'next/cache';
import type { CyclingGroup } from '../constants/cycling';
import { updateMemberPhoto } from '../lib/firebase';
import { uploadImageToCloudinary } from '../lib/cloudinary';
import { getSessionUser } from '../lib/auth/session';
import { signMemberTag } from '../lib/pointage-tag-server';
import { getTagEpoch } from '../lib/badge';
import { isBloodGroup } from '../lib/blood-group';
import { isPhoneNumber, PHONE_ERROR } from '../lib/phone';
import {
  UpdateMemberPhotoSchema,
  AppDashboardSchema,
  validateImageFile,
  safeValidate,
} from '../lib/validation';

/**
 * Server Action to update a member's profile photo.
 * Accepts either a raw URL (string) or a File object (via FormData).
 *
 * @param input - FormData or plain string URL.
 */
export async function updateProfilePhotoAction(input: string | FormData, memberId?: string) {
  // A Server Action is a public endpoint: both branches need a session, and only the member
  // themself or an admin may change a profile photo.
  const session = await getSessionUser();
  if (!session) {
    throw new Error('Vous devez être connecté.');
  }
  const assertCanEdit = (id: string): void => {
    if (session.id !== id && !session.isAdmin) {
      throw new Error('Action non autorisée pour ce profil.');
    }
  };

  let finalPhotoUrl = '';
  let targetMemberId = memberId;

  // Handle FormData (File Upload)
  if (input instanceof FormData) {
    const file = input.get('file') as File;
    targetMemberId = input.get('memberId') as string;

    if (!file || !targetMemberId) throw new Error('Invalid input');
    assertCanEdit(targetMemberId);

    const imageValidation = validateImageFile(file);
    if (!imageValidation.success) {
      throw new Error(imageValidation.error.issues.map(e => e.message).join(', '));
    }

    // Stored as the member framed it (the browser crops it to ≤ 1600 px): no incoming
    // transformation. The old 256 px face crop made every portrait blurry on /members (#260);
    // each page now asks Cloudinary for the size it shows (`cloudinaryRendition`).
    const result = await uploadImageToCloudinary(file, {
      folder: 'profiles',
      publicId: `profile-${targetMemberId}`,
      resourceType: 'auto',
      overwrite: true,
    });

    finalPhotoUrl = result.secure_url;
  }
  // Handle string URL (Legacy/Direct URL)
  else if (typeof input === 'string') {
    if (!targetMemberId) {
      throw new Error('Member ID required for URL update');
    }
    assertCanEdit(targetMemberId);
    finalPhotoUrl = input;
  }

  // Validate the final result
  const validation = safeValidate(UpdateMemberPhotoSchema, {
    memberId: targetMemberId,
    photoUrl: finalPhotoUrl,
  });

  if (!validation.success) {
    throw new Error(
      `Validation failed: ${validation.errors.map((e) => `${e.field}: ${e.message}`).join(', ')}`
    );
  }

  await updateMemberPhoto(validation.data.memberId, validation.data.photoUrl);
  revalidatePath('/profile');
  revalidatePath('/traces/[id]', 'page');
  return finalPhotoUrl;
}

/**
 * Server Action to retrieve the current logged-in member's full profile details (ICE, Cotisation, Group).
 */
export async function getMemberProfileAction() {
  const session = await getSessionUser();
  if (!session) return null;
  const { getAdminDatabase } = await import('../lib/firebase/admin');
  const db = getAdminDatabase();
  const snapshot = await db.ref(`members/${session.id}`).once('value');
  if (!snapshot.exists()) return null;
  const raw = { id: session.id, ...snapshot.val() };
  // « Voir en tant que… »: keep the profile UI readable without exposing health or emergency contacts.
  if (session.simulatedBy) {
    delete raw.bloodGroup;
    delete raw.iceContactName;
    delete raw.iceContactPhone;
    delete raw.iceRelationship;
  }
  return raw;
}

/**
 * Server Action: the signature of the logged-in member's own pointage tag (NFC tag and QR code of
 * the pass). Only ever signs the session's own member id, so a member cannot get another one's tag.
 * `null` when signed out, simulating another member, or when `POINTAGE_TAG_SECRET` is not configured.
 */
export async function getMemberPointageTagAction(): Promise<{ memberId: string; sig: string } | null> {
  const session = await getSessionUser();
  if (!session || session.simulatedBy) return null;
  // The signature follows the member's badge epoch: a revoked badge gets a new one (app/lib/badge.ts).
  const sig = signMemberTag(session.id, undefined, await getTagEpoch(session.id));
  return sig ? { memberId: session.id, sig } : null;
}

/**
 * Server Action for a logged-in member to update their own emergency contact (ICE) and phone.
 */
export async function updateMemberEmergencyAction(payload: {
  iceContactName?: string;
  iceContactPhone?: string;
  iceRelationship?: string;
  bloodGroup?: string;
  preferredGroup?: CyclingGroup;
  phone?: string;
  ffbcLicenseNumber?: string;
}): Promise<{ success: true } | { success: false; error: string }> {
  const session = await getSessionUser();
  if (!session) {
    throw new Error('Vous devez être connecté.');
  }

  const { getAdminDatabase } = await import('../lib/firebase/admin');
  const db = getAdminDatabase();
  // Server actions take any JSON: copy only the editable fields, never role/email/authUid.
  const allowed = ['iceContactName', 'iceContactPhone', 'iceRelationship', 'preferredGroup', 'phone', 'ffbcLicenseNumber'] as const;
  const changes = Object.fromEntries(
    allowed.filter((k) => typeof payload?.[k] === 'string').map((k) => [k, (payload[k] as string).slice(0, 200)])
  );
  // Returned, not thrown: production hides the message of an error thrown by an action.
  const wrongPhone = (['phone', 'iceContactPhone'] as const).filter((k) => changes[k]?.trim() && !isPhoneNumber(changes[k]));
  if (wrongPhone.length > 0) {
    // A number stored before this check stays: only a new wrong one is refused.
    const stored = ((await db.ref(`members/${session.id}`).once('value')).val() ?? {}) as Record<string, unknown>;
    const refused = wrongPhone.find((k) => changes[k] !== stored[k]);
    if (refused) {
      return { success: false, error: refused === 'phone' ? `Votre GSM : ${PHONE_ERROR}` : `Contact d’urgence : ${PHONE_ERROR}` };
    }
  }
  // Blood group: only a known value is kept; anything else (including "") clears it.
  const bloodGroup = typeof payload?.bloodGroup === 'string' ? (isBloodGroup(payload.bloodGroup) ? payload.bloodGroup : '') : undefined;
  await db.ref(`members/${session.id}`).update({
    ...changes,
    ...(bloodGroup === undefined ? {} : { bloodGroup }),
    updatedAt: new Date().toISOString(),
  });

  revalidatePath('/profile');
  revalidatePath('/profile/pass');
  return { success: true };
}

/**
 * Saves the signed-in member's phone-app dashboard (docs/pwa.md « Mon tableau »): the blocks shown
 * on /mon-tableau, in order. Only the member themself, only this field.
 */
export async function updateAppDashboardAction(
  input: unknown
): Promise<{ success: true } | { success: false; error: string }> {
  const session = await getSessionUser();
  if (!session) return { success: false, error: 'Vous devez être connecté.' };

  const validation = safeValidate(AppDashboardSchema, input);
  if (!validation.success) {
    return { success: false, error: validation.errors[0]?.message ?? 'Choix de blocs invalide.' };
  }

  const { getAdminDatabase } = await import('../lib/firebase/admin');
  await getAdminDatabase().ref(`members/${session.id}`).update({
    appDashboard: validation.data.widgets,
    updatedAt: new Date().toISOString(),
  });
  revalidatePath('/mon-tableau');
  return { success: true };
}
