import React from 'react';

/**
 * Technical SVG diagram representing Belgian Road Code Art. 43bis:
 * 2-by-2 peloton formation on a Belgian roadway with safety clearances and captain placements.
 * The drawing carries no lettering (it would shrink to about 4 px on a phone): every label is
 * in the HTML list and legend below it (#327). Colours are map and night-sheet tokens.
 * As it scrolls into view the formation is plotted from the tail captain to the lead pair,
 * then the corridor, clearances and direction are drawn (`.peloton-draw` in globals.css,
 * scroll-driven, motion-safe only: with reduced motion or no view timelines it is printed whole).
 */
export function PelotonRoadDiagram(): React.ReactElement {
  return (
    <div className="rounded-lg border border-line dark:border-night-line bg-ink p-5 sm:p-6 text-white shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 pb-4 border-b border-white/10 mb-4">
        <h3 className="text-base font-bold text-white tracking-tight">
          Formation en double file sur chaussée
        </h3>
        <span className="text-xs text-snow-3">
          Art. 43bis · Voie de droite exclusive
        </span>
      </div>

      <div className="peloton-draw relative w-full aspect-16/10 bg-night-2 rounded-md border border-white/10 overflow-hidden select-none">
        <svg
          viewBox="0 0 640 360"
          className="w-full h-full"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label="Vue de dessus d'un peloton en double file sur la voie de droite : capitaines en tête et en queue, marge de 50 cm avec le bord de la chaussée"
        >
          {/* Road background */}
          <rect width="640" height="360" className="fill-night-2" />

          {/* Left verge / Accotement gauche */}
          <rect x="0" y="0" width="640" height="24" className="fill-night-3" />
          <line x1="0" y1="24" x2="640" y2="24" className="stroke-night-line" strokeWidth="1.5" />

          {/* Road edge left line */}
          <line x1="0" y1="36" x2="640" y2="36" className="stroke-night-line-strong" strokeWidth="2" strokeDasharray="12 8" />

          {/* Opposing lane zone, with the direction of the oncoming traffic */}
          <rect x="0" y="36" width="640" height="134" className="fill-night" />
          <path d="M360 104L270 104M282 97L270 104L282 111" className="stroke-snow-3" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />

          {/* Center line (Axe médian de la chaussée) */}
          <line x1="0" y1="170" x2="640" y2="170" className="stroke-snow" strokeWidth="3" strokeDasharray="24 16" />

          {/* Right lane (peloton lane) */}
          <rect x="0" y="170" width="640" height="154" className="fill-night-2" />

          {/* Right road edge solid line */}
          <line x1="0" y1="324" x2="640" y2="324" className="stroke-snow" strokeWidth="2" />

          {/* Right verge / Accotement droit */}
          <rect x="0" y="324" width="640" height="36" className="fill-night-3" />
          <line x1="0" y1="324" x2="640" y2="324" className="stroke-night-line" strokeWidth="1.5" />

          {/* Edge safety margin (50 cm) */}
          <line x1="160" y1="310" x2="160" y2="324" className="draw-rule-y stroke-snow-3" strokeWidth="1.5" />

          {/* Peloton safe corridor zone */}
          <rect
            x="110"
            y="186"
            width="460"
            height="124"
            className="draw-fade fill-brand-vif/5 stroke-brand-vif"
            rx="4"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />

          {/* Direction of travel */}
          <path d="M545 248L575 248M567 243L575 248L567 253" className="draw-rule-x draw-rule-late stroke-brand-vif" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

          {/* Pair 1 - Front: lead captain (left file) and co-lead (right file), plotted last */}
          <g className="draw-pair draw-pair-5">
            <g transform="translate(485, 218)">
              <rect x="-14" y="-3.5" width="28" height="7" rx="3.5" className="fill-brand-vif" />
              <circle cx="-6" cy="0" r="3" className="fill-white" />
              <circle cx="8" cy="0" r="2" className="fill-white" />
              {/* Captain marker */}
              <circle cx="0" cy="-10" r="5" className="fill-brand-vif stroke-white" strokeWidth="1" />
            </g>
            <g transform="translate(485, 276)">
              <rect x="-14" y="-3.5" width="28" height="7" rx="3.5" className="fill-snow" />
              <circle cx="-6" cy="0" r="3" className="fill-night" />
              <circle cx="8" cy="0" r="2" className="fill-night" />
            </g>
          </g>

          {/* Lateral distance between the two files */}
          <line x1="485" y1="228" x2="485" y2="266" className="draw-fade stroke-brand-vif" strokeWidth="1.5" strokeDasharray="2 2" />

          {/* Pairs 2 to 4 */}
          {[405, 325, 245].map((x, i) => (
            <g key={x} className={`draw-pair draw-pair-${4 - i}`}>
              {[218, 276].map((y) => (
                <g key={y} transform={`translate(${x}, ${y})`}>
                  <rect x="-14" y="-3.5" width="28" height="7" rx="3.5" className="fill-night-line-strong" />
                  <circle cx="-6" cy="0" r="3" className="fill-snow-3" />
                  <circle cx="8" cy="0" r="2" className="fill-snow-3" />
                </g>
              ))}
            </g>
          ))}

          {/* Wheel-to-wheel distance between pairs 3 and 4 */}
          <line x1="245" y1="203" x2="325" y2="203" className="draw-rule-x stroke-snow" strokeWidth="1" />
          <circle cx="245" cy="203" r="2" className="fill-snow" />
          <circle cx="325" cy="203" r="2" className="fill-snow" />

          {/* Pair 5 - Rear: tail captain (left file) and rider (right file), plotted first */}
          <g className="draw-pair draw-pair-1">
            <g transform="translate(165, 218)">
              <rect x="-14" y="-3.5" width="28" height="7" rx="3.5" className="fill-brand-vif" />
              <circle cx="-6" cy="0" r="3" className="fill-white" />
              <circle cx="8" cy="0" r="2" className="fill-white" />
              <circle cx="0" cy="-10" r="5" className="fill-brand-vif stroke-white" strokeWidth="1" />
            </g>
            <g transform="translate(165, 276)">
              <rect x="-14" y="-3.5" width="28" height="7" rx="3.5" className="fill-night-line-strong" />
              <circle cx="-6" cy="0" r="3" className="fill-snow-3" />
              <circle cx="8" cy="0" r="2" className="fill-snow-3" />
            </g>
          </g>
        </svg>
      </div>

      {/* Measures of the drawing, in HTML so they stay readable on a phone */}
      <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
        <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-2">
          <dt className="text-snow-2">Entre les deux files</dt>
          <dd className="font-semibold tabular-nums">20–30 cm</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-2">
          <dt className="text-snow-2">Roue à roue</dt>
          <dd className="font-semibold tabular-nums">30–50 cm</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-2">
          <dt className="text-snow-2">Marge avec le bord (avaloirs, débris)</dt>
          <dd className="font-semibold tabular-nums">50 cm</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4 border-b border-white/10 pb-2">
          <dt className="text-snow-2">Voie opposée</dt>
          <dd className="font-semibold">Interdite au groupe</dd>
        </div>
      </dl>

      {/* Legend */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 text-xs">
        <div className="flex items-start gap-2">
          <span className="flex h-2.5 w-2.5 rounded-full bg-brand-vif shrink-0 mt-1" />
          <p className="text-xs text-snow-3 leading-normal">
            <strong className="text-white font-semibold">Capitaines de route (C) :</strong> encadrent en tête et en queue avec brassard tricolore et disque C3.
          </p>
        </div>
        <div className="flex items-start gap-2">
          <span className="flex h-2.5 w-2.5 rounded-full bg-night-line-strong border border-white/30 shrink-0 mt-1" />
          <p className="text-xs text-snow-3 leading-normal">
            <strong className="text-white font-semibold">Deux de front stricts :</strong> maintien permanent sur la voie de droite sans franchir la ligne médiane.
          </p>
        </div>
        <div className="flex items-start gap-2">
          <span className="flex h-2.5 w-2.5 rounded-full border border-dashed border-brand-vif shrink-0 mt-1" />
          <p className="text-xs text-snow-3 leading-normal">
            <strong className="text-white font-semibold">Peloton de 15 à 50 :</strong> dispense légale de piste cyclable inadaptée pour la sécurité du groupe.
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * Diagram showing the mechanical reality of "Half-Wheeling" (Roue Croisée).
 * Lettering inside the drawings is 12 units on a 280-unit box, so it stays above 11 px on a phone.
 */
export function HalfWheelingDiagram(): React.ReactElement {
  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h3 className="text-xl font-bold text-ink dark:text-white">
          Le risque de la roue croisée
        </h3>
        <p className="text-xs sm:text-sm text-ink-3 dark:text-snow-3 leading-relaxed">
          Croiser sa roue avant avec la roue arrière du cycliste qui précède est la cause n°1 de chute en peloton.
          Si le coureur de tête s&apos;écarte ne serait-ce que de 5 cm pour éviter un trou ou un gravier, sa roue arrière percute votre roue avant.
          La direction est fauchée net : le guidon tourne à 90°, et la chute est instantanée et imparable.
        </p>
      </div>

      {/* Comparison: DANGER vs BONNE TRAJECTOIRE */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
        {/* Wrong: Half-wheeling overlap */}
        <div className="rounded-md border border-brand/30 bg-brand-tint dark:bg-brand/10 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-brand-strong dark:text-brand-soft">
            <span>Roue croisée : accrochage immédiat</span>
            <span className="text-xs uppercase tracking-wider font-semibold">Danger</span>
          </div>

          <div className="h-32 bg-white dark:bg-night rounded border border-brand/30 relative flex items-center justify-center overflow-hidden">
            <svg
              viewBox="0 0 280 110"
              className="w-full h-full"
              fill="none"
              role="img"
              aria-label="Le vélo qui suit a sa roue avant à la hauteur de la roue arrière du coureur de devant : les deux roues se touchent"
            >
              {/* Road markings */}
              <line x1="0" y1="8" x2="280" y2="8" className="stroke-line dark:stroke-night-line" strokeDasharray="6 6" />
              <line x1="0" y1="102" x2="280" y2="102" className="stroke-line dark:stroke-night-line" strokeDasharray="6 6" />

              {/* Leader bike */}
              <rect x="40" y="44" width="76" height="8" rx="2" className="fill-ink-3 dark:fill-snow-3" />
              <circle cx="46" cy="48" r="8" strokeWidth="2" className="fill-paper stroke-ink dark:fill-night dark:stroke-snow" />
              <circle cx="110" cy="48" r="8" strokeWidth="2" className="fill-paper stroke-ink dark:fill-night dark:stroke-snow" />
              <text x="78" y="28" fontSize="12" fontWeight="600" textAnchor="middle" className="fill-ink-3 dark:fill-snow-3">
                Coureur devant
              </text>

              {/* Follower bike overlapping dangerously */}
              <rect x="94" y="68" width="76" height="8" rx="2" className="fill-brand-vif" />
              <circle cx="100" cy="72" r="8" strokeWidth="2" className="fill-brand-tint stroke-brand-vif dark:fill-night" />
              <circle cx="164" cy="72" r="8" strokeWidth="2" className="fill-paper stroke-brand-vif dark:fill-night" />
              <text x="140" y="96" fontSize="12" fontWeight="600" textAnchor="middle" className="fill-brand-strong dark:fill-brand-soft">
                Votre vélo
              </text>

              {/* Contact danger zone: a ring around the touching wheels, no lettering on the wheels */}
              <line x1="110" y1="48" x2="100" y2="72" className="stroke-brand-vif" strokeWidth="1.5" strokeDasharray="2 2" />
              <circle cx="105" cy="60" r="12" strokeWidth="1.5" className="fill-brand-vif/15 stroke-brand-vif" />
            </svg>
          </div>

          <p className="text-xs text-ink-2 dark:text-snow-2 leading-normal">
            Votre roue avant est à la hauteur de son dérailleur. Le coureur ne vous voit pas et ne peut pas anticiper votre présence.
          </p>
        </div>

        {/* Correct: Aligned in the slipstream */}
        <div className="rounded-md border border-vert/30 bg-vert-tint dark:border-vert-vif/30 dark:bg-vert/10 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-vert-strong dark:text-vert-vif">
            <span>Dans le sillage : aspiration sécurisée</span>
            <span className="text-xs uppercase tracking-wider font-semibold">Conforme</span>
          </div>

          <div className="h-32 bg-white dark:bg-night rounded border border-vert/30 relative flex items-center justify-center overflow-hidden">
            <svg
              viewBox="0 0 280 110"
              className="w-full h-full"
              fill="none"
              role="img"
              aria-label="Le vélo qui suit reste aligné derrière le coureur de devant, à 30 à 50 centimètres"
            >
              {/* Road markings */}
              <line x1="0" y1="8" x2="280" y2="8" className="stroke-line dark:stroke-night-line" strokeDasharray="6 6" />
              <line x1="0" y1="102" x2="280" y2="102" className="stroke-line dark:stroke-night-line" strokeDasharray="6 6" />

              {/* Leader bike */}
              <rect x="35" y="44" width="76" height="8" rx="2" className="fill-ink-3 dark:fill-snow-3" />
              <circle cx="41" cy="48" r="8" strokeWidth="2" className="fill-paper stroke-ink dark:fill-night dark:stroke-snow" />
              <circle cx="105" cy="48" r="8" strokeWidth="2" className="fill-paper stroke-ink dark:fill-night dark:stroke-snow" />
              <text x="73" y="28" fontSize="12" fontWeight="600" textAnchor="middle" className="fill-ink-3 dark:fill-snow-3">
                Coureur devant
              </text>

              {/* Follower bike directly behind */}
              <rect x="145" y="44" width="76" height="8" rx="2" className="fill-vert" />
              <circle cx="151" cy="48" r="8" strokeWidth="2" className="fill-vert-tint stroke-vert dark:fill-night" />
              <circle cx="215" cy="48" r="8" strokeWidth="2" className="fill-paper stroke-vert dark:fill-night" />
              <text x="183" y="28" fontSize="12" fontWeight="600" textAnchor="middle" className="fill-vert-strong dark:fill-vert-vif">
                Votre vélo
              </text>

              {/* Safety distance corridor */}
              <line x1="113" y1="48" x2="143" y2="48" className="stroke-vert" strokeWidth="1.5" />
              <path d="M117 45L113 48L117 51M139 45L143 48L139 51" className="stroke-vert" strokeWidth="1.5" strokeLinecap="round" />
              <text x="128" y="72" fontSize="12" fontWeight="700" textAnchor="middle" className="fill-vert-strong tabular-nums dark:fill-vert-vif">
                30–50 cm
              </text>
            </svg>
          </div>

          <p className="text-xs text-ink-2 dark:text-snow-2 leading-normal">
            Les deux vélos restent rigoureusement alignés dans le même axe. En cas d&apos;écart, aucun contact de roue n&apos;est possible.
          </p>
        </div>
      </div>
    </div>
  );
}
