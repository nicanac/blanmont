import React from 'react';
import type { Metadata } from 'next';
import { getContactRequests } from '@/app/lib/firebase/contact-requests';
import ContactsManager from './components/ContactsManager';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Messages de Contact | Administration CC Blanmont',
  description: 'Boîte de réception et suivi des messages envoyés via le formulaire de contact public.',
};

export default async function AdminContactsPage(): Promise<React.ReactElement> {
  const contacts = await getContactRequests();
  return <ContactsManager initialContacts={contacts} />;
}
