/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as navigation from 'next/navigation';
import SmoothScroll from '@/app/components/layout/SmoothScroll';
import {
  focusAnchorTarget,
  inPageAnchorTarget,
  isPageScrollKey,
  isPageScrollLocked,
  isSmoothScrollRoute,
} from '@/app/lib/smooth-scroll';

vi.mock('next/navigation', () => ({ usePathname: vi.fn() }));

// Lenis stand-in: records every instance and the options it was built with.
const instances: Array<{
  options: Record<string, unknown>;
  scrollTo: ReturnType<typeof vi.fn>;
  reset: ReturnType<typeof vi.fn>;
  destroy: ReturnType<typeof vi.fn>;
}> = [];
vi.mock('lenis', () => ({
  default: class {
    options: Record<string, unknown>;
    scrollTo = vi.fn();
    reset = vi.fn();
    destroy = vi.fn();
    constructor(options: Record<string, unknown>) {
      this.options = options;
      instances.push(this);
    }
  },
}));

let reduceMotion = false;
let motionListener: (() => void) | undefined;

beforeEach(() => {
  instances.length = 0;
  reduceMotion = false;
  motionListener = undefined;
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      get matches() {
        return reduceMotion;
      },
      media: query,
      addEventListener: (_: string, fn: () => void) => {
        motionListener = fn;
      },
      removeEventListener: vi.fn(),
    }))
  );
  window.history.replaceState(null, '', '/rejoindre');
});

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  document.body.style.overflow = '';
  vi.unstubAllGlobals();
});

const click = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, defaultPrevented: false };

function link(href: string, attrs: Record<string, string> = {}): HTMLAnchorElement {
  const a = document.createElement('a');
  a.setAttribute('href', href);
  for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
  document.body.appendChild(a);
  return a;
}

function section(id: string): HTMLElement {
  const el = document.createElement('section');
  el.id = id;
  document.body.appendChild(el);
  return el;
}

describe('isSmoothScrollRoute', () => {
  it('runs on public routes and never in the back office', () => {
    expect(isSmoothScrollRoute('/')).toBe(true);
    expect(isSmoothScrollRoute('/traces/123')).toBe(true);
    expect(isSmoothScrollRoute('/administration-du-club')).toBe(true);
    expect(isSmoothScrollRoute('/admin')).toBe(false);
    expect(isSmoothScrollRoute('/admin/members')).toBe(false);
    expect(isSmoothScrollRoute(null)).toBe(false);
  });
});

describe('inPageAnchorTarget', () => {
  it('returns the element of a same-page fragment link', () => {
    const target = section('formulaire-essai');
    expect(inPageAnchorTarget(link('#formulaire-essai'), click)).toBe(target);
    expect(inPageAnchorTarget(link('/rejoindre#formulaire-essai'), click)).toBe(target);
  });

  it('decodes accented fragments', () => {
    const target = section('sécurité');
    expect(inPageAnchorTarget(link('#s%C3%A9curit%C3%A9'), click)).toBe(target);
  });

  it('leaves other pages, new tabs, downloads, modifier keys and unknown ids to the browser', () => {
    section('chute');
    expect(inPageAnchorTarget(link('/securite#chute'), click)).toBeNull();
    expect(inPageAnchorTarget(link('#chute', { target: '_blank' }), click)).toBeNull();
    expect(inPageAnchorTarget(link('#chute', { download: '' }), click)).toBeNull();
    expect(inPageAnchorTarget(link('#chute'), { ...click, metaKey: true })).toBeNull();
    expect(inPageAnchorTarget(link('#chute'), { ...click, button: 1 })).toBeNull();
    expect(inPageAnchorTarget(link('#chute'), { ...click, defaultPrevented: true })).toBeNull();
    expect(inPageAnchorTarget(link('#'), click)).toBeNull();
    expect(inPageAnchorTarget(link('#nowhere'), click)).toBeNull();
    expect(inPageAnchorTarget(link('/rejoindre'), click)).toBeNull();
  });
});

describe('isPageScrollLocked', () => {
  it('is true while a drawer or dialog sets overflow hidden on body or html', () => {
    expect(isPageScrollLocked()).toBe(false);
    document.body.style.overflow = 'hidden';
    expect(isPageScrollLocked()).toBe(true);
    document.body.style.overflow = '';
    document.documentElement.style.overflow = 'hidden';
    expect(isPageScrollLocked()).toBe(true);
    document.documentElement.style.overflow = '';
  });
});

describe('isPageScrollKey', () => {
  const key = (k: string, target: EventTarget | null = document.body) => ({ key: k, target, defaultPrevented: false });

  it('flags the keys that scroll the page', () => {
    for (const k of ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' ']) {
      expect(isPageScrollKey(key(k))).toBe(true);
    }
    expect(isPageScrollKey(key('Tab'))).toBe(false);
    expect(isPageScrollKey(key('a'))).toBe(false);
    expect(isPageScrollKey({ ...key('Home'), defaultPrevented: true })).toBe(false);
  });

  it('ignores keys typed in a field, and Space on a button or link', () => {
    const input = document.createElement('input');
    const button = document.createElement('button');
    document.body.append(input, button);
    expect(isPageScrollKey(key('Home', input))).toBe(false);
    expect(isPageScrollKey(key(' ', input))).toBe(false);
    expect(isPageScrollKey(key(' ', button))).toBe(false);
    expect(isPageScrollKey(key('PageDown', button))).toBe(true);
  });
});

