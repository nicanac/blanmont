import { describe, it, expect } from 'vitest';
import type { Trace } from '@/app/types';
import {
  activeChips,
  activeFilterCount,
  buildEntries,
  catalogueSummary,
  DEFAULT_STATE,
  EMPTY_FILTERS,
  estimateGroupDurations,
  facetCounts,
  facetOptions,
  filterEntries,
  fold,
  parseCatalogueParams,
  parseSurface,
  removeChip,
  serializeCatalogueParams,
  sortEntries,
  toggleFacet,
  traceDisplayName,
  traceEndpoints,
  tracePhoto,
  traceCardPhoto,
  traceRating,
  windCompatibility,
} from '@/app/features/traces/lib/catalogue';

function trace(over: Partial<Trace>): Trace {
  return {
    id: over.id ?? 'trace_x',
    name: 'Boucle',
    distance: 100,
    elevation: 900,
    surface: 'Road',
    quality: 3,
    description: '',
    ...over,
  };
}

// Shapes copied from the live catalogue (Notion base, Strava/Garmin imports, calendar).
const live: Trace[] = [
  trace({ id: 'a', name: 'Jett vers gembloux', distance: 95, elevation: 476, surface: '4 - good', rating: '⭐⭐⭐', direction: '← Ouest', start: 'Roux-miroir', end: 'Roux-miroir', lastDone: '2022-06-05', createdAt: '2022-11-02T12:21:00.000Z', photoUrl: 'https://tourpic-vector.maps.komoot.net/x.jpg' }),
  trace({ id: 'b', name: 'vers zolder', distance: 150, elevation: 0, surface: '6 - very good -> excellent', rating: '⭐⭐⭐⭐⭐', direction: '↗ Nord Ouest', start: 'Blanmont', end: 'Blanmont', lastDone: '2025-12-20', createdAt: '2022-12-30T12:32:00.000Z' }),
  trace({ id: 'c', name: 'stockeu_c_te_de_wanne', distance: 148.6574011835993, elevation: 0, surface: 'Road', quality: 3, status: 'To rate', direction: 'North', createdAt: '2025-12-21T10:00:00.000Z', photoUrl: '//static.garmincdn.com/com.garmin.connect/ui/images/logo.png' }),
  trace({ id: 'd', name: 'Pittoresque', distance: 189, elevation: 2501, surface: '5 - good -> very good', rating: '⭐⭐⭐⭐', direction: '↗ Nord Ouest', start: 'Achêne', end: 'Blanmont', createdAt: '2022-10-31T19:00:00.000Z' }),
  trace({ id: 'e', name: 'Tri opprebais', distance: 10, elevation: 42, surface: '2 - bad -> average', rating: '⭐⭐', direction: '↑ Nord', start: 'Opprebais', end: 'Opprebais', lastDone: '2024-05-19', createdAt: '2022-11-02T12:28:00.000Z' }),
  trace({ id: 'f', name: 'Crête de Meuse', distance: 0, elevation: 0, surface: 'Road', quality: 3, start: 'blanmont' }),
];

describe('trace display helpers', () => {
  it('cleans file-name style route names', () => {
    expect(traceDisplayName('stockeu_c_te_de_wanne')).toBe('Stockeu c te de wanne');
    expect(traceDisplayName('vers zolder #2')).toBe('Vers zolder');
    expect(traceDisplayName('2025_01_08_2009933350_')).toBe('2025 01 08 2009933350');
    expect(traceDisplayName('')).toBe('Parcours sans nom');
  });

  it('reads road-condition scores and surface types in French', () => {
    expect(parseSurface('6 - very good -> excellent')).toEqual({ key: 'etat-6', label: 'Très bon à excellent', score: 6 });
    expect(parseSurface('4 - good')?.label).toBe('Bon');
    expect(parseSurface('7 - Excellent')?.label).toBe('Excellent');
    expect(parseSurface('Road')).toEqual({ key: 'route', label: 'Route', score: null });
    expect(parseSurface('Gravel')?.label).toBe('Gravier');
    expect(parseSurface('VTT')?.key).toBe('vtt');
    expect(parseSurface('')).toBeNull();
    expect(parseSurface('Pavés')).toEqual({ key: 'autre-paves', label: 'Pavés', score: null });
  });

  it('counts the stars and leaves routes still to rate unrated', () => {
    expect(traceRating({ rating: '⭐⭐⭐⭐', quality: 3 })).toBe(4);
    expect(traceRating({ rating: '', quality: 3, status: 'To rate' })).toBeNull();
    expect(traceRating({ quality: 5 })).toBe(5);
    expect(traceRating({ quality: 0 })).toBeNull();
  });

  it('drops the Garmin logo and completes protocol-relative pictures', () => {
    expect(tracePhoto('//static.garmincdn.com/com.garmin.connect/logo.png')).toBeNull();
    expect(tracePhoto('//example.org/a.jpg')).toBe('https://example.org/a.jpg');
    expect(tracePhoto('  ')).toBeNull();
  });

  it('describes a loop or a point-to-point route', () => {
    expect(traceEndpoints('Blanmont', 'blanmont')).toBe('Boucle au départ de Blanmont');
    expect(traceEndpoints('Blanmont', undefined)).toBe('Boucle au départ de Blanmont');
    expect(traceEndpoints('Achêne', 'Blanmont')).toBe('De Achêne à Blanmont');
    expect(traceEndpoints(undefined, undefined)).toBeNull();
  });

  it('folds accents, case and separators for search', () => {
    expect(fold('Crête_de-Meuse')).toBe('crete de meuse');
  });
});

