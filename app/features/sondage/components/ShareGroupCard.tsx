import React from 'react';
import { ShareIcon } from '@heroicons/react/24/outline';
import { buttonVariants } from '@/app/components/ui/Button';

/** Figma 23:2597: previews the live poll summary and opens WhatsApp with it (the user picks the group). */
export default function ShareGroupCard({ message }: { message: string }): React.ReactElement {
  return (
    <section
      aria-labelledby="sondage-partage"
      className="mt-6 flex flex-col items-start gap-4 rounded-md border border-line bg-white p-5 sm:p-8 dark:border-night-line dark:bg-night-2"
    >
      <h2 id="sondage-partage" className="text-lg font-bold leading-[1.3] text-ink dark:text-snow">
        Prévenir le groupe
      </h2>
      <p className="text-sm text-ink-3 dark:text-snow-3">
        Un message, un lien : chacun vote directement dans le sondage.
      </p>
      <p className="w-full whitespace-pre-line break-words rounded-md border border-line bg-paper p-4 text-base leading-[1.6] text-ink-2 dark:border-night-line dark:bg-night-3 dark:text-snow-2">
        {/* WhatsApp renders *bold*; the preview shows the plain text. */}
        {message.replaceAll('*', '')}
      </p>
      <a
        // Not wa.me: its redirect turns 4-byte emoji (🚴, 📅…) into �.
        href={`https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: 'outline' })}
      >
        <ShareIcon className="size-4 shrink-0" aria-hidden="true" />
        Partager sur WhatsApp
      </a>
      <p className="text-xs leading-[1.4] text-ink-3 dark:text-snow-3">
        Ouvre WhatsApp avec le message et le lien du sondage.
      </p>
    </section>
  );
}
