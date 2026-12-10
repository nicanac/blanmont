/** @vitest-environment jsdom */
import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { UploadProgress } from '@/app/components/ui/UploadProgress';

describe('UploadProgress', () => {
  it('labels measured transfer progress for assistive technology', () => {
    render(<UploadProgress value={42} label="Téléversement de la photo…" />);
    const bar = screen.getByRole('progressbar', { name: 'Téléversement de la photo…' });
    expect(bar).toHaveAttribute('aria-valuenow', '42');
    expect(bar).toHaveAttribute('aria-valuemax', '100');
    expect(screen.getByRole('status')).toHaveTextContent('Téléversement de la photo…');
  });

  it('does not announce a percentage for processing of unknown duration', () => {
    const { rerender } = render(<UploadProgress value={25} label="Téléversement…" />);
    rerender(<UploadProgress value={null} label="Traitement de la photo…" />);
    expect(
      screen.getByRole('progressbar', { name: 'Traitement de la photo…' })
    ).not.toHaveAttribute('aria-valuenow');
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuetext',
      'Traitement de la photo…'
    );
    expect(screen.getByRole('status')).toHaveTextContent('Traitement de la photo…');
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });
});
