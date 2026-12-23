import { describe, expect, it } from 'vitest';
import { withStoredValue } from '@/app/utils/stored-option';

describe('withStoredValue', () => {
  it('adds a stored value that is not in the list, once', () => {
    expect(withStoredValue(['VTT', 'Gravel'], 'Tous groupes')).toEqual(['VTT', 'Gravel', 'Tous groupes']);
    expect(withStoredValue(['VTT', 'Gravel'], 'VTT')).toEqual(['VTT', 'Gravel']);
    expect(withStoredValue(['VTT', 'Gravel'], '')).toEqual(['VTT', 'Gravel']);
  });
});
