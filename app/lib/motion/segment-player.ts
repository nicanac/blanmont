/**
 * Segment playback for a chained oil-motion video (oil-oil/oil-motion,
 * `assets/interactive-motion.ts` › `createSegmentPlayer`, MIT): one persistent <video>, a list of
 * states read from the compiled `timeline.json`, `goTo(state)` plays forward with
 * `video.play()` and backward by stepping `currentTime` on the same rate curve, stops exactly on
 * the target's hold frame, and cancels the previous run when a new target comes in.
 *
 * Kept behaviourally identical to the upstream controller (messages translated, types
 * tightened), so a timeline compiled by the oil-motion pipeline drives it unchanged. One fix:
 * a forward run to the LAST state can hit the end of the media before requestVideoFrameCallback
 * reports the final frame, which left the run "playing" forever without onStateChange; the
 * `ended` event now settles it (seen in Chromium 158, 2026-12-05).
 */

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

export type SegmentRateCurve = { type: 'constant'; rate: number } | { type: 'edge-mid-edge'; edgeRate: number; midRate: number };

export type TimelineSegment = {
  id?: string;
  from?: string;
  to?: string;
  start: number;
  hold: number;
  endExclusive: number;
  curve?: SegmentRateCurve;
};

export type TimelineState = { id: string; hold: number };

/** The shape `compile_scroll_video.py` writes (extra fields ignored). */
export type MotionTimeline = {
  schemaVersion: number;
  fps: number;
  frameDuration: number;
  initialState: string;
  states: readonly TimelineState[];
  segments: readonly TimelineSegment[];
};

export type SegmentPlayerOptions = {
  video: HTMLVideoElement;
  segments: readonly TimelineSegment[];
  states?: readonly TimelineState[];
  frameDuration: number;
  initialState?: number | string;
  reducedMotion?: boolean;
  onStateChange?: (state: number) => void;
  onError?: (error: unknown) => void;
};

export type SegmentPlayerState = {
  currentState: number;
  currentStateId: string;
  targetState: number;
  targetStateId: string;
  playing: boolean;
  currentTime: number;
};

export type SegmentPlayer = {
  goTo(state: number | string): void;
  step(direction: -1 | 1): void;
  cancel(): void;
  getState(): SegmentPlayerState;
  destroy(): void;
};

type VideoFrameCapable = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: (now: number) => void) => number;
  cancelVideoFrameCallback?: (handle: number) => void;
};

const segmentRate = (segment: TimelineSegment, time: number): number => {
  const curve = segment.curve ?? { type: 'constant', rate: 1 };
  if (curve.type === 'constant') return Math.max(0.1, curve.rate);
  const span = Math.max(0.0001, segment.hold - segment.start);
  const progress = clamp((time - segment.start) / span, 0, 1);
  const edgeWeight = Math.cos(Math.PI * progress) ** 2;
  return Math.max(0.1, curve.midRate + (curve.edgeRate - curve.midRate) * edgeWeight);
};

/** Throws when the segments break `start <= hold < endExclusive` or overlap. */
export function validateSegments(segments: readonly TimelineSegment[]): void {
  if (!segments.length) throw new Error('segments must not be empty');
  segments.forEach((segment, index) => {
    if (!(segment.start <= segment.hold && segment.hold < segment.endExclusive)) {
      throw new Error(`segment ${index} must satisfy start <= hold < endExclusive`);
    }
    if (index > 0 && segment.start < segments[index - 1].endExclusive) {
      throw new Error(`segment ${index} overlaps the previous one`);
    }
  });
}