describe('catalogue entries', () => {
  const entries = buildEntries(live);
  const byId = (id: string) => entries.find((e) => e.trace.id === id)!;

  it('treats a zero distance or elevation as unknown', () => {
    expect(byId('f').distance).toBeNull();
    expect(byId('f').distanceBand).toBeNull();
    expect(byId('b').elevation).toBeNull();
    expect(byId('b').climbBand).toBeNull();
  });

  it('puts routes in distance and climb bands', () => {
    expect(byId('a').distanceBand).toBe('moyen');
    expect(byId('c').distanceBand).toBe('long');
    expect(byId('d').distanceBand).toBe('tres-long');
    expect(byId('e').distanceBand).toBe('court');
    expect(byId('d').climbBand).toBe('montagneux');
    expect(byId('a').climbBand).toBe('roulant');
  });

  it('groups departures written in different cases', () => {
    const { starts } = facetOptions(entries);
    expect(starts[0]).toEqual({ value: 'blanmont', label: 'Blanmont' });
    expect(starts.map((s) => s.value)).toEqual(['blanmont', 'achene', 'opprebais', 'roux miroir']);
  });

  it('orders surfaces from the best road to the plain types', () => {
    expect(facetOptions(entries).surfaces.map((s) => s.label)).toEqual([
      'Très bon à excellent',
      'Bon à très bon',
      'Bon',
      'Mauvais à moyen',
      'Route',
    ]);
  });

  it('summarises the catalogue for the cartouche', () => {
    expect(catalogueSummary(entries)).toEqual({ count: 6, minKm: 10, maxKm: 189, startCount: 4 });
  });
});

describe('filtering, counting and sorting', () => {
  const entries = buildEntries(live);
  const ids = (list: { trace: Trace }[]) => list.map((e) => e.trace.id);

  it('searches names, places and French labels, ignoring accents', () => {
    expect(ids(filterEntries(entries, { ...EMPTY_FILTERS, query: 'achene' }))).toEqual(['d']);
    expect(ids(filterEntries(entries, { ...EMPTY_FILTERS, query: 'nord ouest' }))).toEqual(['b', 'd']);
    expect(ids(filterEntries(entries, { ...EMPTY_FILTERS, query: 'wanne' }))).toEqual(['c']);
  });

  it('combines values of one facet with OR and facets with AND', () => {
    const f = { ...EMPTY_FILTERS, distance: ['court', 'tres-long'] as const, starts: ['achene'] };
    expect(ids(filterEntries(entries, { ...f, distance: [...f.distance] }))).toEqual(['d']);
    expect(ids(filterEntries(entries, { ...EMPTY_FILTERS, directions: ['NO', 'O'] }))).toEqual(['a', 'b', 'd']);
  });

  it('counts each facet against the other active filters only', () => {
    const counts = facetCounts(entries, { ...EMPTY_FILTERS, starts: ['blanmont'] });
    // The departure facet still counts every place, so a second one can be added.
    expect(counts.starts).toEqual({ blanmont: 2, achene: 1, opprebais: 1, 'roux miroir': 1 });
    // Other facets only count the Blanmont routes (b: 150 km, f: unknown distance).
    expect(counts.distance).toEqual({ long: 1 });
  });

  it('sorts best rated first and sinks unknown values', () => {
    expect(ids(sortEntries(entries, 'note'))).toEqual(['b', 'd', 'a', 'f', 'e', 'c']);
    expect(ids(sortEntries(entries, 'distance-asc')).at(-1)).toBe('f');
    expect(ids(sortEntries(entries, 'denivele-desc')).slice(0, 3)).toEqual(['d', 'a', 'e']);
    expect(ids(sortEntries(entries, 'roules')).slice(0, 3)).toEqual(['b', 'e', 'a']);
    expect(ids(sortEntries(entries, 'recents'))[0]).toBe('c');
    expect(ids(sortEntries(entries, 'nom'))[0]).toBe('f');
  });

  it('builds and removes chips', () => {
    const options = facetOptions(entries);
    let f = toggleFacet(EMPTY_FILTERS, 'starts', 'achene');
    f = toggleFacet(f, 'surfaces', 'etat-5');
    f = { ...f, query: 'meuse' };
    const chips = activeChips(f, options);
    expect(chips.map((c) => c.label)).toEqual(['« meuse »', 'Départ Achêne', 'Bon à très bon']);
    expect(activeFilterCount(f)).toBe(3);
    const cleared = chips.reduce(removeChip, f);
    expect(cleared).toEqual(EMPTY_FILTERS);
  });
});

