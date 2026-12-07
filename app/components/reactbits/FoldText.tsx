/**
 * Text that unfolds letter by letter from a hinge at its top edge, like a folded map sheet opened
 * along its crease.
 *
 * Adapted from React Bits `FoldText` (reactbits.dev, MIT + Commons Clause): the same split into
 * letters kept whole per word, the per-letter perspective and the top hinge. Two changes make it
 * ours: the crease shading is dropped (it paints the letters with a clipped gradient, and the
 * Carte IGN system has no gradient text), and the mount-only unfold runs as a CSS animation
 * (globals.css, « Messages motion ») instead of a GSAP timeline, so it needs no client JavaScript,
 * cannot flash the flat text before hydration, and is skipped under reduced motion. The full text
 * stays readable to assistive tech in one piece.
 */
import React from 'react';
import { cn } from '@/app/utils/cn';

export function FoldText({
  text,
  className,
}: {
  text: string;
  className?: string;
}): React.ReactElement {
  let index = 0;
  const words = text.split(/(\s+)/).map((part, w) => {
    if (!part) return null;
    if (/^\s+$/.test(part)) return part;
    return (
      <span key={w} className="inline-block whitespace-nowrap">
        {Array.from(part).map((char, c) => {
          const i = index++;
          return (
            <span key={c} className="inline-block [perspective:700px]">
              <span
                className="fold-char inline-block origin-top"
                style={{ '--i': i } as React.CSSProperties}
              >
                {char}
              </span>
            </span>
          );
        })}
      </span>
    );
  });

  return (
    <span className={cn('inline', className)}>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">{words}</span>
    </span>
  );
}
