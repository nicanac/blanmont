/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import MarkdownText from '@/app/admin/logs/components/MarkdownText';

describe('committee report on screen', () => {
  it('prints titles, lists and bold without their Markdown signs', () => {
    const { container } = render(
      <MarkdownText text={'### Rapport\n\n#### Chiffres\n- **3 événements** relevés\n- rien à signaler\n\n---\n*Généré ce jour*'} />
    );
    expect(screen.getByRole('heading', { level: 4, name: 'Rapport' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 5, name: 'Chiffres' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText('3 événements').tagName).toBe('STRONG');
    expect(screen.getByRole('separator')).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[#*]|---/);
  });
});
