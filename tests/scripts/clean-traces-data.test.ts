import { describe, it, expect } from 'vitest';
import type { Trace } from '@/app/types';
import {
  buildTraceCleanupPatch,
  cleanTraceTitle,
  findDuplicateTraceIds,
} from '@/scripts/lib/trace-cleanup';

function trace(over: Partial<Trace>): Trace {
  return {
    id: over.id ?? 't1',
    name: 'Boucle',
    distance: 80,
    elevation: 600,
    surface: 'Road',
    quality: 3,
    description: '',
    ...over,
  };
}

describe('clean-traces-data helpers', () => {
  it('cleans timestamps, underscores, encoding typos, and duplicate suffixes', () => {
    expect(cleanTraceTitle('2025_01_08_2009933350_stockeu_c te_de_wanne (1)')).toBe(
      'Stockeu Côte de wanne'
    );
    expect(cleanTraceTitle('Jett vers Lomgueville')).toBe('Jette vers Longueville');
    expect(cleanTraceTitle('LIoret demar')).toBe('Lloret de Mar');
  });

  it('builds a non-destructive patch fixing title, placeholder photoUrl, precision, and surface split', () => {
    const dirty = trace({
      id: 't-dirty',
      name: '2025_01_08_2009933350_c te_nord',
      photoUrl: 'https://www.komoot.com/tour/123456',
      distance: 148.65740118,
      surface: '5 - good -> very good',
    });

    expect(buildTraceCleanupPatch(dirty)).toEqual({
      name: 'Côte nord',
      photoUrl: '',
      distance: 148.7,
      roadCondition: 5,
      surfaceType: 'route',
    });

    const garminLogo = trace({
      id: 't-garmin',
      photoUrl: '//static.garmincdn.com/com.garmin.connect/content/images/garmin-connect-fb2.gif',
    });
    expect(buildTraceCleanupPatch(garminLogo)).toEqual({
      photoUrl: '',
      surfaceType: 'route',
    });
  });

  it('identifies duplicate candidates while keeping the richest record first without deleting anything', () => {
    const sparse = trace({ id: 't-old', name: 'Tour de Villers (1)', distance: 80 });
    const rich = trace({
      id: 't-rich',
      name: 'Tour de Villers',
      distance: 80.5,
      polyline: '_p~iF~ps|U_ulLnnqC',
      elevation: 720,
      photoUrl: 'https://tourpic.maps.komoot.net/ok.jpg',
      description: 'Classique du printemps',
    });
    const other = trace({ id: 't-other', name: 'Vallée de la Meuse', distance: 120 });

    expect(findDuplicateTraceIds([sparse, rich, other])).toEqual([['t-rich', 't-old']]);
  });
});
