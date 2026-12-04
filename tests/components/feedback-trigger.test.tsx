/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import FeedbackOverlay from '@/app/components/feedback/FeedbackOverlay';

describe('FeedbackOverlay trigger', () => {
  it('is a small square icon button at the bottom right, named « Donner un avis »', () => {
    render(<FeedbackOverlay />);

    const trigger = screen.getByRole('button', { name: 'Donner un avis' });
    // 44×44 touch target, no visible label (the name comes from aria-label, the tooltip shows it on hover).
    expect(trigger).toHaveClass('size-11', 'right-4', 'bottom-4');
    expect(trigger).not.toHaveClass('left-4');
    expect(trigger).toHaveTextContent('');
  });
});
