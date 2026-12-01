/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import FilterPill from '@/app/components/ui/FilterPill';

describe('FilterPill', () => {
  it('is a round 44 px button that exposes its state through aria-pressed', () => {
    render(<FilterPill active>Chaussée</FilterPill>);
    const pill = screen.getByRole('button', { name: 'Chaussée' });
    expect(pill).toHaveAttribute('type', 'button');
    expect(pill).toHaveAttribute('aria-pressed', 'true');
    expect(pill.className).toContain('rounded-full');
    expect(pill.className).toContain('min-h-[44px]');
    expect(pill.className).toContain('bg-ink');
  });

  it('uses the paper surface when inactive and forwards clicks', () => {
    const onClick = vi.fn();
    render(<FilterPill active={false} onClick={onClick}>Trafic</FilterPill>);
    const pill = screen.getByRole('button', { name: 'Trafic' });
    expect(pill).toHaveAttribute('aria-pressed', 'false');
    expect(pill.className).toContain('bg-paper-2');
    fireEvent.click(pill);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
