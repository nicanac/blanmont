import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { SheetHeader } from '../components/carte/SheetHeader';
import { buttonVariants } from '../components/ui/Button';
import { getSessionUser } from '../lib/auth/session';
import { getFeedbackByMember, getTrace } from '../lib/firebase';
import { listInbox } from '../lib/firebase/messages';
import { getMessageContacts } from '../lib/messages/contacts';
import type { ConversationSummary } from '../lib/messages/model';
import MessagesView, { type MessagesTab, type ReviewWithTrace } from './MessagesView';

/**
 * « Messages »: the signed-in member's private conversations, and, in the « Mes avis » tab, every
 * review they left on a trace (docs/messaging.md). Members only.
 */

export const metadata: Metadata = {
  title: 'Messages',
  robots: { index: false, follow: false },
};

async function loadReviews(memberId: string): Promise<ReviewWithTrace[]> {
  const reviews = await getFeedbackByMember(memberId);
  const ids = [...new Set(reviews.map((r) => r.traceId).filter(Boolean))];
  const traces = await Promise.all(ids.map((id) => getTrace(id).catch(() => null)));
  const names = new Map(ids.map((id, i) => [id, traces[i]?.name ?? null]));
  return reviews.map((r) => ({ ...r, traceName: names.get(r.traceId) ?? null }));
}

export default async function MessagesPage(props: {
  searchParams: Promise<{ vue?: string }>;
}): Promise<React.ReactElement> {
  const session = await getSessionUser();
  if (!session) redirect(`/login?redirect=${encodeURIComponent('/messages')}`);

  if (session.simulatedBy) {
    return (
      <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
        <SheetHeader
          sheet="Messages"
          focus={{ x: 50, y: 50 }}
          title="Messages"
          description="Messagerie privée masquée pendant une simulation « Voir en tant que… »."
        />
        <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
          <div className="corner-ticks space-y-3 border border-line bg-white p-6 text-sm text-ink-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2">
            <p className="font-semibold text-ink dark:text-snow">
              Messagerie privée inaccessible en mode simulation
            </p>
            <p>
              Par respect pour la vie privée des membres, les conversations privées ne sont pas consultables avec « Voir en tant que… ».
            </p>
            <Link href="/admin/acces" className={buttonVariants({ variant: 'default' })}>
              Retourner à la gestion des accès
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const { vue } = await props.searchParams;
  const tab: MessagesTab = vue === 'avis' ? 'avis' : 'conversations';

  const [inbox, contacts, reviews] = await Promise.all([
    listInbox(session.id),
    getMessageContacts(),
    loadReviews(session.id),
  ]);
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const conversations: ConversationSummary[] = inbox.map((entry) => {
    const other = byId.get(entry.otherId);
    return { ...entry, otherName: other?.name ?? 'Ancien membre', otherPhotoUrl: other?.photoUrl };
  });

  return (
    <MessagesView
      conversations={conversations}
      reviews={reviews}
      selfId={session.id}
      tab={tab}
      now={new Date()}
    />
  );
}
