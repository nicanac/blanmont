'use client';

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ArrowPathIcon,
  ArrowUturnLeftIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  LightBulbIcon,
  MapPinIcon,
  PencilSquareIcon,
  PlayIcon,
  StopIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Button } from '@/app/components/ui/Button';
import { shownPart } from '@/app/lib/brevet/dom';
import { textOf, type Mission } from '@/app/lib/brevet/steps';
import { cn } from '@/app/utils/cn';
import { frenchTypography } from '@/app/utils/format';
import { useCourseKit } from './course-kit';
import { LegProfile } from './LegProfile';
import { Rich } from './Rich';
import type { CoachState } from './use-coach';

type Corner = 'right-bottom' | 'left-bottom' | 'right-top' | 'left-top';
/** On a phone the panel takes the whole width: only its side, top or bottom, changes. */
const CORNERS: Corner[] = ['right-bottom', 'left-bottom', 'right-top', 'left-top'];
const WIDE = 1024;
const TOP = 76;
const GAP = 16;

const cornerClass: Record<Corner, string> = {
  'right-bottom': 'bottom-2 lg:bottom-4 lg:right-4',
  'left-bottom': 'bottom-2 lg:bottom-4 lg:left-4',
  'right-top': 'top-[4.75rem] lg:right-4',
  'left-top': 'top-[4.75rem] lg:left-4',
};

/** Where the panel hides nothing the person needs. It stays put as long as it is not in the way. */
export function useFreeCorner(panel: React.RefObject<HTMLElement | null>, target: Element | null): Corner {
  const [corner, setCorner] = useState<Corner>('right-bottom');
  useLayoutEffect(() => {
    const look = (): void => {
      const seen = target && shownPart(target);
      const el = panel.current;
      if (!seen || !el) return;
      const t = seen.getBoundingClientRect();
      const { offsetWidth: w, offsetHeight: h } = el;
      const [W, H] = [window.innerWidth, window.innerHeight];
      const wide = W >= WIDE;
      const covered = (c: Corner): number => {
        const left = !wide || c.startsWith('left') ? GAP : W - w - GAP;
        const top = c.endsWith('bottom') ? H - h - GAP : TOP;
        const x = Math.min(t.right, left + w) - Math.max(t.left, left);
        const y = Math.min(t.bottom, top + h) - Math.max(t.top, top);
        return x > -8 && y > -8 ? (x + 8) * (y + 8) : 0;
      };
      const choices = wide ? CORNERS : (['right-bottom', 'right-top'] as Corner[]);
      setCorner((now) =>
        covered(now) === 0 ? now : choices.reduce((best, c) => (covered(c) < covered(best) ? c : best), choices[0])
      );
    };
    look();
    const timer = window.setInterval(look, 300);
    return () => window.clearInterval(timer);
  }, [panel, target]);
  return corner;
}

/** True when the window is at most `upTo` wide: the site then shows its phone menu. */
export function usePhone(upTo: number): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(`(max-width: ${upTo}px)`);
    const change = (): void => setPhone(query.matches);
    change();
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, [upTo]);
  return phone;
}

/** F6 goes from the page to the coach and back, as between the panes of a window. */
export function usePaneKey(panel: React.RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'F6') return;
      e.preventDefault();
      if (panel.current?.contains(document.activeElement)) {
        const page = document.querySelector<HTMLElement>('[role="dialog"][aria-modal="true"]') ?? document.getElementById('contenu');
        page?.setAttribute('tabindex', page.getAttribute('tabindex') ?? '-1');
        page?.focus();
      } else panel.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panel]);
}

/** The part of the panel's box that every coach of the practice shares (mission, exam). */
export const panelClass =
  'fixed z-[70] max-lg:inset-x-2 lg:w-[24rem] border border-ink bg-white shadow-xl outline-none dark:border-night-line-strong dark:bg-night-2 print:hidden';

export function PanelButton({
  label,
  onClick,
  children,
  ...rest
}: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>): React.ReactElement {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="inline-flex size-11 shrink-0 items-center justify-center text-snow-2 transition-colors hover:bg-white/15 hover:text-white lg:size-9 [&>svg]:size-5"
      {...rest}
    >
      {children}
    </button>
  );
}

const textAction =
  'inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-ink-2 underline-offset-4 hover:text-ink hover:underline lg:min-h-9 dark:text-snow-2 dark:hover:text-snow [&>svg]:size-4 [&>svg]:shrink-0';

