import React from 'react';
import { cn } from '@/app/utils/cn';
import type { GarmentId } from '@/app/lib/ride-outfit';

/**
 * Clothing and kit symbols for the outfit guide, drawn like the sheet's weather glyphs:
 * 24 px box, one 1.6 stroke, round caps, `currentColor`. Thermal variants add the
 * horizontal hatching the map uses for dense areas.
 */

const JERSEY_SS = 'M8.5 4 4.5 6.6l1.8 3.3 1.9-1V20h7.6V8.9l1.9 1 1.8-3.3L15.5 4c-.6 1.3-1.9 2-3.5 2s-2.9-.7-3.5-2Z';
const JERSEY_LS =
  'M8.5 4 5.2 6 3.4 17.5h2.4L8 10.2V20h8v-9.8l2.2 7.3h2.4L18.8 6l-3.3-2c-.6 1.3-1.9 2-3.5 2s-2.9-.7-3.5-2Z';
const GLOVE =
  'M8.5 20.5v-6l-2.3-2.9a1 1 0 0 1 1.5-1.3l1.3 1.3V5.5a1 1 0 0 1 2 0V10 4.5a1 1 0 0 1 2 0V10 5.3a1 1 0 0 1 2 0v5.2V7a1 1 0 0 1 2 0v7.5c0 3.3-1.8 6-4.4 6Z';
const TIGHTS = 'M7 3.5h10l-.8 17h-3.1L12 9.5l-1.1 11H7.8Z';
const BOOT = 'M7 3.5h5v9.3l6.2 2.4c1 .4 1.6 1.3 1.6 2.4v1.9H5.6l.9-6.7Z';

