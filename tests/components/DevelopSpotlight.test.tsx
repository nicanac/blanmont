/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, fireEvent } from '@testing-library/react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import DevelopSpotlight from '@/app/members/DevelopSpotlight';

function mockMedia(matches: (query: string) => boolean): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: matches(query), media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe(): void {}
      disconnect(): void {}
    }
  );
}

/** jsdom has no PointerEvent: a mouse event carrying pointerType stands in for it. */
function pointer(type: string, target: Element, x: number, y: number): void {
  const event = new MouseEvent(type, { clientX: x, clientY: y, bubbles: type !== 'pointerenter' });
  Object.defineProperty(event, 'pointerType', { value: 'mouse' });
  fireEvent(target, event);
}

const sheet = (
  <DevelopSpotlight>
    <div data-develop data-testid="frame" />
  </DevelopSpotlight>
);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('DevelopSpotlight', () => {
  it('lights the sheet where a mouse comes in and puts it out when it leaves', () => {
    mockMedia((q) => q.includes('hover: hover') || q.includes('reduce'));
    const { container } = render(sheet);
    const root = container.firstElementChild as HTMLElement;

    pointer('pointerenter', root, 120, 80);
    expect(root).toHaveAttribute('data-lit');
    // Reduced motion: the light sits on the pointer at once.
    expect(root.style.getPropertyValue('--develop-x')).toBe('120.0px');
    expect(root.style.getPropertyValue('--develop-y')).toBe('80.0px');
    // Every portrait frame knows its offset in the sheet.
    expect((container.querySelector('[data-develop]') as HTMLElement).style.getPropertyValue('--develop-ox')).toBe('0.0px');

    pointer('pointerleave', root, 0, 0);
    expect(root).not.toHaveAttribute('data-lit');
  });

  it('does nothing on touch screens', () => {
    mockMedia(() => false);
    const { container } = render(sheet);
    const root = container.firstElementChild as HTMLElement;
    pointer('pointerenter', root, 10, 10);
    expect(root).not.toHaveAttribute('data-lit');
  });
});
