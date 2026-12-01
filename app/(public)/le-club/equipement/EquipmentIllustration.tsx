import React from 'react';

interface EquipmentIllustrationProps {
  category: string;
  name: string;
  className?: string;
}

/** Inks of the drawing, all from the Carte IGN tokens (see app/globals.css). */
const BODY = 'fill-night stroke-night-line';
const PANEL = 'fill-night-3 stroke-night-line';
const ACCENT = 'fill-brand';
const ACCENT_LINE = 'stroke-brand';
const MARK = 'fill-snow font-narrow';

type Kind = 'vest' | 'short' | 'tight' | 'sock' | 'accessory' | 'jersey';

/** Which garment to draw. Socks and other accessories never fall back to the jersey. */
function kindOf(category: string, name: string): Kind {
  if (/chaussette/i.test(name) || /chaussette/i.test(category)) return 'sock';
  if (/veste|gilet|coupe[- ]?vent/i.test(name) || category === 'Veste') return 'vest';
  if (/cuissard long|collant/i.test(name) || category === 'Collant') return 'tight';
  if (/cuissard|short/i.test(name) || category === 'Short') return 'short';
  if (category === 'Accessoire') return 'accessory';
  return 'jersey';
}

/**
 * Placeholder drawn when a product has no photo. Pure artwork: the name and the code of the article are
 * printed by the card around it, so nothing is written inside the frame except the club mark on the garment.
 */
