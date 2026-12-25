import React from 'react';
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionUser } from '../../lib/auth/session';
import { getMessageContacts } from '../../lib/messages/contacts';
import NewMessageView from './NewMessageView';

export const metadata: Metadata = {
  title: 'Nouveau message',
  robots: { index: false, follow: false },
};

/** Pick the member to write to; the conversation page opens on the chosen one. */
export default async function NewMessagePage(): Promise<React.ReactElement> {
  const session = await getSessionUser();
  if (!session) redirect(`/login?redirect=${encodeURIComponent('/messages/nouveau')}`);

  const contacts = await getMessageContacts(session.id);

  return <NewMessageView contacts={contacts} />;
}
