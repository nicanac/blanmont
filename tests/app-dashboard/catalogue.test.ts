import { describe, expect, it } from 'vitest';
import {
  APP_WIDGET_IDS,
  DEFAULT_APP_DASHBOARD,
  appDashboardRows,
  guestAppDashboard,
  isMembersOnly,
  normaliseAppDashboard,
} from '@/app/lib/app-dashboard';
import { AppDashboardSchema, safeValidate } from '@/app/lib/validation';

/** Phone-app dashboard blocks (docs/pwa.md « Mon tableau »). */

describe('app dashboard catalogue', () => {
  it('offers the vote, the calendar, the traces, the Carré Vert and the rest', () => {
    expect(APP_WIDGET_IDS).toEqual(['depart', 'sondage', 'calendrier', 'traces', 'carre-vert', 'pass', 'actualites', 'photos']);
    expect(DEFAULT_APP_DASHBOARD).toEqual(['depart', 'sondage', 'calendrier', 'traces', 'carre-vert', 'pass']);
  });

  it('keeps traces and the pass for members', () => {
    expect(APP_WIDGET_IDS.filter(isMembersOnly)).toEqual(['traces', 'pass']);
    expect(guestAppDashboard()).toEqual(['depart', 'sondage', 'calendrier', 'carre-vert']);
    expect(guestAppDashboard(['pass', 'photos', 'traces', 'sondage'])).toEqual(['photos', 'sondage']);
  });

  it.each([
    [undefined, DEFAULT_APP_DASHBOARD],
    [null, DEFAULT_APP_DASHBOARD],
    [[], DEFAULT_APP_DASHBOARD],
    ['sondage', DEFAULT_APP_DASHBOARD],
    [['meteo-retiree', 42], DEFAULT_APP_DASHBOARD],
    [['sondage', 'carre-vert'], ['sondage', 'carre-vert']],
    [['sondage', 'old-widget', 'sondage', 'traces'], ['sondage', 'traces']],
    // RTDB hands back an object once an index is missing.
    [{ 0: 'photos', 2: 'calendrier' }, ['photos', 'calendrier']],
  ])('normalises %j to %j', (stored, expected) => {
    expect(normaliseAppDashboard(stored)).toEqual(expected);
  });

  it('lists the chosen blocks first, in order, then the others switched off', () => {
    expect(appDashboardRows(['carre-vert', 'sondage'])).toEqual([
      { id: 'carre-vert', enabled: true },
      { id: 'sondage', enabled: true },
      { id: 'depart', enabled: false },
      { id: 'calendrier', enabled: false },
      { id: 'traces', enabled: false },
      { id: 'pass', enabled: false },
      { id: 'actualites', enabled: false },
      { id: 'photos', enabled: false },
    ]);
  });
});

describe('AppDashboardSchema', () => {
  it('accepts an ordered list of known blocks', () => {
    expect(safeValidate(AppDashboardSchema, { widgets: ['carre-vert', 'sondage'] })).toEqual({
      success: true,
      data: { widgets: ['carre-vert', 'sondage'] },
    });
  });

  it.each([
    [{ widgets: [] }, 'Gardez au moins un bloc sur votre tableau.'],
    [{ widgets: ['sondage', 'sondage'] }, 'Un bloc ne peut apparaître qu’une fois.'],
  ])('refuses %j', (input, message) => {
    const result = safeValidate(AppDashboardSchema, input);
    expect(result.success).toBe(false);
    if (!result.success) expect(result.errors[0].message).toBe(message);
  });

  it.each([{ widgets: ['admin'] }, { widgets: 'sondage' }, {}, null])('refuses malformed input %j', (input) => {
    expect(safeValidate(AppDashboardSchema, input).success).toBe(false);
  });
});
