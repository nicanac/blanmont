import type { Database as AdminDatabase } from 'firebase-admin/database';
import type { Database as ClientDatabase } from 'firebase/database';
import type { ContactRequest } from '../../types';
import { getAdminDatabase } from './admin';
import { get, getFirebaseDatabase, isMockMode, ref, remove, set, snapshotToArray, update } from './client';

export const MOCK_CONTACT_REQUESTS: ContactRequest[] = [
  {
    id: 'contact-req-1',
    fullName: 'Claire Vermeulen',
    email: 'claire.vermeulen@example.be',
    phone: '+32 472 18 45 90',
    topic: 'adhesion',
    subject: 'Cotisation et licence FFBC en cours de saison',
    message:
      'Bonjour, je souhaite rejoindre le club à partir de ce mois-ci. Comment fonctionne l’affiliation FFBC pour la saison en cours ?',
    status: 'new',
    createdAt: '2026-11-29T09:15:00.000Z',
  },
  {
    id: 'contact-req-2',
    fullName: 'Olivier Peeters',
    email: 'olivier.peeters@example.be',
    topic: 'equipement',
    subject: 'Disponibilité cuissard été taille L',
    message:
      'Bonjour, reste-t-il du stock pour les cuissards Gobik en taille L ou faut-il attendre la prochaine commande groupée ?',
    status: 'read',
    adminNotes: 'Vérifier le stock avec le trésorier avant de répondre.',
    createdAt: '2026-11-26T18:20:00.000Z',
    updatedAt: '2026-11-27T08:10:00.000Z',
  },
  {
    id: 'contact-req-3',
    fullName: 'Sophie Janssens',
    email: 'sophie.janssens@example.be',
    phone: '+32 495 33 12 04',
    topic: 'sortie',
    subject: 'Allure du groupe BC le samedi',
    message:
      'Bonjour l’équipe, quelle est la distance habituelle du groupe BC en hiver et roulez-vous sous pluie modérée ?',
    status: 'replied',
    adminNotes: 'Répondu par e-mail avec les horaires d’hiver (13h00).',
    repliedAt: '2026-11-23T11:40:00.000Z',
    repliedBy: 'Secrétaire',
    createdAt: '2026-11-22T15:05:00.000Z',
    updatedAt: '2026-11-23T11:40:00.000Z',
  },
];

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const cleaned: Partial<T> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) {
      (cleaned as Record<string, unknown>)[key] = value;
    }
  }
  return cleaned;
}

export async function createContactRequest(
  data: Omit<ContactRequest, 'id' | 'status' | 'createdAt'>
): Promise<ContactRequest> {
  const newId = `contact_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const trimmedPhone = data.phone?.trim();
  const record = stripUndefined({
    ...data,
    phone: trimmedPhone ? trimmedPhone : undefined,
    id: newId,
    status: 'new' as const,
    createdAt: new Date().toISOString(),
  }) as ContactRequest;

  if (isMockMode) {
    MOCK_CONTACT_REQUESTS.unshift(record);
    return record;
  }

  const db = typeof window === 'undefined' ? getAdminDatabase() : getFirebaseDatabase();
  if (typeof window === 'undefined') {
    await (db as AdminDatabase).ref(`contact-requests/${newId}`).set(record);
  } else {
    await set(ref(db as ClientDatabase, `contact-requests/${newId}`), record);
  }

  return record;
}

export async function getContactRequests(): Promise<ContactRequest[]> {
  if (isMockMode) {
    return [...MOCK_CONTACT_REQUESTS].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  try {
    const db = typeof window === 'undefined' ? getAdminDatabase() : getFirebaseDatabase();
    const snapshot =
      typeof window === 'undefined'
        ? await (db as AdminDatabase).ref('contact-requests').once('value')
        : await get(ref(db as ClientDatabase, 'contact-requests'));

    if (!snapshot.exists()) return [];

    const requests = snapshotToArray<ContactRequest>(snapshot);
    return requests.sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''));
  } catch (error) {
    console.error('Failed to fetch contact requests:', error);
    return [];
  }
}

export async function getContactRequestById(id: string): Promise<ContactRequest | null> {
  if (isMockMode) {
    const found = MOCK_CONTACT_REQUESTS.find((item) => item.id === id);
    return found ? { ...found } : null;
  }

  try {
    const db = typeof window === 'undefined' ? getAdminDatabase() : getFirebaseDatabase();
    const snapshot =
      typeof window === 'undefined'
        ? await (db as AdminDatabase).ref(`contact-requests/${id}`).once('value')
        : await get(ref(db as ClientDatabase, `contact-requests/${id}`));

    if (!snapshot.exists()) return null;
    const val = typeof snapshot.val === 'function' ? snapshot.val() : snapshot;
    return { id, ...val } as ContactRequest;
  } catch (error) {
    console.error(`Failed to fetch contact request ${id}:`, error);
    return null;
  }
}

export async function updateContactRequest(
  id: string,
  updates: Partial<Pick<ContactRequest, 'status' | 'adminNotes' | 'repliedAt' | 'repliedBy'>>
): Promise<boolean> {
  const now = new Date().toISOString();
  const payload = stripUndefined({
    ...updates,
    repliedAt:
      updates.status === 'replied' && !updates.repliedAt ? now : updates.repliedAt,
    updatedAt: now,
  });

  if (isMockMode) {
    const index = MOCK_CONTACT_REQUESTS.findIndex((item) => item.id === id);
    if (index < 0) return false;
    MOCK_CONTACT_REQUESTS[index] = {
      ...MOCK_CONTACT_REQUESTS[index],
      ...payload,
    };
    return true;
  }

  try {
    const db = typeof window === 'undefined' ? getAdminDatabase() : getFirebaseDatabase();
    if (typeof window === 'undefined') {
      await (db as AdminDatabase).ref(`contact-requests/${id}`).update(payload);
    } else {
      await update(ref(db as ClientDatabase, `contact-requests/${id}`), payload);
    }
    return true;
  } catch (error) {
    console.error(`Failed to update contact request ${id}:`, error);
    return false;
  }
}

export async function deleteContactRequest(id: string): Promise<boolean> {
  if (isMockMode) {
    const index = MOCK_CONTACT_REQUESTS.findIndex((item) => item.id === id);
    if (index < 0) return false;
    MOCK_CONTACT_REQUESTS.splice(index, 1);
    return true;
  }

  try {
    const db = typeof window === 'undefined' ? getAdminDatabase() : getFirebaseDatabase();
    if (typeof window === 'undefined') {
      await (db as AdminDatabase).ref(`contact-requests/${id}`).remove();
    } else {
      await remove(ref(db as ClientDatabase, `contact-requests/${id}`));
    }
    return true;
  } catch (error) {
    console.error(`Failed to delete contact request ${id}:`, error);
    return false;
  }
}
