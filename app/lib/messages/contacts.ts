/**
 * Members as the messaging pages show them: name and photo only. Server only.
 */
import { getMembers } from '../firebase/members';
import type { Member } from '../../types';
import { isValidMemberId, type MessageContact } from './model';

export function toContact(member: Pick<Member, 'id' | 'name' | 'photoUrl'>): MessageContact {
  const contact: MessageContact = { id: member.id, name: member.name?.trim() || 'Membre du club' };
  if (member.photoUrl) contact.photoUrl = member.photoUrl;
  return contact;
}

/** Every member another member can write to, by name (the sender excluded). */
export async function getMessageContacts(excludeId?: string): Promise<MessageContact[]> {
  const members = await getMembers();
  return members
    .filter((m) => m.id !== excludeId && isValidMemberId(m.id) && m.name?.trim())
    .map(toContact)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
}
