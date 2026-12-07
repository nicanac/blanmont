import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeftIcon } from '@heroicons/react/20/solid';
import { SheetHeader } from '../../components/carte/SheetHeader';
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
      {/* Same sheet as the inbox: this page is the next sheet of « Messages ». */}
      <SheetHeader
        sheet="Nouveau message"
        focus={{ x: 50, y: 50 }}
        title="Nouveau message"
        description="À qui voulez-vous écrire ? Choisissez un membre du club, la conversation s’ouvre aussitôt."
        actions={
          <Link
            href="/messages"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-snow-2 dark:hover:text-snow"
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            Messages
          </Link>
        }
      />
      <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <ContactPicker contacts={contacts} />
      </section>
    </div>
  );
}
