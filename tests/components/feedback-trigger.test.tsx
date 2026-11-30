/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import FeedbackOverlay from '@/app/components/feedback/FeedbackOverlay';

describe('FeedbackOverlay trigger', () => {
  it('shrinks to a 44px icon on phones and keeps « Donner un avis » as its name', () => {
    render(<FeedbackOverlay />);

    const trigger = screen.getByRole('button', { name: 'Donner un avis' });
    // Touch target stays 44×44 when the label is hidden.
    expect(trigger).toHaveClass('min-h-[44px]', 'min-w-[44px]');
    // The label is only visually hidden below `sm`, so the floating button covers less of the page.
    expect(screen.getByText('Donner un avis')).toHaveClass('max-sm:sr-only');
  });
});
