'use client';

import React, { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { MapIcon, XMarkIcon } from '@heroicons/react/20/solid';
import { PaperAirplaneIcon } from '@heroicons/react/24/outline';
import { Button } from '@/app/components/ui/Button';
import { fieldClass, labelClass } from '@/app/components/ui/Field';
import { getThreadAction, sendMessageAction } from '@/app/actions/messages';
import {
  MESSAGE_MAX_LENGTH,
  type DirectMessage,
  type MessageContact,
  type MessageTraceRef,
} from '@/app/lib/messages/model';
import { formatDayHeading, formatMessageTime, messageDay } from '@/app/lib/messages/format';
import { cn } from '@/app/utils/cn';

/** New messages are fetched this often while the tab is visible (the RTDB is closed to browsers). */
const POLL_MS = 10_000;
/** Within this distance of the bottom, an incoming message keeps the log pinned to the bottom. */
const STICK_PX = 96;

/** Union by id, oldest first: a poll answered after a send never drops the message just sent. */
function mergeMessages(current: DirectMessage[], incoming: DirectMessage[]): DirectMessage[] {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
}

function TraceChip({ trace }: { trace: MessageTraceRef }): React.ReactElement {
  return (
    <Link
      href={`/traces/${trace.id}`}
      className="mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-sm border border-current/25 px-2 py-1 text-xs font-semibold underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
    >
      <MapIcon className="size-3.5 shrink-0" aria-hidden="true" />
      <span className="truncate">Parcours · {trace.name}</span>
    </Link>
  );
}

interface ThreadProps {
  selfId: string;
  other: MessageContact;
  initialMessages: DirectMessage[];
  /** Trace attached to the next message (« Répondre en privé » under a review). */
  initialTrace: MessageTraceRef | null;
}

export default function Thread({ selfId, other, initialMessages, initialTrace }: ThreadProps): React.ReactElement {
  const [messages, setMessages] = useState(initialMessages);
  const [trace, setTrace] = useState(initialTrace);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const logRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const stickToBottom = useRef(true);
  const inputId = useId();
  const errorId = useId();
  const hintId = useId();

  // Bottom of the conversation on open and whenever a message arrives while the reader is at the bottom.
  useLayoutEffect(() => {
    const log = logRef.current;
    if (log && stickToBottom.current) log.scrollTop = log.scrollHeight;
  }, [messages]);

  const onScroll = (): void => {
    const log = logRef.current;
    if (log) stickToBottom.current = log.scrollHeight - log.scrollTop - log.clientHeight < STICK_PX;
  };

  const refresh = useCallback(async () => {
    const result = await getThreadAction(other.id);
    if (result.ok) setMessages((current) => mergeMessages(current, result.messages));
  }, [other.id]);

  useEffect(() => {
    const tick = (): void => {
      if (document.visibilityState === 'visible') void refresh();
    };
    const timer = window.setInterval(tick, POLL_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  const send = (formData: FormData): void => {
    if (!text.trim()) {
      setError('Écrivez votre message.');
      textareaRef.current?.focus();
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await sendMessageAction(formData);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      stickToBottom.current = true;
      setMessages((current) => mergeMessages(current, [result.message]));
      setText('');
      setTrace(null);
      textareaRef.current?.focus();
    });
  };

  // Enter sends on a keyboard (Shift+Enter goes to the line); never while an IME is composing.
  // On a touch screen Enter stays a new line and the button sends.
  const onKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== 'Enter' || event.shiftKey) return;
    if (window.matchMedia('(pointer: coarse)').matches) return;
    event.preventDefault();
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    formRef.current?.requestSubmit();
  };

  let lastDay = '';
  const items: React.ReactNode[] = [];
  for (const m of messages) {
    const day = messageDay(m.createdAt);
    if (day && day !== lastDay) {
      lastDay = day;
      items.push(
        <li key={`day-${day}`} className="flex items-center gap-3 py-2">
          <span className="h-px flex-1 bg-line dark:bg-night-line" aria-hidden="true" />
          <span className="font-narrow text-xs font-bold uppercase tracking-[0.08em] text-ink-3 dark:text-snow-3">
            {formatDayHeading(day)}
          </span>
          <span className="h-px flex-1 bg-line dark:bg-night-line" aria-hidden="true" />
        </li>
      );
    }
    const own = m.senderId === selfId;
    items.push(
      <li key={m.id} className={cn('flex', own ? 'justify-end' : 'justify-start')}>
        <div
          className={cn(
            'max-w-[85%] rounded-md px-3.5 py-2.5 sm:max-w-[75%]',
            own
              ? 'bg-ink text-white dark:bg-snow dark:text-night'
              : 'border border-line bg-white text-ink dark:border-night-line dark:bg-night-2 dark:text-snow'
          )}
        >
          <span className="sr-only">{own ? 'Vous' : other.name} : </span>
          {m.trace && <TraceChip trace={m.trace} />}
          {m.text && <p className="whitespace-pre-line break-words text-sm leading-relaxed">{m.text}</p>}
          <time
            dateTime={m.createdAt}
            className={cn(
              'mt-1 block text-right text-legend tabular-nums',
              own ? 'text-white/70 dark:text-night/70' : 'text-ink-3 dark:text-snow-3'
            )}
          >
            {formatMessageTime(m.createdAt)}
          </time>
        </div>
      </li>
    );
  }

  const remaining = MESSAGE_MAX_LENGTH - text.length;

  return (
    <>
      <div
        ref={logRef}
        onScroll={onScroll}
        role="log"
        aria-label={`Conversation avec ${other.name}`}
        tabIndex={0}
        className="mt-4 h-[min(60dvh,36rem)] min-h-64 overflow-y-auto overscroll-contain rounded-md border border-line bg-paper-2 p-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:p-4 dark:border-night-line dark:bg-night"
      >
        {messages.length === 0 ? (
          <p className="flex h-full items-center justify-center px-6 text-center text-sm text-ink-2 dark:text-snow-2">
            Aucun message pour l’instant. Écrivez le premier à {other.name}.
          </p>
        ) : (
          <ol className="space-y-2">{items}</ol>
        )}
      </div>

      <form ref={formRef} action={send} className="mt-4" noValidate>
        <input type="hidden" name="recipientId" value={other.id} />
        {trace && <input type="hidden" name="traceId" value={trace.id} />}

        <label htmlFor={inputId} className={labelClass}>
          Message à {other.name}
        </label>

        {trace && (
          <div className="mb-2 flex items-center gap-2 rounded-sm border border-line bg-white py-1 pl-2.5 pr-1 text-xs font-semibold text-ink dark:border-night-line dark:bg-night-2 dark:text-snow">
            <MapIcon className="size-3.5 shrink-0 text-brand dark:text-brand-soft" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate">À propos du parcours {trace.name}</span>
            <button
              type="button"
              onClick={() => setTrace(null)}
              aria-label={`Ne plus joindre le parcours ${trace.name}`}
              className="inline-flex size-9 items-center justify-center rounded-sm text-ink-3 hover:bg-paper-2 hover:text-ink focus-visible:outline-2 focus-visible:outline-brand dark:text-snow-3 dark:hover:bg-night-3 dark:hover:text-snow"
            >
              <XMarkIcon className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="flex items-end gap-2">
          <textarea
            ref={textareaRef}
            id={inputId}
            name="text"
            rows={2}
            value={text}
            maxLength={MESSAGE_MAX_LENGTH}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            onKeyDown={onKeyDown}
            enterKeyHint="send"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            className={cn(fieldClass, 'min-h-[2lh] max-h-[8lh] resize-none [field-sizing:content]')}
          />
          <Button type="submit" isLoading={pending} className="shrink-0">
            {!pending && <PaperAirplaneIcon className="size-4" aria-hidden="true" />}
            Envoyer
          </Button>
        </div>

        <div className="mt-1.5 flex justify-between gap-3 text-xs text-ink-3 dark:text-snow-3">
          <p id={hintId} className="hidden [@media(pointer:fine)]:block">
            Entrée pour envoyer, Maj+Entrée pour aller à la ligne.
          </p>
          {remaining < 200 && (
            <p className="ml-auto tabular-nums" aria-live="polite">
              {remaining} caractère{remaining === 1 ? '' : 's'} restant{remaining === 1 ? '' : 's'}
            </p>
          )}
        </div>
        <p id={errorId} role="alert" className="mt-1 text-sm font-semibold text-brand-strong dark:text-brand-soft">
          {error}
        </p>
      </form>
    </>
  );
}
