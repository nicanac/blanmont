import { createHmac, timingSafeEqual } from 'node:crypto';
import { isTagSignature } from './pointage-tag';

/**
 * Signature of a member's pointage tag (server only: the secret never reaches the browser).
 *
 * `POINTAGE_TAG_SECRET` (at least 32 random characters, e.g. `openssl rand -base64 48`) is the HMAC
 * key. Without it, or with a short one, nothing is signed and nothing verifies: the NFC scan
 * refuses every tag (fail closed). Changing the secret invalidates every tag already written.
 *
 * `epoch` (members/{id}/tagEpoch, app/lib/badge.ts) revokes one member's badges: epoch 0 signs
 * exactly what it always did, so tags already written keep working; a higher epoch signs something
 * else, so the older tags of that member stop verifying.
 */

/** A shorter key is treated as unset. */
export const MIN_TAG_SECRET_LENGTH = 32;

/** Domain separation: this key never signs anything else, and a format change bumps the version. */
const DOMAIN = 'blanmont:pointage-tag:v1:';

function configuredSecret(): string | null {
  const secret = process.env.POINTAGE_TAG_SECRET;
  return secret && secret.length >= MIN_TAG_SECRET_LENGTH ? secret : null;
}

export function isTagSigningConfigured(): boolean {
  return configuredSecret() !== null;
}

/** Signature of a member id (22 base64url characters), or `null` when no secret is configured. */
export function signMemberTag(
  memberId: string,
  secret: string | null = configuredSecret(),
  epoch = 0
): string | null {
  if (!secret) return null;
  // Member ids are [\w-]: the ":" cannot be part of one, so two (id, epoch) pairs never collide.
  const payload = epoch > 0 ? `${DOMAIN}${memberId}:e${epoch}` : `${DOMAIN}${memberId}`;
  return createHmac('sha256', secret).update(payload).digest().subarray(0, 16).toString('base64url');
}

export type TagCheck =
  | { ok: true }
  | { ok: false; reason: 'not-configured' | 'missing' | 'invalid' };

/** Checks a signature in constant time. Not configured is a refusal, never a pass. */
export function verifyMemberTag(
  memberId: string,
  sig: unknown,
  secret: string | null = configuredSecret(),
  epoch = 0
): TagCheck {
  if (!secret) return { ok: false, reason: 'not-configured' };
  if (sig === undefined || sig === null || sig === '') return { ok: false, reason: 'missing' };
  if (!isTagSignature(sig) || typeof memberId !== 'string' || !memberId) return { ok: false, reason: 'invalid' };

  const expected = Buffer.from(signMemberTag(memberId, secret, epoch) as string);
  const given = Buffer.from(sig);
  return given.length === expected.length && timingSafeEqual(given, expected)
    ? { ok: true }
    : { ok: false, reason: 'invalid' };
}
