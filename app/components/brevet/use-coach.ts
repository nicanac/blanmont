'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { currentAction, forgetTouched, markTouched, perform, wait, type Current } from '@/app/lib/brevet/dom';
import { playStep, type Cursor } from '@/app/lib/brevet/play';
import { contextOf, speedOf, startOf, type CoachedPractice, type GroupNames, type StepStart } from '@/app/lib/brevet/session';
import { textOf, type Mission, type Scene, type Step, type StepContext } from '@/app/lib/brevet/steps';
import type { World } from '@/app/lib/brevet/world';

const TICK_MS = 160;
/** Time to read « C’est fait » before the next step. */
const PRAISE_MS = 1300;
/** After this long without anything to point at, the person is somewhere else. */
const LOST_MS = 2600;
/** From the third act on, the coach waits before it points: the person tries first. */
const TRY_FIRST_MS = 9000;

/** Closes the windows of the site, the way Escape does. */
export const closeWindows = (): void => {
  const at = document.activeElement?.closest('[role="dialog"]') ? document.activeElement : document.body;
  at?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));
};

export interface CoachState<W = World> {
  step: Step<W> | undefined;
  current: Current<W> | null;
  done: boolean;
  lost: boolean;
  /** The target may be shown now. */
  lit: boolean;
  light: () => void;
  playing: boolean;
  cursor: Cursor | null;
  show: () => Promise<void>;
  stopShowing: () => void;
  fill: () => Promise<void>;
  recenter: () => void;
  context: () => StepContext<W>;
}

/**
 * Follows one mission in the real screens: looks at the data and at the page several times a second, points at the
 * next thing to do, sees when a step is done, and does it in front of the person when they ask.
 */
export function useCoach<W>({
  practice,
  mission,
  world,
  index,
  names,
  onStep,
  onShown,
  onScene,
}: {
  practice: CoachedPractice<W>;
  mission: Mission<W>;
  /** Practice data at the start of the mission. */
  world: W;
  index: number;
  names: GroupNames;
  onStep: (index: number) => void;
  onShown: (step: string) => void;
  onScene: (scene: Scene<W>, c: StepContext<W>) => void;
}): CoachState<W> {
  const step: Step<W> | undefined = mission.steps[index];
  const start = useRef<StepStart<W>>(startOf(practice));
  const [current, setCurrent] = useState<Current<W> | null>(null);
  const [lost, setLost] = useState(false);
  /** The step that is done, by name: the next one never takes it for its own. */
  const [doneStep, setDoneStep] = useState<string | null>(null);
  const done = doneStep !== null && doneStep === step?.id;
  const [asked, setAsked] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [cursor, setCursor] = useState<Cursor | null>(null);
  const play = useRef<{ stopped: boolean } | null>(null);
  const isDone = useRef(false);

  // The names come again with every refresh of a page: they must not start the step over.
  const latest = useRef({ world, names });
  useEffect(() => {
    latest.current = { world, names };
  });
  const context = useCallback((): StepContext<W> => contextOf(practice, latest.current.world, start.current, latest.current.names), [practice]);

  // A new step starts from what is there now.
  useEffect(() => {
    if (!step) return;
    start.current = startOf(practice);
    isDone.current = false;
    forgetTouched();
    document.addEventListener('change', markTouched);
    const since = Date.now();
    let missing = Date.now();
    let scene: 'waiting' | 'coming' | 'played' = 'waiting';
    let sceneTimer = 0;
    const tick = (): void => {
      const c = context();
      if (step.scene && scene === 'waiting' && step.scene.when(c)) {
        const next = step.scene;
        scene = 'coming';
        sceneTimer = window.setTimeout(() => {
          scene = 'played';
          practice.play(next, step.id);
          onScene(next, context());
        }, next.after * speedOf());
      }
      if (!isDone.current && step.done?.(c)) {
        isDone.current = true;
        setDoneStep(step.id);
      }
      const now = isDone.current ? null : currentAction(step.actions, c);
      if (now || isDone.current || scene === 'coming') missing = Date.now();
      setLost(Date.now() - missing > LOST_MS);
      setCurrent((before) => (before?.el === now?.el && before?.action === now?.action ? before : now));
      if (!step.done || mission.act < 3 || Date.now() - since > TRY_FIRST_MS) setAsked(true);
    };
    const timer = window.setInterval(tick, TICK_MS);
    return () => {
      window.clearInterval(timer);
      window.clearTimeout(sceneTimer);
      document.removeEventListener('change', markTouched);
      setLost(false);
      setAsked(false);
      setCurrent(null);
    };
  }, [context, mission.act, onScene, practice, step]);

  useEffect(() => {
    if (!done || playing) return;
    const timer = window.setTimeout(() => onStep(index + 1), PRAISE_MS * Math.min(speedOf(), 1));
    return () => window.clearTimeout(timer);
  }, [done, playing, index, onStep]);

  const recenter = useCallback(() => {
    if (!step) return;
    closeWindows();
    practice.go(textOf(step.at ?? mission.start, context()));
  }, [context, mission.start, practice, step]);

  /** Fills the fields on screen. Typing a phone number teaches nothing: it does not count as help. */
  const fill = useCallback(async () => {
    for (const action of step?.actions ?? []) {
      if (action.do !== 'type' && action.do !== 'pick') continue;
      // A drop-down list takes two clicks: open it, then choose.
      for (let gesture = 0; gesture < 3; gesture += 1) {
        const c = context();
        const now = currentAction([action], c);
        if (!now) break;
        await perform(now, c, 0);
        await wait(40);
      }
    }
  }, [context, step]);

  const stopShowing = useCallback(() => {
    if (play.current) play.current.stopped = true;
    play.current = null;
    setPlaying(false);
    setCursor(null);
  }, []);
  useEffect(() => stopShowing, [step, stopShowing]);

  /** Does the step in front of the person, one gesture at a time. */
  const show = useCallback(async () => {
    if (!step?.done || play.current) return;
    const run = { stopped: false };
    play.current = run;
    setPlaying(true);
    onShown(step.id);
    await playStep(step, {
      context,
      over: () => run.stopped || isDone.current,
      speed: speedOf(),
      onCursor: setCursor,
      onLost: recenter,
    });
    if (run.stopped) return;
    play.current = null;
    setPlaying(false);
    setCursor(null);
  }, [context, onShown, recenter, step]);

  return { step, current, done, lost, lit: asked, light: () => setAsked(true), playing, cursor, show, stopShowing, fill, recenter, context };
}
