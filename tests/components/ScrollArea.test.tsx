/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import ScrollArea from '@/app/components/ui/ScrollArea';

/** jsdom has no layout: give the area a width, and run the observer as soon as it observes. */
function withWidths(scrollWidth: number, clientWidth: number): void {
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(scrollWidth);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(clientWidth);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(private readonly callback: () => void) {}
      observe(): void {
        this.callback();
      }
      unobserve(): void {}
      disconnect(): void {}
    }
  );
}

describe('ScrollArea', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('is a plain block while everything fits', () => {
    withWidths(300, 300);
    render(<ScrollArea label="Tableau">contenu</ScrollArea>);
    expect(screen.queryByRole('region')).not.toBeInTheDocument();
    expect(screen.queryByText(/Faites défiler/)).not.toBeInTheDocument();
  });

  it('can be reached with the keyboard and says there is more when it overflows', async () => {
    withWidths(600, 300);
    render(<ScrollArea label="Tableau">contenu</ScrollArea>);
    expect(await screen.findByRole('region', { name: 'Tableau' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByText(/Faites défiler/)).toBeInTheDocument();
  });
});
