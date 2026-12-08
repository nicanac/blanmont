import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ChatBubbleLeftRightIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { SheetHeader } from '../components/carte/SheetHeader';
import { MemberAvatar } from '../components/ui/MemberAvatar';
import Counter from '../components/reactbits/Counter';
import { buttonVariants } from '../components/ui/Button';
import { StarRow } from '../traces/[id]/FeedbackList';
import { getSessionUser } from '../lib/auth/session';
import { getFeedbackByMember, getTrace } from '../lib/firebase';
import { listInbox } from '../lib/firebase/messages';
import { getMessageContacts } from '../lib/messages/contacts';
import { formatMessageStamp } from '../lib/messages/format';
import { PHOTO_WIDTH } from '../lib/cloudinary-url';
import type { ConversationSummary } from '../lib/messages/model';
import type { Feedback } from '../types';
import { cn } from '../utils/cn';

/**
 * « Messages »: the signed-in member's private conversations, and, in the « Mes avis » tab, every
 * review they left on a trace (docs/messaging.md). Members only.
 */

export const metadata: Metadata = {
  title: 'Messages',
  robots: { index: false, follow: false },
};

type Tab = 'conversations' | 'avis';

interface ReviewWithTrace extends Feedback {
  traceName: string | null;
}

async function loadReviews(memberId: string): Promise<ReviewWithTrace[]> {
  const reviews = await getFeedbackByMember(memberId);
  const ids = [...new Set(reviews.map((r) => r.traceId).filter(Boolean))];
  const traces = await Promise.all(ids.map((id) => getTrace(id).catch(() => null)));
  const names = new Map(ids.map((id, i) => [id, traces[i]?.name ?? null]));
  return reviews.map((r) => ({ ...r, traceName: names.get(r.traceId) ?? null }));
}

function TabLink({
  href,
  current,
  count,
  children,
}: {
  href: string;
  current: boolean;
  count?: number;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Link
      href={href}
      aria-current={current ? 'page' : undefined}
      className={cn(
        'relative -mb-px inline-flex min-h-11 items-center gap-2 px-1 font-narrow text-sm font-bold uppercase tracking-[0.07em] transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
        // The current tab's underline plots in from the left (globals.css « Messages motion »).
        current
          ? 'tab-plot text-ink after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:origin-left after:bg-brand dark:text-snow'
          : 'text-ink-3 hover:text-ink dark:text-snow-3 dark:hover:text-snow'
      )}
    >
      {children}
      {count !== undefined && (
        <span className="tabular-nums font-normal text-ink-3 dark:text-snow-3">{count}</span>
      )}
    </Link>
  );
}

