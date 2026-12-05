// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { inkColor, mapInkColor, sheetInk } from '@/app/lib/inks';
import { useDarkSheet } from '@/app/hooks/useDarkSheet';
import { gradeStrokeClass, recencyColor } from '@/app/features/traces/lib/route-charts';

afterEach(() => {
  document.documentElement.removeAttribute('style');
  document.documentElement.classList.remove('dark');
});

describe('shared ink helper', () => {
  it('swaps day inks that vanish at night for their night pair, keeps spot inks', () => {
    expect(sheetInk('ink', true)).toBe('snow');
    expect(sheetInk('paper', true)).toBe('night');
    expect(sheetInk('ink', false)).toBe('ink');
    expect(sheetInk('brand-vif', true)).toBe('brand-vif');
  });

  it('reads colours from the tokens, so maps follow globals.css', () => {
    document.documentElement.style.setProperty('--color-brand-vif', '#e03e3e');
    document.documentElement.style.setProperty('--map-halo', '#0d1013');
    expect(inkColor('brand-vif')).toBe('#e03e3e');
    expect(inkColor('brand-vif', 0.5)).toBe('rgb(224 62 62 / 0.5)');
    expect(mapInkColor('halo')).toBe('#0d1013');
    expect(recencyColor('recent')).toBe('#e03e3e');
  });

  it('turns the unknown-date grey to snow on the night sheet', () => {
    document.documentElement.style.setProperty('--color-ink-3', '#5c6069');
    document.documentElement.style.setProperty('--color-snow-3', '#9aa3ad');
    expect(recencyColor('inconnu', false)).toBe('#5c6069');
    expect(recencyColor('inconnu', true)).toBe('#9aa3ad');
  });

  it('falls back to CanvasText when a token cannot be read', () => {
    expect(inkColor('hydro')).toBe('CanvasText');
  });

  it('gives SVG grade runs a token class, not a hex stroke', () => {
    expect(gradeStrokeClass('mur')).toBe('stroke-brand-strong');
    expect(gradeStrokeClass('descente')).toBe('stroke-hydro');
  });
});

describe('useDarkSheet', () => {
  it('follows the .dark class on <html>', async () => {
    const { result } = renderHook(() => useDarkSheet());
    expect(result.current).toBe(false);
    await act(async () => {
      document.documentElement.classList.add('dark');
      await Promise.resolve();
    });
    expect(result.current).toBe(true);
  });
});
