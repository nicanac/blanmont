'use client';

import React, { useEffect, useRef, useState } from 'react';
import { cn } from '@/app/utils/cn';

/**
 * Motion contract (ni-oil-motion terms): driver scroll, input step,
 * time control segment-play. Each text step selects a state of the plan; the
 * plan then eases to it in time and eases back when scrolling up. Procedural
 * SVG, no generated video: only whole bikes translate.
 * Reduced motion: the same states, switched without transition.
 */
export const HALF_WHEEL_STEPS = [
  {
    title: 'Dans le sillage',
    body: 'Votre roue avant reste dans l’axe de la roue arrière du coureur devant, à 30–50 cm. Vous profitez de l’aspiration et aucun contact n’est possible.',
    verdict: 'ok',
  },
  {
    title: 'La roue engagée',
    body: 'Vous remontez à côté de sa roue arrière, à hauteur de son dérailleur. Il ne vous voit pas et ne peut pas savoir que vous êtes là.',
    verdict: 'risque',
  },
  {
    title: 'Il évite un trou',
    body: 'Un nid-de-poule devant lui : il s’écarte de 5 cm, sans prévenir. C’est un geste réflexe, pas une faute.',
    verdict: 'risque',
  },
  {
    title: 'Le contact',
    body: 'Sa roue arrière fauche votre roue avant. Le guidon tourne d’un coup et la chute est immédiate. C’est la première cause de chute en peloton.',
    verdict: 'chute',
  },
] as const;

const VERDICT = {
  ok: { label: 'Conforme', className: 'bg-vert-tint text-vert-strong dark:bg-vert/20 dark:text-vert-vif' },
  risque: { label: 'Risque', className: 'bg-ambre/15 text-ambre-ink dark:text-ambre' },
  chute: { label: 'Chute', className: 'bg-brand text-white' },
} as const;

function Bike({ tone }: { tone: 'lead' | 'you' }): React.ReactElement {
  const stroke = tone === 'lead' ? 'stroke-ink dark:stroke-snow' : 'stroke-brand';
  return (
    <g>
      {/* Seen from above: two wheels in line and the frame between them. */}
      <line x1="-46" y1="0" x2="46" y2="0" strokeWidth="3" strokeLinecap="round" className={stroke} />
      <line x1="-62" y1="0" x2="-30" y2="0" strokeWidth="7" strokeLinecap="round" className={stroke} />
      <line x1="30" y1="0" x2="62" y2="0" strokeWidth="7" strokeLinecap="round" className={stroke} />
      <line x1="34" y1="-13" x2="34" y2="13" strokeWidth="3" strokeLinecap="round" className={stroke} />
      <ellipse cx="4" cy="0" rx="13" ry="10" className={tone === 'lead' ? 'fill-ink dark:fill-snow' : 'fill-brand'} />
    </g>
  );
}