describe('focusAnchorTarget', () => {
  it('makes a plain section focusable and focuses it', () => {
    const target = section('contenu');
    focusAnchorTarget(target);
    expect(target.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(target);
  });

  it('keeps the tabindex of an element that already has one', () => {
    const target = section('chute');
    target.setAttribute('tabindex', '0');
    focusAnchorTarget(target);
    expect(target.getAttribute('tabindex')).toBe('0');
  });
});

describe('SmoothScroll', () => {
  it('starts Lenis on a public page with touch left native and nested scrollers respected', async () => {
    vi.spyOn(navigation, 'usePathname').mockReturnValue('/rejoindre');
    render(<SmoothScroll />);
    await waitFor(() => expect(instances).toHaveLength(1));
    expect(instances[0].options).toMatchObject({ autoRaf: true, allowNestedScroll: true, stopInertiaOnNavigate: true });
    expect(instances[0].options.syncTouch).toBeUndefined();
  });

  it('steps aside while the page is scroll-locked', async () => {
    vi.spyOn(navigation, 'usePathname').mockReturnValue('/');
    render(<SmoothScroll />);
    await waitFor(() => expect(instances).toHaveLength(1));
    const prevent = instances[0].options.prevent as () => boolean;
    expect(prevent()).toBe(false);
    document.body.style.overflow = 'hidden';
    expect(prevent()).toBe(true);
  });

  it('does not start in the back office', async () => {
    vi.spyOn(navigation, 'usePathname').mockReturnValue('/admin/members');
    render(<SmoothScroll />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(instances).toHaveLength(0);
  });

  it('does not start with reduced motion, and stops when the setting turns on', async () => {
    reduceMotion = true;
    vi.spyOn(navigation, 'usePathname').mockReturnValue('/');
    render(<SmoothScroll />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(instances).toHaveLength(0);

    reduceMotion = false;
    motionListener?.();
    await waitFor(() => expect(instances).toHaveLength(1));

    reduceMotion = true;
    motionListener?.();
    expect(instances[0].destroy).toHaveBeenCalled();
  });

  it('eases an in-page link to its target, updates the URL, then focuses the target', async () => {
    vi.spyOn(navigation, 'usePathname').mockReturnValue('/rejoindre');
    render(<SmoothScroll />);
    await waitFor(() => expect(instances).toHaveLength(1));

    const target = section('formulaire-essai');
    const a = link('#formulaire-essai');
    const notPrevented = fireEvent.click(a);

    expect(notPrevented).toBe(false);
    expect(window.location.hash).toBe('#formulaire-essai');
    const [scrollTarget, options] = instances[0].scrollTo.mock.calls[0];
    expect(scrollTarget).toBe(target);

    (options as { onComplete: () => void }).onComplete();
    expect(document.activeElement).toBe(target);
  });

  it('only focuses the last target when clicks overlap', async () => {
    vi.spyOn(navigation, 'usePathname').mockReturnValue('/securite');
    window.history.replaceState(null, '', '/securite');
    render(<SmoothScroll />);
    await waitFor(() => expect(instances).toHaveLength(1));

    const first = section('chute');
    const second = section('urgence');
    fireEvent.click(link('#chute'));
    fireEvent.click(link('#urgence'));

    const [, firstOptions] = instances[0].scrollTo.mock.calls[0];
    const [, secondOptions] = instances[0].scrollTo.mock.calls[1];
    (firstOptions as { onComplete: () => void }).onComplete();
    expect(document.activeElement).not.toBe(first);
    (secondOptions as { onComplete: () => void }).onComplete();
    expect(document.activeElement).toBe(second);
  });

  it('drops the easing tail when a scroll key or the scrollbar takes over', async () => {
    vi.spyOn(navigation, 'usePathname').mockReturnValue('/');
    render(<SmoothScroll />);
    await waitFor(() => expect(instances).toHaveLength(1));

    fireEvent.keyDown(document.body, { key: 'Home' });
    expect(instances[0].reset).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    expect(instances[0].reset).toHaveBeenCalledTimes(1);
    fireEvent.pointerDown(document.documentElement);
    expect(instances[0].reset).toHaveBeenCalledTimes(2);
    fireEvent.pointerDown(document.body);
    expect(instances[0].reset).toHaveBeenCalledTimes(2);
  });

  it('stops a running eased scroll on client-side navigation', async () => {
    const spy = vi.spyOn(navigation, 'usePathname').mockReturnValue('/');
    const { rerender } = render(<SmoothScroll />);
    await waitFor(() => expect(instances).toHaveLength(1));
    spy.mockReturnValue('/le-club');
    rerender(<SmoothScroll />);
    expect(instances[0].reset).toHaveBeenCalled();
  });
});
