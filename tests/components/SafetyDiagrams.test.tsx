/**
 * @vitest-environment jsdom
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import React from 'react';
import { PelotonRoadDiagram, HalfWheelingDiagram } from '@/app/securite/SafetyDiagrams';

describe('SafetyDiagrams (#327)', () => {
  it('prints no lettering inside the double-file drawing; its measures are HTML', () => {
    const { container } = render(<PelotonRoadDiagram />);
    expect(container.querySelectorAll('svg text')).toHaveLength(0);
    // The labels that used to shrink to 3-5 px are now readable text.
    for (const label of ['Roue à roue', 'Entre les deux files', 'Voie opposée']) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText('30–50 cm')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /double file/ })).toBeInTheDocument();
  });

  it('keeps the Roue croisée lettering at 12 units on a 280-unit box and drops IMPACT', () => {
    const { container } = render(<HalfWheelingDiagram />);
    const texts = Array.from(container.querySelectorAll('svg text'));
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) expect(Number(text.getAttribute('fontSize') ?? text.getAttribute('font-size'))).toBeGreaterThanOrEqual(12);
    expect(container.textContent).not.toContain('IMPACT');
  });

  it('uses no stock rose / emerald / hex colour', () => {
    const source = readFileSync(
      path.join(process.cwd(), 'app/securite/SafetyDiagrams.tsx'),
      'utf8'
    );
    expect(source).not.toMatch(/(rose|emerald)-\d/);
    expect(source).not.toMatch(/(fill|stroke)=["']#/);
    expect(source).not.toMatch(/["']#[0-9a-fA-F]{3,8}["']/);
  });
});
