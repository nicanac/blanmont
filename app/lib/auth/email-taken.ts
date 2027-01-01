import type { Database } from 'firebase-admin/database';

/**
 * Refusal shown when an address already belongs to another member. The address is the sign-in name:
 * with two records on one address, the second member signs in as the first. Null when it is free.
 */
export async function emailTakenError(db: Database, email: unknown, exceptId?: string): Promise<string | null> {
  const target = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!target) return null;
  const members = ((await db.ref('members').once('value')).val() ?? {}) as Record<string, { email?: unknown; name?: unknown } | null>;
  const owner = Object.entries(members).find(
    ([id, m]) => id !== exceptId && typeof m?.email === 'string' && m.email.trim().toLowerCase() === target
  );
  if (!owner) return null;
  const name = typeof owner[1]?.name === 'string' && owner[1].name ? owner[1].name : 'un autre membre';
  return `Cette adresse e-mail est déjà celle de ${name}. Chaque membre se connecte avec sa propre adresse.`;
}
