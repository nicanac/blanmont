import { isContainingBlock } from '@floating-ui/utils/dom';
import { describe, expect, it } from 'vitest';

/**
 * Regression test for #514: the « Par page » dropdown of /admin/traces opened off screen.
 *
 * The footer of a paged table is a size container (`@container`, container-type: inline-size). Older
 * @floating-ui/utils (< 0.2.12) counted container-type as a containing block for `position: fixed`, so
 * the Select panel was shifted by the footer's offset, but browsers do not (the spec dropped layout
 * containment from container-type): the panel landed hundreds of pixels above the trigger.
 * Keep @floating-ui/react-dom at 2.1.9 or later, which depends on the fixed utils.
 */
describe('Floating UI containing blocks (Select panel placement)', () => {
  it('does not treat a size container as the containing block of a fixed panel', () => {
    expect(isContainingBlock({ containerType: 'inline-size' } as CSSStyleDeclaration)).toBe(false);
    expect(isContainingBlock({ containerType: 'size' } as CSSStyleDeclaration)).toBe(false);
  });

  it('still treats a real containing block as one', () => {
    expect(isContainingBlock({ transform: 'translateX(1px)' } as CSSStyleDeclaration)).toBe(true);
    expect(isContainingBlock({ contain: 'layout' } as CSSStyleDeclaration)).toBe(true);
  });
});