const paths: Record<GarmentId, React.ReactNode> = {
  'maillot-leger': (
    <>
      <path d={JERSEY_SS} />
      <path d="M10 12h.01M14 12h.01M12 15h.01M10 18h.01M14 18h.01" />
    </>
  ),
  'maillot-mc': (
    <>
      <path d={JERSEY_SS} />
      <path d="M12 6v14" />
    </>
  ),
  'maillot-ml': (
    <>
      <path d={JERSEY_LS} />
      <path d="M12 6v14" />
    </>
  ),
  'maillot-thermique': (
    <>
      <path d={JERSEY_LS} />
      <path d="M9.5 11h5M9.5 14h5M9.5 17h5" />
    </>
  ),
  'sous-maillot': (
    <>
      <path d="M9 3.5v3c0 1.3-2 2.2-2 4.5v9.5h10V11c0-2.3-2-3.2-2-4.5v-3" />
      <path d="M9 6.8c1.5 1.3 4.5 1.3 6 0" />
    </>
  ),
  'sous-maillot-thermique': (
    <>
      <path d="M9 3.5v3c0 1.3-2 2.2-2 4.5v9.5h10V11c0-2.3-2-3.2-2-4.5v-3" />
      <path d="M9 6.8c1.5 1.3 4.5 1.3 6 0M9.5 12h5M9.5 15h5M9.5 18h5" />
    </>
  ),
  manchettes: (
    <>
      <path d="m5 4 3.2-.3 1.6 16.6-2.6.2Z" />
      <path d="m19 4-3.2-.3-1.6 16.6 2.6.2Z" />
      <path d="m5.4 6.5 3-.3M18.6 6.5l-3-.3" />
    </>
  ),
  gilet: (
    <>
      <path d="M8.5 4 6.4 5.6c.9 1.5 1 3.4.3 5V20h10.6v-9.4c-.7-1.6-.6-3.5.3-5L15.5 4c-.6 1.3-1.9 2-3.5 2s-2.9-.7-3.5-2Z" />
      <path d="M12 6v14" />
    </>
  ),
  'veste-coupe-vent': (
    <>
      <path d={JERSEY_LS} />
      <path d="M12 6v14M9.2 4.3 12 6l2.8-1.7" />
      <path d="M5 13.5 3.8 12.8M19 13.5l1.2-.7" />
    </>
  ),
  'veste-hiver': (
    <>
      <path d={JERSEY_LS} />
      <path d="M9.2 3.2h5.6v2.5L12 6.6 9.2 5.7Z" />
      <path d="M12 6.6V20M8.5 11h7M8.5 14.5h7M8.5 18h7" />
    </>
  ),
  'veste-pluie': (
    <>
      <path d={JERSEY_LS} />
      <path d="M9 4.4c0-1.8 1.3-2.9 3-2.9s3 1.1 3 2.9" />
      <path d="M12 6v14" />
      <path d="M17.6 1.8c.7 1 1.2 1.7 1.2 2.3a1.2 1.2 0 0 1-2.4 0c0-.6.5-1.3 1.2-2.3Z" />
    </>
  ),
  cuissard: (
    <>
      <path d="M9.2 2.8 9 9M14.8 2.8 15 9" />
      <path d="M6.8 9h10.4l1.1 7.6h-4.9L12 12.3l-1.4 4.3H5.7Z" />
    </>
  ),
  genouilleres: (
    <>
      <path d="M6 7.5h4l-.3 9H6.3ZM14 7.5h4l-.3 9h-3.4Z" />
      <path d="M6.6 11.5h2.8M14.6 11.5h2.8" />
    </>
  ),
  jambieres: (
    <>
      <path d="M5.5 3.5h4.2l-.6 17H6.4ZM14.3 3.5h4.2l-.9 17h-2.7Z" />
      <path d="M5.8 6h3.8M14.4 6h3.8" />
    </>
  ),
  collant: <path d={TIGHTS} />,
  'collant-thermique': (
    <>
      <path d={TIGHTS} />
      <path d="M8 7h8M8.2 11h2.6M13.2 11h2.6M8.4 15h2.2M13.4 15h2.2" />
    </>
  ),
  mitaines: (
    <>
      <path d="M8.5 20.5v-6l-2.3-2.9a1 1 0 0 1 1.5-1.3l1.3 1.3V9h8v5.5c0 3.3-1.8 6-4.4 6Z" />
      <path d="M10.5 9V7.5M12.5 9V7M14.5 9V7.5M16.5 9V8" />
    </>
  ),
  'gants-fins': <path d={GLOVE} />,
  'gants-hiver': (
    <>
      <path d={GLOVE} />
      <path d="M8.5 17.5h8" />
    </>
  ),
  'gants-homard': (
    <>
      <path d="M8 20.5v-8.2c0-2.8.7-7 3-7 1.6 0 2 1.9 2 3.3 0-1.4.5-3.3 2.2-3.3 2 0 2.4 3.5 2.4 6.2V14c0 3.8-2.1 6.5-4.8 6.5Z" />
      <path d="M13 8.6v4M8 17.5h9.4" />
      <path d="m8 13.2-2.1-1.6a1 1 0 0 0-1.3 1.5L8 16" />
    </>
  ),
  socquettes: <path d="M8 8h5v5.2l5.4 2.2c1 .4 1.4 1.2 1.4 2.2v.9H7.2c-.8 0-1.3-.6-1.2-1.4Z" />,
  'chaussettes-laine': (
    <>
      <path d={BOOT} />
      <path d="M7.2 6h4.6M7.1 8.5h4.8" />
    </>
  ),
  'couvre-orteils': (
    <>
      <path d="M4.5 19.5h15v-1.8c0-1.1-.6-2-1.6-2.4L12 13l-6.5.2Z" />
      <path d="M12 13v6.5" />
    </>
  ),
  'couvre-chaussures': (
    <>
      <path d={BOOT} />
      <path d="M12 3.5v16" />
    </>
  ),
  bandeau: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M4.8 10.2c4.6-1.4 9.8-1.4 14.4 0M4.6 13.6c4.8-1.4 10-1.4 14.8 0" />
    </>
  ),
  'sous-casque': (
    <>
      <path d="M4.5 16V12a7.5 7.5 0 0 1 15 0v4" />
      <path d="M4.5 16h3.2v-3.2M19.5 16h-3.2v-3.2" />
      <path d="M8 8.5c2.6-1.3 5.4-1.3 8 0" />
    </>
  ),
  casquette: (
    <>
      <path d="M5 15a7 7 0 0 1 14 0Z" />
      <path d="M5 15h-.5c-.6 2 3 3 7.5 3s8-.6 9-2l-2-1" />
    </>
  ),
  'tour-de-cou': (
    <>
      <ellipse cx="12" cy="6" rx="5.5" ry="2" />
      <path d="M6.5 6v11c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V6" />
      <path d="M6.5 11.5c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2" />
    </>
  ),
  'lunettes-solaires': (
    <>
      <path
        d="M3 9.5h7.5l-.6 3.7a2.5 2.5 0 0 1-2.5 2.1H6.2a2.5 2.5 0 0 1-2.5-2.2ZM13.5 9.5H21l-.7 3.6a2.5 2.5 0 0 1-2.5 2.2h-1.2a2.5 2.5 0 0 1-2.5-2.1Z"
        className="fill-current"
      />
      <path d="M10.5 10.2c1-.6 2-.6 3 0" />
    </>
  ),
  'lunettes-claires': (
    <>
      <path d="M3 9.5h7.5l-.6 3.7a2.5 2.5 0 0 1-2.5 2.1H6.2a2.5 2.5 0 0 1-2.5-2.2ZM13.5 9.5H21l-.7 3.6a2.5 2.5 0 0 1-2.5 2.2h-1.2a2.5 2.5 0 0 1-2.5-2.1Z" />
      <path d="M10.5 10.2c1-.6 2-.6 3 0M5.5 11.2l1.4-.9M15.8 11.2l1.4-.9" />
    </>
  ),
  'creme-solaire': (
    <>
      <path d="M9 7h6l.9 12.2a1.2 1.2 0 0 1-1.2 1.3H9.3a1.2 1.2 0 0 1-1.2-1.3Z" />
      <path d="M10.2 7V4.5h3.6V7" />
      <circle cx="12" cy="13" r="1.8" />
    </>
  ),
  eclairage: (
    <>
      <rect x="3.5" y="9" width="8" height="6" rx="1.5" />
      <path d="M11.5 10.5 13 9.8v4.4l-1.5-.7" />
      <path d="M15.5 9 20 7M15.5 12H21M15.5 15l4.5 2" />
    </>
  ),
  'garde-boue': (
    <>
      <circle cx="12" cy="15" r="6" />
      <path d="M3.8 15a8.2 8.2 0 0 1 16.4 0" />
      <path d="M12 15h.01" />
    </>
  ),
  bidons: (
    <>
      <path d="M8.5 8.5c0-1.3 1-2 2-2.3V4.5h3v1.7c1 .3 2 1 2 2.3v11a1.5 1.5 0 0 1-1.5 1.5h-4A1.5 1.5 0 0 1 8.5 19.5Z" />
      <path d="M11.2 4.5 11 2.5h2l-.2 2M8.5 12h7" />
    </>
  ),
};

interface GarmentGlyphProps {
  id: GarmentId;
  className?: string;
}

export function GarmentGlyph({ id, className }: GarmentGlyphProps): React.ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('size-5 shrink-0', className)}
      aria-hidden="true"
      focusable="false"
    >
      {paths[id]}
    </svg>
  );
}

/** The locker-room hanger that heads the outfit guide. */
export function HangerGlyph({ className }: { className?: string }): React.ReactElement {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cn('size-5 shrink-0', className)}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M10 6.5a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2V11" />
      <path d="M12 11 3.4 16.6c-.7.5-.4 1.4.4 1.4h16.4c.8 0 1.1-.9.4-1.4Z" />
    </svg>
  );
}