export default function HalfWheelExplainer(): React.ReactElement {
  const [step, setStep] = useState(0);
  const stepsRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const list = stepsRef.current;
    if (!list) return;
    const steps = [...list.querySelectorAll<HTMLElement>('[data-step]')];
    // The current step is the last one whose top has passed 65 % of the viewport:
    // reading happens under the sticky plan on phones. Recomputed from positions on
    // every crossing, so a jump (anchor link, fast fling) never leaves a stale step.
    const sync = (): void => {
      const line = window.innerHeight * 0.65;
      let current = 0;
      steps.forEach((el, i) => {
        if (el.getBoundingClientRect().top < line) current = i;
      });
      setStep(current);
    };
    const observer = new IntersectionObserver(sync, { rootMargin: '0px 0px -35% 0px', threshold: 0 });
    list.querySelectorAll('li').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const verdict = VERDICT[HALF_WHEEL_STEPS[step].verdict];
  const ease = 'origin-center [transform-box:fill-box] transition-[translate,rotate,opacity] duration-700 ease-(--ease-plot) motion-reduce:transition-none';

  return (
    <div className="grid gap-8 lg:grid-cols-12">
      {/* The plan stays in view while the steps scroll past it. */}
      <div className="sticky top-32 z-10 self-start lg:top-36 lg:col-span-7">
        <figure className="neatline bg-white p-3 [--nl:var(--color-ink)] dark:bg-night-2 dark:[--nl:var(--color-snow-3)] sm:p-4">
          <div className="flex items-center justify-between px-1 pb-2">
            <p className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 dark:text-snow-3">
              Vue de dessus · <span className="tabular-nums">{step + 1}/4</span>
            </p>
            <span
              className={cn(
                'rounded-full px-2.5 py-1 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors',
                verdict.className
              )}
            >
              {verdict.label}
            </span>
          </div>
          <svg
            viewBox="150 40 490 200"
            className="h-auto w-full"
            role="img"
            aria-label={`Étape ${step + 1} sur 4 : ${HALF_WHEEL_STEPS[step].title}.`}
          >
            <rect width="640" height="260" className="fill-paper-2 dark:fill-night" />
            <line x1="0" y1="52" x2="640" y2="52" strokeWidth="1.5" strokeDasharray="18 12" className="stroke-ink-3/60" />
            <line x1="0" y1="226" x2="640" y2="226" strokeWidth="2" className="stroke-ink-3" />

            {/* Pothole ahead of the leading rider */}
            <g className={cn(ease, step >= 2 ? 'opacity-100' : 'opacity-0')}>
              <ellipse cx="590" cy="132" rx="26" ry="15" className="fill-bistre/30 stroke-bistre" strokeWidth="1.5" />
              <text x="590" y="168" textAnchor="middle" className="fill-bistre-ink font-narrow text-legend font-bold uppercase tracking-[0.1em] dark:fill-bistre-soft">
                Trou
              </text>
            </g>

            {/* Leading rider: rides straight, then dodges 5 cm toward you. */}
            <g transform="translate(400 132)">
              <g className={cn(ease, step >= 2 ? 'translate-y-[34px] rotate-[-4deg]' : 'translate-y-0')}>
                <Bike tone="lead" />
              </g>
              <text y="-26" textAnchor="middle" className="fill-ink font-narrow text-legend font-bold uppercase tracking-[0.1em] dark:fill-snow">
                Coureur devant
              </text>
            </g>

            {/* You: in line, then drifting alongside his back wheel. */}
            <g transform="translate(244 132)">
              <g
                className={cn(
                  ease,
                  step === 0 && 'translate-0',
                  step >= 1 && 'translate-x-[78px] translate-y-[52px]',
                  step === 3 && 'rotate-[28deg]'
                )}
              >
                <Bike tone="you" />
                <text y="34" textAnchor="middle" className="fill-brand-strong font-narrow text-legend font-bold uppercase tracking-[0.1em] dark:fill-brand-soft">
                  Vous
                </text>
              </g>
            </g>

            {/* Gap marker while aligned */}
            <g className={cn(ease, step === 0 ? 'opacity-100' : 'opacity-0')}>
              <line x1="308" y1="150" x2="336" y2="150" strokeWidth="1.5" className="stroke-vert" />
              <text x="322" y="168" textAnchor="middle" className="fill-vert-strong font-narrow text-legend font-bold tabular-nums dark:fill-vert-vif">
                30–50 cm
              </text>
            </g>

            {/* Overlap zone, then the impact */}
            <g className={cn(ease, step >= 1 ? 'opacity-100' : 'opacity-0')}>
              <rect x="336" y="140" width="66" height="56" rx="2" strokeDasharray="4 3" strokeWidth="1.5" className="fill-ambre/10 stroke-ambre" />
            </g>
            <g className={cn(ease, step === 3 ? 'opacity-100' : 'opacity-0')}>
              <circle cx="372" cy="170" r="20" strokeWidth="2" className="fill-brand/15 stroke-brand" />
              <text x="372" y="208" textAnchor="middle" className="fill-brand-strong font-narrow text-legend font-bold uppercase tracking-[0.12em] dark:fill-brand-soft">
                Contact
              </text>
            </g>
          </svg>
        </figure>
      </div>

      <ol ref={stepsRef} className="space-y-[30vh] pb-[20vh] lg:col-span-5 lg:pt-[10vh]">
        {HALF_WHEEL_STEPS.map((s, i) => (
          <li
            key={s.title}
            data-step={i}
            aria-current={i === step ? 'step' : undefined}
            className={cn(
              'border-l-2 pl-5 transition-colors duration-300 motion-reduce:transition-none',
              i === step ? 'border-brand' : 'border-line dark:border-night-line'
            )}
          >
            <p className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-ink-3 tabular-nums dark:text-snow-3">
              Étape {i + 1}
            </p>
            <h3 className="mt-1 font-semiwide text-xl font-bold text-ink dark:text-snow">{s.title}</h3>
            <p className="mt-2 max-w-prose text-base leading-relaxed text-ink-2 dark:text-snow-2">{s.body}</p>
          </li>
        ))}
        <li className="border-l-2 border-vert pl-5">
          <p className="font-narrow text-xs font-bold uppercase tracking-[0.1em] text-vert-strong dark:text-vert-vif">La règle</p>
          <p className="mt-1 font-semiwide text-xl font-bold text-ink dark:text-snow">
            Jamais la roue à côté de celle de devant.
          </p>
          <p className="mt-2 max-w-prose text-base leading-relaxed text-ink-2 dark:text-snow-2">
            Restez dans l’axe ou franchement décalé, jamais entre les deux. Si vous devez remonter, faites-le par
            l’extérieur et annoncez-vous.
          </p>
        </li>
      </ol>
    </div>
  );
}
