import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeftIcon } from '@heroicons/react/20/solid';
import { getSessionUser } from '../../lib/auth/session';
import { getMessageContacts } from '../../lib/messages/contacts';
import ContactPicker from './ContactPicker';

export const metadata: Metadata = {
  title: 'Nouveau message',
  robots: { index: false, follow: false },
};

/** Pick the member to write to; the conversation page opens on the chosen one. */
export default async function NewMessagePage(): Promise<React.ReactElement> {
  const session = await getSessionUser();
  if (!session) redirect(`/login?redirect=${encodeURIComponent('/messages/nouveau')}`);

  const contacts = await getMessageContacts(session.id);

  return (
    <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link
          href="/messages"
          className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-snow-2 dark:hover:text-snow"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          Messages
        </Link>
        <h1 className="font-semiwide text-2xl font-bold text-ink sm:text-3xl dark:text-snow">Nouveau message</h1>
        <p className="mt-2 text-sm text-ink-2 dark:text-snow-2">À qui voulez-vous écrire ?</p>
        <div className="mt-6">
          <ContactPicker contacts={contacts} />
        </div>
      </div>
    </div>
  );
}