export function createSegmentPlayer(options: SegmentPlayerOptions): SegmentPlayer {
  validateSegments(options.segments);
  const video = options.video as VideoFrameCapable;
  const maxState = options.segments.length;
  const frameDuration = Math.max(0.001, options.frameDuration);
  const reducedMotion = options.reducedMotion ?? false;
  const states = options.states ?? [
    { id: 'state-0', hold: options.segments[0].start },
    ...options.segments.map((segment, index) => ({ id: segment.to ?? `state-${index + 1}`, hold: segment.hold })),
  ];
  if (states.length !== maxState + 1) throw new Error('states must count segments + 1');
  const stateIds = states.map((state) => state.id);
  if (new Set(stateIds).size !== stateIds.length || stateIds.some((id) => !id)) {
    throw new Error('timeline state ids must be non-empty and unique');
  }
  if (Math.abs(states[0].hold - options.segments[0].start) > frameDuration / 2) {
    throw new Error('the initial state hold must match the first segment start');
  }
  options.segments.forEach((segment, index) => {
    if (segment.from && segment.from !== states[index].id) throw new Error(`segment ${index}: from does not match the state order`);
    if (segment.to && segment.to !== states[index + 1].id) throw new Error(`segment ${index}: to does not match the state order`);
    if (Math.abs(states[index + 1].hold - segment.hold) > frameDuration / 2) {
      throw new Error(`segment ${index}: hold does not match its target state`);
    }
  });

  const resolveState = (state: number | string): number => {
    if (typeof state === 'string') {
      const index = stateIds.indexOf(state);
      if (index < 0) throw new Error(`unknown timeline state id: ${state}`);
      return index;
    }
    return clamp(Math.round(state), 0, maxState);
  };

  let currentState = resolveState(options.initialState ?? 0);
  let targetState = currentState;
  let running = false;
  let runDirection: -1 | 1 = 1;
  let destroyed = false;
  let runToken = 0;
  let scheduledHandle = 0;
  let scheduledWithVideo = false;
  let lastTick = 0;

  const stateTime = (state: number): number => states[state].hold;

  const cancelScheduled = (): void => {
    if (!scheduledHandle) return;
    if (scheduledWithVideo) video.cancelVideoFrameCallback?.(scheduledHandle);
    else cancelAnimationFrame(scheduledHandle);
    scheduledHandle = 0;
  };

  const schedule = (direction: -1 | 1, callback: (now: number) => void): void => {
    cancelScheduled();
    if (direction === 1 && video.requestVideoFrameCallback) {
      scheduledWithVideo = true;
      scheduledHandle = video.requestVideoFrameCallback(callback);
    } else {
      scheduledWithVideo = false;
      scheduledHandle = requestAnimationFrame(callback);
    }
  };

  const segmentForTime = (time: number, direction: -1 | 1): TimelineSegment => {
    if (direction === 1) {
      return options.segments.find((segment) => time < segment.hold + frameDuration / 2) ?? options.segments[maxState - 1];
    }
    for (let index = maxState - 1; index >= 0; index -= 1) {
      if (time > options.segments[index].start - frameDuration / 2) return options.segments[index];
    }
    return options.segments[0];
  };

  /** Skips the one-frame gap between a segment's hold and the next segment's start. */
  const removeBoundaryGap = (time: number, direction: -1 | 1, targetTime: number): number => {
    if (direction === 1) {
      for (let index = 1; index < maxState; index += 1) {
        const previousHold = options.segments[index - 1].hold;
        const nextStart = options.segments[index].start;
        if (targetTime > previousHold + frameDuration / 2 && time >= previousHold - frameDuration / 2 && time < nextStart) {
          return nextStart;
        }
      }
    } else {
      for (let index = maxState - 1; index > 0; index -= 1) {
        const previousHold = options.segments[index - 1].hold;
        const nextStart = options.segments[index].start;
        if (targetTime <= previousHold + frameDuration / 2 && time > previousHold && time <= nextStart + frameDuration / 2) {
          return previousHold;
        }
      }
    }
    return time;
  };

  const settle = (): void => {
    cancelScheduled();
    video.pause();
    video.currentTime = stateTime(targetState);
    currentState = targetState;
    running = false;
    lastTick = 0;
    options.onStateChange?.(currentState);
  };

  const startRun = (): void => {
    const token = ++runToken;
    cancelScheduled();
    video.pause();
    const targetTime = stateTime(targetState);
    const initialTime = removeBoundaryGap(video.currentTime, targetTime >= video.currentTime ? 1 : -1, targetTime);
    if (initialTime !== video.currentTime) video.currentTime = initialTime;

    if (reducedMotion || Math.abs(targetTime - video.currentTime) <= frameDuration / 2) {
      settle();
      return;
    }

    const direction: -1 | 1 = targetTime > video.currentTime ? 1 : -1;
    runDirection = direction;
    running = true;
    lastTick = 0;

    const tick = (now: number): void => {
      scheduledHandle = 0;
      if (destroyed || token !== runToken) return;
      const boundedTime = removeBoundaryGap(video.currentTime, direction, targetTime);
      if (boundedTime !== video.currentTime) video.currentTime = boundedTime;
      const reached =
        direction === 1 ? video.currentTime >= targetTime - frameDuration / 2 : video.currentTime <= targetTime + frameDuration / 2;
      if (reached) {
        settle();
        return;
      }
      const segment = segmentForTime(video.currentTime, direction);
      const rate = segmentRate(segment, video.currentTime);
      if (direction === 1) {
        video.playbackRate = rate;
      } else {
        // Reverse: never rely on a negative playbackRate; step on the same curve.
        video.pause();
        const delta = lastTick ? Math.min((now - lastTick) / 1000, 1 / 30) : 1 / 60;
        video.currentTime = Math.max(targetTime, video.currentTime - rate * delta);
      }
      lastTick = now;
      schedule(direction, tick);
    };

    if (direction === 1) {
      const segment = segmentForTime(video.currentTime, direction);
      video.playbackRate = segmentRate(segment, video.currentTime);
      void video
        .play()
        .then(() => {
          if (token !== runToken || destroyed) return;
          schedule(direction, tick);
        })
        .catch((error: unknown) => {
          if (token !== runToken || destroyed) return;
          running = false;
          options.onError?.(error);
        });
    } else {
      schedule(direction, tick);
    }
  };

  const seekInitialState = (): void => {
    if (destroyed) return;
    video.currentTime = stateTime(currentState);
  };
  if (video.readyState >= 1) seekInitialState();
  else video.addEventListener('loadedmetadata', seekInitialState, { once: true });

  const handleVideoError = (event: Event): void => {
    if (destroyed) return;
    cancelScheduled();
    video.pause();
    running = false;
    lastTick = 0;
    options.onError?.(video.error ?? event);
  };
  video.addEventListener('error', handleVideoError);

  // The media ran out before the last frame callback: the target (the last hold) is reached.
  const handleEnded = (): void => {
    if (destroyed || !running || runDirection !== 1) return;
    settle();
  };
  video.addEventListener('ended', handleEnded);

  return {
    goTo(state: number | string) {
      if (destroyed) return;
      targetState = resolveState(state);
      startRun();
    },
    step(direction: -1 | 1) {
      this.goTo(targetState + direction);
    },
    cancel() {
      runToken += 1;
      cancelScheduled();
      video.pause();
      running = false;
      lastTick = 0;
    },
    getState() {
      return {
        currentState,
        currentStateId: states[currentState].id,
        targetState,
        targetStateId: states[targetState].id,
        playing: running,
        currentTime: video.currentTime,
      };
    },
    destroy() {
      this.cancel();
      destroyed = true;
      video.removeEventListener('loadedmetadata', seekInitialState);
      video.removeEventListener('error', handleVideoError);
      video.removeEventListener('ended', handleEnded);
    },
  };
}
