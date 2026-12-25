import React from 'react';
import Link from 'next/link';
import { ArrowLeftIcon } from '@heroicons/react/20/solid';
import { MemberAvatar } from '../../components/ui/MemberAvatar';
import { FoldText } from '../../components/reactbits/FoldText';
import { PHOTO_WIDTH } from '../../lib/cloudinary-url';
import type { DirectMessage, MessageContact, MessageTraceRef } from '../../lib/messages/model';
import Thread from './Thread';

/** One conversation from data already read: the page and the practice of « Le Brevet » print the same one. */
export default function ConversationView({
  selfId,
  other,
  messages,
  attached,
}: {
  selfId: string;
  other: MessageContact;
  messages: DirectMessage[];
  /** Trace attached to the next message (« Répondre en privé » under a review). */
  attached: MessageTraceRef | null;
}): React.ReactElement {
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
          selfId={selfId}
          other={other}
          initialMessages={messages}
          initialTrace={attached}
        />
      </div>
    </div>
  );
}