describe('URL state', () => {
  it('round-trips filters, sort and view', () => {
    const state = {
      filters: { ...EMPTY_FILTERS, query: 'meuse', distance: ['long' as const], starts: ['blanmont'], directions: ['NO' as const], surfaces: ['etat-5'] },
      sort: 'distance-asc' as const,
      view: 'liste' as const,
    };
    const params = serializeCatalogueParams(state);
    expect(params.toString()).toBe('q=meuse&distance=long&depart=blanmont&direction=NO&revetement=etat-5&tri=distance-asc&vue=liste');
    expect(parseCatalogueParams(params)).toEqual(state);
  });

  it('leaves defaults out and ignores unknown values while supporting carte view and extra facets', () => {
    expect(serializeCatalogueParams(DEFAULT_STATE).toString()).toBe('');
    const parsed = parseCatalogueParams(
      new URLSearchParams('distance=x&distance=court&direction=Z&tri=hack&vue=invalide&revetement=<b>')
    );
    expect(parsed.filters.distance).toEqual(['court']);
    expect(parsed.filters.directions).toEqual([]);
    expect(parsed.filters.surfaces).toEqual([]);
    expect(parsed.sort).toBe(DEFAULT_STATE.sort);
    expect(parsed.view).toBe('grille');

    const mapAndFacets = parseCatalogueParams(
      new URLSearchParams('vue=carte&note=4&gpx=1&vent=1')
    );
    expect(mapAndFacets.view).toBe('carte');
    expect(mapAndFacets.filters.minRating).toBe(4);
    expect(mapAndFacets.filters.gpxOnly).toBe(true);
    expect(mapAndFacets.filters.windMatch).toBe(true);
  });

  it('rejects Komoot tour HTML pages, decodes &amp;, and resizes card thumbnails', () => {
    expect(tracePhoto('https://www.komoot.com/tour/968833009')).toBeNull();
    expect(tracePhoto('https://www.komoot.fr/tour/123/embed')).toBeNull();
    expect(tracePhoto('https://tourpic-vector.maps.komoot.net/r/big/abc?width=768&amp;height=576&amp;crop=true')).toBe(
      'https://tourpic-vector.maps.komoot.net/r/big/abc?width=768&height=576&crop=true'
    );
    expect(
      traceCardPhoto('https://tourpic-vector.maps.komoot.net/r/big/abc?width=768&height=576&crop=true')
    ).toBe('https://tourpic-vector.maps.komoot.net/r/big/abc?width=480&height=320&crop=true');
    expect(traceCardPhoto('https://example.org/photo.jpg')).toBe('https://example.org/photo.jpg');
    expect(traceEndpoints('Achêne', 'Achêne')).toBe('Boucle au départ d’Achêne');
    expect(traceEndpoints('Blanmont', 'Blanmont')).toBe('Boucle au départ de Blanmont');
    expect(windCompatibility(45, 50)).toBe('favorable');
    expect(windCompatibility(225, 45)).toBe('contraire');
    expect(windCompatibility(135, 45)).toBe('lateral');
    const durations = estimateGroupDurations(90, 900);
    expect(durations).toHaveLength(4);
    expect(durations[0].code).toBe('GR1');
    expect(durations[0].duration).toBe('3h36');
  });
});

describe('mapLink', () => {
  it('names the map service in a verb-first label', async () => {
    const { mapLink } = await import('@/app/features/traces/lib/catalogue');
    expect(mapLink('https://www.komoot.fr/tour/968833009?ref=aso')?.label).toBe('Voir sur Komoot');
    expect(mapLink('https://www.strava.com/routes/1')?.label).toBe('Voir sur Strava');
    expect(mapLink('https://connect.garmin.com/modern/course/1')?.label).toBe('Voir sur Garmin Connect');
    expect(mapLink('https://example.org/map')?.label).toBe('Voir la carte');
  });

  it('refuses empty and non-web links', async () => {
    const { mapLink } = await import('@/app/features/traces/lib/catalogue');
    expect(mapLink('')).toBeNull();
    expect(mapLink('javascript:alert(1)')).toBeNull();
    expect(mapLink('not a url')).toBeNull();
  });
});