function ConversationList({
  items,
  selfId,
  now,
}: {
  items: ConversationSummary[];
  selfId: string;
  now: Date;
}): React.ReactElement {
  if (items.length === 0) {
    return (
      <div className="corner-ticks flex items-start gap-3 border border-line bg-white p-5 text-sm text-ink-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:[--tick:var(--color-snow-3)]">
        <ChatBubbleLeftRightIcon
          className="mt-0.5 size-5 shrink-0 text-ink-3 dark:text-snow-3"
          aria-hidden="true"
        />
        <p>
          Pas encore de conversation. Écrivez à un membre du peloton, ou répondez en privé à un avis
          sous un parcours.
        </p>
      </div>
    );
  }

  return (
    <div className="relative rounded-md border border-line bg-white dark:border-night-line dark:bg-night-2">
      {/* A route links the conversations' avatars like stops on the sheet (docs/messaging.md « Motion »). */}
      {items.length > 1 && (
        <span
          aria-hidden="true"
          className="stops-route pointer-events-none absolute inset-y-[38px] left-[37px] w-0.5 bg-brand/50 sm:inset-y-[42px] sm:left-[41px] dark:bg-brand-soft/50"
        />
      )}
      <ul className="divide-y divide-line dark:divide-night-line">
        {items.map((c, i) => {
          const unread = c.unread > 0;
          const preview = c.lastSenderId === selfId ? `Vous : ${c.lastText}` : c.lastText;
          return (
            <li key={c.otherId} className="row-rise" style={{ '--i': i } as React.CSSProperties}>
              <Link
                href={`/messages/${c.otherId}`}
                className="group flex items-center gap-3.5 p-4 transition-colors duration-150 hover:bg-paper-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:p-5 dark:hover:bg-night-3"
              >
                {/* The stop: ringed in Route Red while unread; it stamps under the pointer. */}
                <span
                  className={cn(
                    'relative shrink-0 rounded-md transition-transform duration-300 ease-(--ease-stamp) group-hover:scale-110 group-active:scale-100',
                    unread &&
                      'ring-2 ring-brand ring-offset-2 ring-offset-white dark:ring-brand-soft dark:ring-offset-night-2'
                  )}
                >
                  <MemberAvatar
                    name={c.otherName}
                    photoUrl={c.otherPhotoUrl}
                    width={PHOTO_WIDTH.avatar}
                    sizes="44px"
                    className="size-11 text-xs"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2
                      className={cn(
                        'truncate text-sm text-ink dark:text-snow',
                        unread ? 'font-bold' : 'font-semibold'
                      )}
                    >
                      {c.otherName}
                    </h2>
                    <time
                      dateTime={c.lastAt}
                      className="shrink-0 text-xs tabular-nums text-ink-3 dark:text-snow-3"
                    >
                      {formatMessageStamp(c.lastAt, now)}
                    </time>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between gap-3">
                    <p
                      className={cn(
                        'truncate text-sm',
                        unread ? 'text-ink dark:text-snow' : 'text-ink-2 dark:text-snow-2'
                      )}
                    >
                      {preview}
                    </p>
                    {unread && (
                      <span className="inline-flex min-w-6 shrink-0 items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-xs font-bold tabular-nums text-white">
                        {c.unread}
                        <span className="sr-only">
                          {c.unread > 1 ? ' messages non lus' : ' message non lu'}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ReviewList({ reviews }: { reviews: ReviewWithTrace[] }): React.ReactElement {
  if (reviews.length === 0) {
    return (
      <div className="corner-ticks flex items-start gap-3 border border-line bg-white p-5 text-sm text-ink-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:[--tick:var(--color-snow-3)]">
        <PencilSquareIcon
          className="mt-0.5 size-5 shrink-0 text-ink-3 dark:text-snow-3"
          aria-hidden="true"
        />
        <p>
          Vous n’avez encore laissé aucun avis. Ouvrez un{' '}
          <Link
            href="/traces"
            className="font-semibold text-brand underline-offset-4 hover:underline dark:text-brand-soft"
          >
            parcours du catalogue
          </Link>{' '}
          que vous avez roulé pour en donner un.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-line rounded-md border border-line bg-white dark:divide-night-line dark:border-night-line dark:bg-night-2">
      {reviews.map((r) => {
        const stamp = r.updatedAt || r.createdAt;
        return (
          <li key={r.id} className="space-y-1.5 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <h2 className="min-w-0 text-sm font-bold text-ink dark:text-snow">
                {r.traceName ? (
                  <Link
                    href={`/traces/${r.traceId}#feedback-form`}
                    className="underline-offset-4 hover:text-brand hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:hover:text-brand-soft"
                  >
                    {r.traceName}
                  </Link>
                ) : (
                  <span className="text-ink-3 dark:text-snow-3">Parcours retiré du catalogue</span>
                )}
              </h2>
              <StarRow rating={r.rating} />
            </div>
            {stamp && (
              <p className="text-xs tabular-nums text-ink-3 dark:text-snow-3">
                {r.updatedAt ? 'Modifié le ' : ''}
                <time dateTime={stamp}>{formatMessageStamp(stamp)}</time>
              </p>
            )}
            <p className="whitespace-pre-line break-words text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              {r.comment}
            </p>
          </li>
        );
      })}
    </ul>
  );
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
  const tab: Tab = vue === 'avis' ? 'avis' : 'conversations';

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
  const unread = conversations.reduce((sum, c) => sum + c.unread, 0);
  const now = new Date();

  return (
    <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <SheetHeader
        sheet="Messages"
        focus={{ x: 50, y: 50 }}
        title="Messages"
        description="Vos conversations privées avec les membres du club, et tous les avis que vous avez laissés sur les parcours."
        // The tabs already count conversations and reviews: the sheet keeps the one figure to act on.
        legend={[
          {
            term: 'Non lus',
            value: <Counter value={unread} locale="fr-BE" fontSize="1em" fontWeight="inherit" />,
          },
        ]}
        actions={
          <Link href="/messages/nouveau" className={buttonVariants({ variant: 'default' })}>
            <PencilSquareIcon className="size-4" aria-hidden="true" />
            Nouveau message
          </Link>
        }
      />

      <section className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <nav
          aria-label="Messages"
          className="mb-6 flex gap-6 border-b border-line dark:border-night-line"
        >
          <TabLink href="/messages" current={tab === 'conversations'} count={conversations.length}>
            Conversations
          </TabLink>
          <TabLink href="/messages?vue=avis" current={tab === 'avis'} count={reviews.length}>
            Mes avis parcours
          </TabLink>
        </nav>

        {tab === 'conversations' ? (
          <ConversationList items={conversations} selfId={session.id} now={now} />
        ) : (
          <ReviewList reviews={reviews} />
        )}
      </section>
    </div>
  );
}
