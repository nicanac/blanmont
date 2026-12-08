import React from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeftIcon } from '@heroicons/react/20/solid';
import { MemberAvatar } from '../../components/ui/MemberAvatar';
import { FoldText } from '../../components/reactbits/FoldText';
import { getSessionUser } from '../../lib/auth/session';
import { getMember, getTrace } from '../../lib/firebase';
import { getThread, markConversationRead } from '../../lib/firebase/messages';
import { toContact } from '../../lib/messages/contacts';
import { isValidMemberId, isValidRecordId, type MessageTraceRef } from '../../lib/messages/model';
import { PHOTO_WIDTH } from '../../lib/cloudinary-url';
import Thread from './Thread';

type ConversationProps = {
  params: Promise<{ memberId: string }>;
  searchParams: Promise<{ trace?: string }>;
};

/** The tab says who the conversation is with; members only, never indexed. */
export async function generateMetadata(
  props: Pick<ConversationProps, 'params'>
): Promise<Metadata> {
  const session = await getSessionUser();
  if (!session || session.simulatedBy) {
    return {
      title: 'Messages',
      robots: { index: false, follow: false },
    };
  }
  const { memberId } = await props.params;
  const member = isValidMemberId(memberId) ? await getMember(memberId).catch(() => null) : null;
  return {
    title: member ? `${toContact({ ...member, id: memberId }).name} · Messages` : 'Messages',
    robots: { index: false, follow: false },
  };
}

/**
 * The conversation between the session member and `memberId`. `?trace=<id>` (« Répondre en
 * privé » under a review) attaches that trace to the next message.
 */
export default async function ConversationPage(
  props: ConversationProps
): Promise<React.ReactElement> {
  const [{ memberId }, { trace: traceParam }] = await Promise.all([
    props.params,
    props.searchParams,
  ]);
  const session = await getSessionUser();
  if (!session) redirect(`/login?redirect=${encodeURIComponent(`/messages/${memberId}`)}`);
  if (session.simulatedBy) {
    return (
      <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
        <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
          <Link
            href="/messages"
            className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-ink-2 hover:text-ink dark:text-snow-2 dark:hover:text-snow"
          >
            <ArrowLeftIcon className="size-4" aria-hidden="true" />
            Messages
          </Link>
          <div className="corner-ticks space-y-3 border border-line bg-white p-6 text-sm text-ink-2 dark:border-night-line dark:bg-night-2 dark:text-snow-2">
            <p className="font-semibold text-ink dark:text-snow">
              Conversation privée masquée en mode simulation
            </p>
            <p>
              Les échanges privés des membres restent confidentiels pendant une simulation « Voir en tant que… ».
            </p>
          </div>
        </div>
      </div>
    );
  }
  if (!isValidMemberId(memberId)) notFound();
  if (memberId === session.id) redirect('/messages');

  const member = await getMember(memberId);
  if (!member) notFound();
  // The conversation is keyed by the id in the URL (the one getMember just found).
  const other = toContact({ ...member, id: memberId });

  const [messages, trace] = await Promise.all([
    getThread(session.id, memberId),
    isValidRecordId(traceParam) ? getTrace(traceParam).catch(() => null) : Promise.resolve(null),
    // Marking read never stops the page (it is refused while an admin simulates the member).
    markConversationRead(session.id, memberId).catch(() => false),
  ]);
  const attached: MessageTraceRef | null = trace ? { id: trace.id, name: trace.name } : null;

  return (
    <div className="min-h-screen bg-paper transition-colors duration-200 dark:bg-night">
      <div className="mx-auto flex max-w-3xl flex-col px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href="/messages"
          className="mb-3 inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-ink-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand dark:text-snow-2 dark:hover:text-snow"
        >
          <ArrowLeftIcon className="size-4" aria-hidden="true" />
          Messages
        </Link>
        <header className="flex items-center gap-3 border-b border-line pb-4 dark:border-night-line">
          <MemberAvatar
            name={other.name}
            photoUrl={other.photoUrl}
            width={PHOTO_WIDTH.avatar}
            sizes="48px"
            className="header-stamp size-12 shrink-0 text-sm"
          />
          <h1 className="min-w-0 break-words font-semiwide text-xl font-bold text-ink sm:text-2xl dark:text-snow">
            <FoldText text={other.name} />
          </h1>
        </header>

        <Thread
          selfId={session.id}
          other={other}
          initialMessages={messages}
          initialTrace={attached}
        />
      </div>
    </div>
  );
}
