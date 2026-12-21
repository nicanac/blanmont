'use client';

/**
 * AnimatedContent — lightweight scroll/mount reveal powered by native IntersectionObserver
 * and the Web Animations API (zero runtime animation library dependency).
 * Preserves the React Bits AnimatedContent prop contract for all callers, honours
 * `prefers-reduced-motion: reduce`, and keeps content visible in SSR/no-WAAPI environments.
 */
import {
  useCallback,
  useEffect,
  useRef,
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
} from 'react';

export type AnimatedContentWipe = 'none' | 'up' | 'down' | 'left' | 'right' | 'center';
export type AnimatedContentStaggerFrom = 'start' | 'end' | 'center' | 'edges' | 'random';

export interface AnimatedContentProps extends Omit<HTMLAttributes<HTMLDivElement>, 'onAnimationStart'> {
  children?: ReactNode;
  container?: Element | string | null;
  distance?: number;
  direction?: 'vertical' | 'horizontal';
  reverse?: boolean;
  duration?: number;
  ease?: string;
  initialOpacity?: number;
  animateOpacity?: boolean;
  scale?: number;
  blur?: number;
  rotate?: number;
  tilt?: number;
  wipe?: AnimatedContentWipe;
  threshold?: number;
  delay?: number;
  stagger?: number;
  staggerFrom?: AnimatedContentStaggerFrom;
  trigger?: 'scroll' | 'mount';
  once?: boolean;
  scrub?: boolean | number;
  disappearAfter?: number;
  disappearDuration?: number;
  disappearEase?: string;
  onStart?: () => void;
  onComplete?: () => void;
  onDisappearanceComplete?: () => void;
  className?: string;
  style?: CSSProperties;
  ref?: Ref<HTMLDivElement>;
}

const POWER3_OUT = 'cubic-bezier(0.215, 0.61, 0.355, 1)';

function mapEasing(ease: string): string {
  if (ease.startsWith('cubic-bezier(') || ease === 'linear' || ease === 'ease' || ease === 'ease-in' || ease === 'ease-out' || ease === 'ease-in-out') {
    return ease;
  }
  if (ease.includes('.in')) return 'cubic-bezier(0.55, 0.055, 0.675, 0.19)';
  return POWER3_OUT;
}

function staggerOrder(count: number, from: AnimatedContentStaggerFrom): number[] {
  const indices = Array.from({ length: count }, (_, i) => i);
  if (from === 'end') return indices.reverse();
  if (from === 'center') {
    const mid = (count - 1) / 2;
    return indices.map((i) => Math.abs(i - mid));
  }
  if (from === 'edges') {
    const mid = (count - 1) / 2;
    return indices.map((i) => mid - Math.abs(i - mid));
  }
  return indices;
}

const AnimatedContent = ({
  children,
  container,
  distance = 100,
  direction = 'vertical',
  reverse = false,
  duration = 0.8,
  ease = 'power3.out',
  initialOpacity = 0,
  animateOpacity = true,
  scale = 1,
  blur = 0,
  rotate = 0,
  tilt = 0,
  threshold = 0.1,
  delay = 0,
  stagger = 0,
  staggerFrom = 'start',
  trigger = 'scroll',
  once = true,
  onStart,
  onComplete,
  className = '',
  style,
  ref: forwardedRef,
  ...props
}: AnimatedContentProps) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const setRef = useCallback(
    (node: HTMLDivElement | null) => {
      ref.current = node;
      if (typeof forwardedRef === 'function') forwardedRef(node);
      else if (forwardedRef) (forwardedRef as { current: HTMLDivElement | null }).current = node;
    },
    [forwardedRef]
  );
  const callbacksRef = useRef({ onStart, onComplete });
  callbacksRef.current = { onStart, onComplete };

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduce || typeof el.animate !== 'function') {
      callbacksRef.current.onComplete?.();
      return undefined;
    }

    const targets: HTMLElement[] =
      stagger > 0 && el.children.length > 0
        ? (Array.from(el.children) as HTMLElement[])
        : [el];

    const sign = reverse ? -1 : 1;
    const tx = direction === 'horizontal' ? distance * sign : 0;
    const ty = direction === 'vertical' ? distance * sign : 0;

    const fromTransformParts = [`translate3d(${tx}px, ${ty}px, 0)`];
    if (scale !== 1) fromTransformParts.push(`scale(${scale})`);
    if (rotate) fromTransformParts.push(`rotate(${rotate * sign}deg)`);
    if (tilt) {
      const tiltTransform =
        direction === 'horizontal'
          ? `perspective(900px) rotateY(${-tilt * sign}deg)`
          : `perspective(900px) rotateX(${tilt * sign}deg)`;
      fromTransformParts.push(tiltTransform);
    }

    const fromKeyframe: Keyframe = {
      transform: fromTransformParts.join(' '),
      opacity: animateOpacity ? initialOpacity : 1,
    };
    const toKeyframe: Keyframe = {
      transform: 'translate3d(0, 0, 0) scale(1)',
      opacity: 1,
    };
    if (blur > 0) {
      fromKeyframe.filter = `blur(${blur}px)`;
      toKeyframe.filter = 'blur(0px)';
    }

    const easing = mapEasing(ease);
    const durationMs = Math.max(duration * 1000, 1);
    const baseDelayMs = Math.max(delay * 1000, 0);
    const order = staggerOrder(targets.length, staggerFrom);
    const activeAnimations: Animation[] = [];

    const play = () => {
      callbacksRef.current.onStart?.();
      let remaining = targets.length;
      targets.forEach((target, idx) => {
        if (typeof target.animate !== 'function') {
          remaining -= 1;
          if (remaining === 0) callbacksRef.current.onComplete?.();
          return;
        }
        const anim = target.animate([fromKeyframe, toKeyframe], {
          duration: durationMs,
          delay: baseDelayMs + (stagger > 0 ? order[idx] * stagger * 1000 : 0),
          easing,
          fill: 'backwards',
        });
        activeAnimations.push(anim);
        anim.onfinish = () => {
          remaining -= 1;
          if (remaining === 0) callbacksRef.current.onComplete?.();
        };
      });
    };

    if (trigger === 'mount' || typeof IntersectionObserver === 'undefined') {
      play();
      return () => activeAnimations.forEach((a) => a.cancel());
    }

    let rootEl: Element | null = null;
    if (typeof container === 'string') rootEl = document.querySelector(container);
    else if (container instanceof Element) rootEl = container;

    const clampedThreshold = Math.min(Math.max(threshold, 0), 1);
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        play();
        if (once) observer.disconnect();
      },
      { root: rootEl, threshold: clampedThreshold }
    );
    observer.observe(el);

    return () => {
      observer.disconnect();
      activeAnimations.forEach((a) => a.cancel());
    };
  }, [
    container,
    distance,
    direction,
    reverse,
    duration,
    ease,
    initialOpacity,
    animateOpacity,
    scale,
    blur,
    rotate,
    tilt,
    threshold,
    delay,
    stagger,
    staggerFrom,
    trigger,
    once,
  ]);

  return (
    <div {...props} ref={setRef} className={className || undefined} style={style}>
      {children}
    </div>
  );
};

export default AnimatedContent;
