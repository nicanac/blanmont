import Link from 'next/link';

/**
 * One footer link column. Every heading takes the height of two lines and sits on its rule
 * from the bottom, so the rules and the first links of the columns line up even when a
 * title ("Parcours & Sorties") wraps in a narrow column (#230).
 * `extra` appends one more entry after the links (the session-aware sign-in / sign-out slot, #301).
 */
export function FooterColumn({
  title,
  items,
  extra,
}: {
  title: string;
  items: { name: string; href: string }[];
  extra?: React.ReactNode;
}): React.JSX.Element {
  return (
    <div>
      <h3 className="flex min-h-11 items-end border-b border-ink pb-2 font-narrow text-xs font-bold uppercase leading-4 tracking-[0.1em] text-ink dark:border-snow-3 dark:text-snow">
        {title}
      </h3>
      <ul role="list" className="mt-3 space-y-2.5">
        {items.map((item) => (
          <li key={item.name}>
            <Link href={item.href} className={FOOTER_LINK_CLASS}>
              {item.name}
            </Link>
          </li>
        ))}
        {extra ? <li>{extra}</li> : null}
      </ul>
    </div>
  );
}

/** Link style shared by the footer columns and the session slot. `inline-flex min-h-6` makes the
 *  whole 24px line the tap target (WCAG 2.5.8), not just the 15px of the glyphs. */
export const FOOTER_LINK_CLASS =
  'inline-flex min-h-6 items-center text-sm leading-6 text-ink-2 underline-offset-[0.3em] transition-colors hover:text-brand hover:underline dark:text-snow-2 dark:hover:text-brand-soft';