export function CoachPanel<W>({
  mission,
  index,
  coach,
  onNext,
  onRestart,
  onQuit,
}: {
  mission: Mission<W>;
  index: number;
  coach: CoachState<W>;
  onNext: () => void;
  onRestart: () => void;
  onQuit: () => void;
}): React.ReactElement | null {
  const panelRef = useRef<HTMLElement>(null);
  const kit = useCourseKit();
  const route = kit.routeOf(mission);
  const [folded, setFolded] = useState(false);
  const [why, setWhy] = useState(false);
  const phone = usePhone(kit.phoneUpTo);
  const { step, current, done, playing, lost, lit } = coach;
  const corner = useFreeCorner(panelRef, current?.el ?? null);
  usePaneKey(panelRef);

  if (!step) return null;
  const c = coach.context();
  const looksOnly = !step.done;
  const values = looksOnly
    ? []
    : (step.actions ?? []).flatMap((a) =>
        a.do === 'type' ? [{ label: a.label, value: textOf(a.says ?? a.value, c) }] : a.do === 'pick' ? [{ label: a.label, value: textOf(a.option, c) }] : []
      );
  const open = !done && !folded;

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      data-brevet-coach
      data-brevet-panel
      data-step={step.id}
      data-state={done ? 'done' : 'doing'}
      data-corner={corner.endsWith('top') ? 'top' : 'bottom'}
      aria-label={kit.coachName}
      // An open window of the site keeps the Tab key for itself: here it goes through the coach.
      onKeyDown={(e) => e.key === 'Tab' && e.stopPropagation()}
      className={cn(panelClass, 'brevet-panel-in', cornerClass[corner])}
    >
      <header className="bg-ink pl-4 text-snow dark:bg-night-3">
        <div className="flex items-center">
          <p className="min-w-0 flex-1 truncate font-narrow text-xs font-bold uppercase tracking-[0.08em]">
            {route.controls[mission.control].name}
            <span className="ml-2 font-semibold text-snow-3 tabular-nums">
              {index + 1}/{mission.steps.length}
            </span>
          </p>
          <PanelButton label={folded ? 'Déplier' : 'Replier'} aria-expanded={!folded} onClick={() => setFolded((v) => !v)}>
            {folded ? <ChevronUpIcon /> : <ChevronDownIcon />}
          </PanelButton>
          <PanelButton label="Recommencer ce contrôle" onClick={onRestart}>
            <ArrowPathIcon />
          </PanelButton>
          <PanelButton label="Quitter" onClick={onQuit}>
            <XMarkIcon />
          </PanelButton>
        </div>
        {!folded && (
          <div className="pr-4 pb-1">
            <LegProfile route={route} control={mission.control} steps={mission.steps.length} reached={index + (done ? 1 : 0)} />
          </div>
        )}
      </header>

      <div aria-live="polite">
        {done ? (
          <div className="flex items-center gap-3 bg-vert-tint px-4 py-4 text-vert-strong dark:bg-vert/20 dark:text-vert-vif">
            <span className="stamp-in flex size-9 shrink-0 items-center justify-center rounded-sm border-2 border-current">
              <CheckIcon className="size-5" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <p className="font-semiwide text-base font-bold">C’est fait.</p>
          </div>
        ) : (
          <div className="px-4 pb-1 pt-3.5">
            <h2 className="font-semiwide text-lg font-bold leading-tight text-ink dark:text-snow">{frenchTypography(textOf(step.title, c))}</h2>
            {!folded && (
              <p className="mt-1.5 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
                <Rich text={textOf((phone && step.phoneText) || step.text, c)} />
              </p>
            )}
          </div>
        )}
      </div>

      {open && (values.length > 0 || (step.why && why)) && (
        <div className="max-h-[34dvh] overflow-y-auto overscroll-contain px-4 pb-1 pt-2" data-lenis-prevent>
          {values.length > 0 && (
            <div className="border-l-2 border-hydro pl-3 dark:border-hydro-soft">
              <dl className="space-y-0.5 text-sm">
                {values.map((v) => (
                  <div key={v.label} className="flex justify-between gap-4">
                    <dt className="shrink-0 text-ink-3 dark:text-snow-3">{v.label}</dt>
                    <dd className="min-w-0 select-all truncate text-right font-semibold text-ink dark:text-snow" title={v.value}>
                      {v.value}
                    </dd>
                  </div>
                ))}
              </dl>
              <button type="button" className={textAction} onClick={() => void coach.fill()} disabled={playing}>
                <PencilSquareIcon aria-hidden="true" />
                Remplir pour moi
              </button>
            </div>
          )}
          {step.why && why && (
            <p id="brevet-why" className="mt-2 border-l-2 border-ambre pl-3 text-sm leading-relaxed text-ink-2 dark:text-snow-2">
              <Rich text={step.why} />
            </p>
          )}
        </div>
      )}

      {!done && (
        <footer className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-3 pt-1.5 lg:gap-x-4">
          {looksOnly ? (
            <Button size="sm" className="whitespace-nowrap max-lg:flex-1" onClick={onNext} data-brevet-next>
              Continuer
            </Button>
          ) : playing ? (
            <Button size="sm" variant="outline" className="whitespace-nowrap max-lg:flex-1" onClick={coach.stopShowing}>
              <StopIcon className="size-4" aria-hidden="true" />
              Arrêter
            </Button>
          ) : lost ? (
            <Button size="sm" className="whitespace-nowrap max-lg:flex-1" onClick={coach.recenter}>
              <ArrowUturnLeftIcon className="size-4" aria-hidden="true" />
              Revenir sur la route
            </Button>
          ) : (
            <Button size="sm" variant="outline" className="whitespace-nowrap max-lg:flex-1" onClick={() => void coach.show()}>
              <PlayIcon className="size-4" aria-hidden="true" />
              Montrez-moi
            </Button>
          )}
          {!lit && current?.el && !playing && !lost && (
            <button type="button" className={textAction} onClick={coach.light}>
              <MapPinIcon aria-hidden="true" />
              Où est-ce ?
            </button>
          )}
          {step.why && !folded && (
            <button type="button" className={textAction} aria-expanded={why} onClick={() => setWhy((v) => !v)}>
              <LightBulbIcon aria-hidden="true" />
              Pourquoi ?
            </button>
          )}
        </footer>
      )}
    </aside>
  );
}