export default function EquipmentIllustration({ category, name, className = '' }: EquipmentIllustrationProps): React.ReactElement {
  const kind = kindOf(category, name);
  const isGilet = /gilet|coupe[- ]?vent/i.test(name);
  const isLongSleeve = /manche longue|hyder/i.test(name);

  return (
    <div
      aria-hidden="true"
      className={`relative flex h-full w-full select-none items-center justify-center overflow-hidden bg-night-2 p-6 pt-14 ${className}`}
    >
      {kind === 'short' && (
        <svg viewBox="0 0 200 240" className="h-44 w-auto" fill="none">
          <path d="M70 20 L80 90 M130 20 L120 90" className="stroke-ink-3" strokeWidth="12" strokeLinecap="round" opacity="0.6" />
          <path d="M70 20 C70 40 80 80 85 95 L115 95 C120 80 130 40 130 20" className={ACCENT_LINE} strokeWidth="4" strokeLinecap="round" opacity="0.8" />
          <path d="M60 95 L140 95 L148 180 L115 185 L100 130 L85 185 L52 180 Z" className={BODY} strokeWidth="2" />
          <path d="M60 95 L75 140 L52 180 L56 120 Z" className={PANEL} />
          <path d="M140 95 L125 140 L148 180 L144 120 Z" className={PANEL} />
          <path d="M52 175 L85 180 L84 188 L50 184 Z" className={ACCENT} />
          <path d="M115 180 L148 175 L150 184 L116 188 Z" className={ACCENT} />
          <path d="M92 120 C96 110 104 110 108 120 L104 140 L96 140 Z" className={ACCENT} opacity="0.3" />
          <text x="100" y="165" className={MARK} fontSize="8" fontWeight="bold" textAnchor="middle" letterSpacing="2">
            BLANMONT
          </text>
        </svg>
      )}

      {kind === 'tight' && (
        <svg viewBox="0 0 200 240" className="h-44 w-auto" fill="none">
          <path d="M75 15 L82 70 M125 15 L118 70" className="stroke-ink-3" strokeWidth="10" strokeLinecap="round" opacity="0.5" />
          <path d="M65 70 L135 70 L138 210 L120 210 L100 120 L80 210 L62 210 Z" className={BODY} strokeWidth="2" />
          <circle cx="77" cy="140" r="10" className={ACCENT_LINE} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
          <circle cx="123" cy="140" r="10" className={ACCENT_LINE} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
          <rect x="62" y="204" width="18" height="6" className={ACCENT} />
          <rect x="120" y="204" width="18" height="6" className={ACCENT} />
          <text x="100" y="100" className={MARK} fontSize="7" fontWeight="bold" textAnchor="middle" letterSpacing="2">
            BLANMONT
          </text>
        </svg>
      )}

      {kind === 'vest' && (
        <svg viewBox="0 0 200 240" className="h-44 w-auto" fill="none">
          <path d="M85 30 L115 30 L118 45 L82 45 Z" className={ACCENT} />
          <path d="M82 45 L50 65 L60 190 L140 190 L150 65 L118 45 Z" className={BODY} strokeWidth="2" />
          {isGilet ? (
            <>
              <path d="M50 65 C60 90 60 110 55 125" className={ACCENT_LINE} strokeWidth="3" />
              <path d="M150 65 C140 90 140 110 145 125" className={ACCENT_LINE} strokeWidth="3" />
            </>
          ) : (
            <>
              <path d="M50 65 L25 140 L40 145 L60 95" className={PANEL} strokeWidth="1.5" />
              <path d="M150 65 L175 140 L160 145 L140 95" className={PANEL} strokeWidth="1.5" />
            </>
          )}
          <line x1="100" y1="30" x2="100" y2="190" className="stroke-snow" strokeWidth="2.5" strokeDasharray="6 2" />
          <path d="M60 85 L140 75 L142 90 L60 100 Z" className={ACCENT} />
          <text x="100" y="91" className={MARK} fontSize="8" fontWeight="900" textAnchor="middle" letterSpacing="2">
            BLANMONT
          </text>
          <rect x="60" y="186" width="80" height="4" className={ACCENT} />
        </svg>
      )}

      {kind === 'sock' && (
        <svg viewBox="0 0 200 240" className="h-44 w-auto" fill="none">
          {/* Leg and foot in one outline */}
          <path d="M76 30 H124 V128 C124 144 132 150 150 160 C170 172 174 200 156 208 C140 214 104 214 88 208 C72 200 76 184 76 164 Z" className={BODY} strokeWidth="2" />
          {/* Ribbed cuff */}
          <rect x="76" y="30" width="48" height="18" className={ACCENT} />
          <rect x="76" y="56" width="48" height="6" className="fill-snow" opacity="0.8" />
          {/* Heel and toe patches */}
          <path d="M76 150 C76 176 90 190 108 190 L108 160 Z" className={ACCENT} />
          <path d="M150 160 C170 172 174 200 156 208 L138 206 C148 196 148 178 138 168 Z" className={ACCENT} />
          <text x="100" y="104" className={MARK} fontSize="8" fontWeight="bold" textAnchor="middle" letterSpacing="2">
            BLANMONT
          </text>
        </svg>
      )}

      {kind === 'accessory' && (
        <svg viewBox="0 0 100 100" className="h-36 w-auto" fill="none">
          <circle cx="50" cy="50" r="42" className={ACCENT_LINE} strokeWidth="3" />
          <circle cx="50" cy="50" r="28" className="stroke-night-line" strokeWidth="2" />
          <polygon points="50,24 57,42 76,44 62,56 66,74 50,64 34,74 38,56 24,44 43,42" className={ACCENT} />
        </svg>
      )}

      {kind === 'jersey' && (
        <svg viewBox="0 0 200 240" className="h-44 w-auto" fill="none">
          <path d="M85 35 Q100 45 115 35 L118 48 Q100 56 82 48 Z" className="fill-night stroke-brand" strokeWidth="1.5" />
          <path d="M82 48 L55 65 L62 185 L138 185 L145 65 L118 48 Z" className={BODY} strokeWidth="2" />
          {isLongSleeve ? (
            <>
              <path d="M55 65 L20 160 L35 165 L60 100" className={PANEL} strokeWidth="1.5" />
              <path d="M145 65 L180 160 L165 165 L140 100" className={PANEL} strokeWidth="1.5" />
              <rect x="20" y="157" width="16" height="6" className={ACCENT} />
              <rect x="165" y="157" width="16" height="6" className={ACCENT} />
            </>
          ) : (
            <>
              <path d="M55 65 L32 105 L48 112 L60 90" className={PANEL} strokeWidth="1.5" />
              <path d="M145 65 L168 105 L152 112 L140 90" className={PANEL} strokeWidth="1.5" />
              <rect x="32" y="103" width="17" height="6" className={ACCENT} />
              <rect x="151" y="103" width="18" height="6" className={ACCENT} />
            </>
          )}
          <path d="M57 90 L143 82 L144 102 L58 110 Z" className={ACCENT} />
          <text x="101" y="99" className={MARK} fontSize="9" fontWeight="900" textAnchor="middle" letterSpacing="2.5">
            BLANMONT
          </text>
          <line x1="100" y1="48" x2="100" y2="185" className="stroke-snow" strokeWidth="1.5" opacity="0.7" />
          <rect x="62" y="181" width="76" height="4" className={ACCENT} />
        </svg>
      )}
    </div>
  );
}
