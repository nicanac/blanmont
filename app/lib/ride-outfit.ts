/**
 * Ride outfit guide: what to wear (and to carry) for a club ride, from the forecast over the
 * ride window. Pure functions, no I/O: the forecast comes from `getRideConditions` (weather.ts).
 *
 * Model (sources: Cycling Weekly, Canyon and Cyclingnews temperature guides, consolidated):
 * - The outfit is picked on an *effective* temperature: the lowest apparent temperature of the
 *   ride window (Open-Meteo `apparent_temperature` already includes wind and humidity), minus the
 *   wind the rider makes at a group pace (2 °C, 3 °C between 5 and 10 °C where it bites most),
 *   plus the member's own comfort shift (frileux −3 °C, chaud +3 °C).
 * - Hands and feet get cold first: gloves and feet are chosen one band colder than the body.
 * - "Start slightly cold": when the ride warms up by 5 °C or more, the layers the warm end of
 *   the ride would not need are marked removable (pocket them on the road).
 * - Rain, wind, sun, darkness and heat add their own items and alerts on top of the band.
 */

export type ComfortProfile = 'frileux' | 'normal' | 'chaud';

export const COMFORT_OFFSET: Record<ComfortProfile, number> = {
  frileux: -3,
  normal: 0,
  chaud: 3,
};

/** Weather over the ride window (start hour to the expected finish). */
export interface RideConditions {
  /** Air temperature at the start, °C. */
  tempStart: number;
  /** Highest air temperature during the ride, °C. */
  tempMax: number;
  /** Lowest air temperature during the ride, °C. */
  tempMin: number;
  /** Lowest apparent ("ressenti") temperature during the ride, °C. */
  feelsMin: number;
  /** Highest apparent temperature during the ride, °C. */
  feelsMax: number;
  /** Mean wind at 10 m, km/h. */
  windSpeed: number;
  /** Strongest gust, km/h. */
  windGusts: number;
  /** Highest rain probability of the window, %. */
  precipitationProb: number;
  /** Total precipitation over the window, mm. */
  precipitationMm: number;
  /** WMO weather code at the start. */
  weatherCode: number;
  /** Highest UV index of the window. */
  uvMax: number;
  /** Some hours of the window are before sunrise or after sunset. */
  dark: boolean;
  /** Ride window used, in hours. */
  hours: number;
}

export type OutfitBand =
  | 'canicule'
  | 'chaud'
  | 'doux'
  | 'tempere'
  | 'frais'
  | 'froid'
  | 'tres-froid'
  | 'glacial'
  | 'gel';

/** Lower edge (°C, effective) of each band, warmest first. */
const BANDS: readonly { id: OutfitBand; min: number; label: string }[] = [
  { id: 'canicule', min: 28, label: 'Canicule' },
  { id: 'chaud', min: 22, label: 'Chaud' },
  { id: 'doux', min: 18, label: 'Doux' },
  { id: 'tempere', min: 15, label: 'Tempéré' },
  { id: 'frais', min: 12, label: 'Frais' },
  { id: 'froid', min: 8, label: 'Froid' },
  { id: 'tres-froid', min: 4, label: 'Très froid' },
  { id: 'glacial', min: 0, label: 'Glacial' },
  { id: 'gel', min: -Infinity, label: 'Grand froid' },
];

export function bandFor(effective: number): OutfitBand {
  return (BANDS.find((b) => effective >= b.min) ?? BANDS[BANDS.length - 1]).id;
}

export function bandLabel(band: OutfitBand): string {
  return BANDS.find((b) => b.id === band)?.label ?? '';
}

const bandIndex = (band: OutfitBand): number => BANDS.findIndex((b) => b.id === band);

/** Body zones of the figure (front view), head to feet. */
export type BodyZone =
  | 'tete'
  | 'cou'
  | 'torse'
  | 'bras'
  | 'avant-bras'
  | 'mains'
  | 'cuisses'
  | 'genoux'
  | 'tibias'
  | 'pieds';

export const BODY_ZONES: readonly BodyZone[] = [
  'tete',
  'cou',
  'torse',
  'bras',
  'avant-bras',
  'mains',
  'cuisses',
  'genoux',
  'tibias',
  'pieds',
];

export type GarmentId =
  | 'maillot-leger'
  | 'maillot-mc'
  | 'maillot-ml'
  | 'maillot-thermique'
  | 'sous-maillot'
  | 'sous-maillot-thermique'
  | 'manchettes'
  | 'gilet'
  | 'veste-coupe-vent'
  | 'veste-hiver'
  | 'veste-pluie'
  | 'cuissard'
  | 'genouilleres'
  | 'jambieres'
  | 'collant'
  | 'collant-thermique'
  | 'mitaines'
  | 'gants-fins'
  | 'gants-hiver'
  | 'gants-homard'
  | 'socquettes'
  | 'chaussettes-laine'
  | 'couvre-orteils'
  | 'couvre-chaussures'
  | 'bandeau'
  | 'sous-casque'
  | 'casquette'
  | 'tour-de-cou'
  | 'lunettes-solaires'
  | 'lunettes-claires'
  | 'creme-solaire'
  | 'eclairage'
  | 'garde-boue'
  | 'bidons';

export type GarmentGroup = 'haut' | 'bas' | 'extremites' | 'accessoires';

interface GarmentSpec {
  label: string;
  group: GarmentGroup;
  /** Insulation each zone gains (1 light layer … 3 thick), for the figure. */
  covers?: Partial<Record<BodyZone, number>>;
  /** Waterproof shell. */
  shell?: boolean;
}

export const GARMENTS: Record<GarmentId, GarmentSpec> = {
  'maillot-leger': { label: 'Maillot léger manches courtes', group: 'haut', covers: { torse: 1, bras: 1 } },
  'maillot-mc': { label: 'Maillot manches courtes', group: 'haut', covers: { torse: 1, bras: 1 } },
  'maillot-ml': { label: 'Maillot manches longues', group: 'haut', covers: { torse: 1, bras: 1, 'avant-bras': 1 } },
  'maillot-thermique': {
    label: 'Maillot thermique manches longues',
    group: 'haut',
    covers: { torse: 2, bras: 2, 'avant-bras': 2 },
  },
  'sous-maillot': { label: 'Sous-maillot léger', group: 'haut', covers: { torse: 1 } },
  'sous-maillot-thermique': {
    label: 'Sous-maillot thermique',
    group: 'haut',
    covers: { torse: 1, bras: 1, 'avant-bras': 1 },
  },
  manchettes: { label: 'Manchettes', group: 'haut', covers: { bras: 1, 'avant-bras': 1 } },
  gilet: { label: 'Gilet coupe-vent', group: 'haut', covers: { torse: 1 } },
  'veste-coupe-vent': {
    label: 'Veste coupe-vent',
    group: 'haut',
    covers: { torse: 1, bras: 1, 'avant-bras': 1 },
  },
  'veste-hiver': {
    label: 'Veste thermique hiver',
    group: 'haut',
    covers: { torse: 2, bras: 2, 'avant-bras': 2, cou: 1 },
  },
  'veste-pluie': {
    label: 'Veste imperméable',
    group: 'haut',
    covers: { torse: 1, bras: 1, 'avant-bras': 1 },
    shell: true,
  },
  cuissard: { label: 'Cuissard court', group: 'bas', covers: { cuisses: 1 } },
  genouilleres: { label: 'Genouillères', group: 'bas', covers: { genoux: 1 } },
  jambieres: { label: 'Jambières', group: 'bas', covers: { cuisses: 1, genoux: 1, tibias: 1 } },
  collant: { label: 'Collant long', group: 'bas', covers: { cuisses: 1, genoux: 1, tibias: 1 } },
  'collant-thermique': {
    label: 'Collant long thermique',
    group: 'bas',
    covers: { cuisses: 2, genoux: 2, tibias: 2 },
  },
  mitaines: { label: 'Mitaines', group: 'extremites', covers: { mains: 1 } },
  'gants-fins': { label: 'Gants longs fins', group: 'extremites', covers: { mains: 1 } },
  'gants-hiver': { label: "Gants d'hiver", group: 'extremites', covers: { mains: 2 } },
  'gants-homard': { label: 'Gants homard', group: 'extremites', covers: { mains: 3 } },
  socquettes: { label: 'Socquettes légères', group: 'extremites' },
  'chaussettes-laine': { label: 'Chaussettes en laine', group: 'extremites', covers: { pieds: 1 } },
  'couvre-orteils': { label: 'Couvre-orteils', group: 'extremites', covers: { pieds: 1 } },
  'couvre-chaussures': {
    label: 'Couvre-chaussures néoprène',
    group: 'extremites',
    covers: { pieds: 2 },
  },
  bandeau: { label: 'Bandeau couvre-oreilles', group: 'extremites', covers: { tete: 1 } },
  'sous-casque': { label: 'Sous-casque', group: 'extremites', covers: { tete: 2 } },
  casquette: { label: 'Casquette sous le casque', group: 'extremites', covers: { tete: 1 } },
  'tour-de-cou': { label: 'Tour de cou', group: 'extremites', covers: { cou: 1 } },
  'lunettes-solaires': { label: 'Lunettes, verres teintés', group: 'accessoires' },
  'lunettes-claires': { label: 'Lunettes, verres clairs', group: 'accessoires' },
  'creme-solaire': { label: 'Crème solaire', group: 'accessoires' },
  eclairage: { label: 'Éclairage avant et arrière', group: 'accessoires' },
  'garde-boue': { label: 'Garde-boue', group: 'accessoires' },
  bidons: { label: 'Deux bidons', group: 'accessoires' },
};

/** Base outfit per band, without hands and feet (picked one band colder). */
const BODY_BY_BAND: Record<OutfitBand, GarmentId[]> = {
  canicule: ['maillot-leger', 'cuissard'],
  chaud: ['maillot-mc', 'cuissard'],
  doux: ['maillot-mc', 'cuissard'],
  tempere: ['sous-maillot', 'maillot-mc', 'manchettes', 'cuissard'],
  frais: ['sous-maillot', 'maillot-ml', 'gilet', 'cuissard', 'jambieres'],
  froid: ['sous-maillot-thermique', 'maillot-ml', 'veste-coupe-vent', 'collant', 'tour-de-cou'],
  'tres-froid': ['sous-maillot-thermique', 'veste-hiver', 'collant-thermique', 'tour-de-cou'],
  glacial: ['sous-maillot-thermique', 'maillot-thermique', 'veste-hiver', 'collant-thermique', 'tour-de-cou'],
  gel: ['sous-maillot-thermique', 'maillot-thermique', 'veste-hiver', 'collant-thermique', 'tour-de-cou'],
};

const EXTREMITIES_BY_BAND: Record<OutfitBand, GarmentId[]> = {
  canicule: ['socquettes'],
  chaud: ['mitaines', 'socquettes'],
  doux: ['mitaines', 'socquettes'],
  tempere: ['mitaines', 'socquettes'],
  frais: ['gants-fins', 'couvre-orteils'],
  froid: ['gants-fins', 'couvre-chaussures', 'bandeau'],
  'tres-froid': ['gants-hiver', 'couvre-chaussures', 'chaussettes-laine', 'sous-casque'],
  glacial: ['gants-homard', 'couvre-chaussures', 'chaussettes-laine', 'sous-casque'],
  gel: ['gants-homard', 'couvre-chaussures', 'chaussettes-laine', 'sous-casque'],
};

/** Packable layer taken "just in case" in the mild bands (cool start, descents, a stop). */
const CARRY_BY_BAND: Partial<Record<OutfitBand, GarmentId[]>> = {
  doux: ['gilet'],
  tempere: ['gilet'],
};

export type OutfitMode = 'porter' | 'emporter';

export interface OutfitItem {
  id: GarmentId;
  label: string;
  group: GarmentGroup;
  /** Worn at the start, or carried in a pocket. */
  mode: OutfitMode;
  /** Worn at the start but not needed once the ride warms up: pocket it on the road. */
  removable?: boolean;
  /** Short why, printed beside the item ("Pluie 70 %"). */
  reason?: string;
}

export type AlertTone = 'ambre' | 'brand' | 'hydro';

export interface OutfitAlert {
  id: 'verglas' | 'orage' | 'rafales' | 'chaleur' | 'nuit';
  tone: AlertTone;
  text: string;
}

export interface OutfitAdvice {
  band: OutfitBand;
  bandLabel: string;
  /** Effective temperature the outfit is chosen for, °C (rounded). */
  effective: number;
  items: OutfitItem[];
  alerts: OutfitAlert[];
  /** Up to three key items, for the one-line summary. */
  highlights: string[];
  /** Insulation layers per body zone (0 bare … 3+), for the figure. */
  coverage: Record<BodyZone, number>;
  /** Zones under a waterproof shell. */
  shell: BodyZone[];
}

const NBSP = ' ';
/** "7 °C", French spacing. */
export const deg = (n: number): string => `${Math.round(n)}${NBSP}°C`;

/** Wind the rider makes at a group pace (≈ 27 km/h), as degrees to take off. */
export function ridingChill(feels: number): number {
  return feels >= 5 && feels <= 10 ? 3 : 2;
}

export function effectiveTemperature(feels: number, comfort: ComfortProfile = 'normal'): number {
  return feels - ridingChill(feels) + COMFORT_OFFSET[comfort];
}

const RAIN_CODES = (code: number): boolean =>
  (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;

function bandItems(band: OutfitBand, extremitiesBand: OutfitBand): GarmentId[] {
  return [...BODY_BY_BAND[band], ...EXTREMITIES_BY_BAND[extremitiesBand]];
}

function colderBand(band: OutfitBand): OutfitBand {
  return BANDS[Math.min(bandIndex(band) + 1, BANDS.length - 1)].id;
}

/**
 * The outfit for a ride. `conditions` is the forecast over the ride window; `comfort` the
 * member's own setting (stored on their device).
 */
export function adviseOutfit(conditions: RideConditions, comfort: ComfortProfile = 'normal'): OutfitAdvice {
  const c = conditions;
  const effective = effectiveTemperature(c.feelsMin, comfort);
  const effectiveEnd = effectiveTemperature(c.feelsMax, comfort);
  const band = bandFor(effective);
  const warmBand = bandFor(effectiveEnd);

  const startIds = bandItems(band, colderBand(band));
  // What the warm end of the ride calls for: layers missing there come off on the road.
  const endIds = new Set(bandItems(warmBand, colderBand(warmBand)));
  const warmsUp = c.feelsMax - c.feelsMin >= 5 && warmBand !== band;

  const items = new Map<GarmentId, OutfitItem>();
  const add = (id: GarmentId, mode: OutfitMode, extra: Partial<OutfitItem> = {}): void => {
    const prev = items.get(id);
    // A worn item never becomes "carried"; reasons accumulate on the first one set.
    if (prev) {
      if (prev.mode === 'emporter' && mode === 'porter') prev.mode = 'porter';
      if (!prev.reason && extra.reason) prev.reason = extra.reason;
      return;
    }
    const spec = GARMENTS[id];
    items.set(id, { id, label: spec.label, group: spec.group, mode, ...extra });
  };

  for (const id of startIds) {
    const removable = warmsUp && !endIds.has(id) && GARMENTS[id].group !== 'accessoires';
    add(id, 'porter', removable ? { removable: true } : {});
  }
  for (const id of CARRY_BY_BAND[band] ?? []) add(id, 'emporter');
  if (warmsUp) {
    const why = `${deg(c.tempStart)} au départ, ${deg(c.tempMax)} ensuite`;
    const first = [...items.values()].find((i) => i.removable);
    if (first) first.reason = why;
  }

  // Rain: a shell, then dry feet and a visor below 12 °C, mudguards for the wheel behind.
  const rainLikely = c.precipitationProb >= 40 || c.precipitationMm >= 0.5 || RAIN_CODES(c.weatherCode);
  if (rainLikely) {
    const reason = `Pluie ${Math.round(c.precipitationProb)}${NBSP}%`;
    const surelyWet = c.precipitationProb >= 60 || c.precipitationMm >= 1;
    add('veste-pluie', surelyWet && effective <= 15 ? 'porter' : 'emporter', { reason });
    if (effective <= 12) {
      items.delete('couvre-orteils');
      add('couvre-chaussures', 'porter', { reason: 'Pieds au sec' });
      // A cap's visor keeps the rain off the glasses; a skull cap already covers the head.
      if (!items.has('sous-casque')) add('casquette', 'porter');
    }
    if (c.precipitationProb >= 50 || c.precipitationMm >= 0.5) {
      add('garde-boue', 'porter', { reason: 'Pour la roue de derrière' });
    }
  }

  // Wind: a windproof front if the band has none.
  const windy = c.windSpeed >= 25 || c.windGusts >= 45;
  const windproof: GarmentId[] = ['gilet', 'veste-coupe-vent', 'veste-hiver', 'veste-pluie'];
  if (windy && effective < 22) {
    const reason = `Vent ${Math.round(c.windSpeed)}${NBSP}km/h`;
    const shield = windproof.find((id) => items.get(id)?.mode === 'porter');
    if (shield) {
      const it = items.get(shield);
      if (it && !it.reason) it.reason = reason;
    } else {
      add('gilet', 'porter', { reason });
    }
  }

  // Eyes and skin.
  const gloomy = c.dark || rainLikely || c.weatherCode === 3 || c.weatherCode === 45 || c.weatherCode === 48;
  if (c.uvMax >= 3 && !gloomy) {
    add('lunettes-solaires', 'porter', { reason: `UV ${Math.round(c.uvMax)}` });
  } else {
    add('lunettes-claires', 'porter', gloomy && !c.dark && rainLikely ? { reason: 'Projections' } : {});
  }
  if (c.uvMax >= 3) add('creme-solaire', 'porter', { reason: `UV ${Math.round(c.uvMax)}` });
  if (c.dark) add('eclairage', 'porter', { reason: 'Avant le lever ou après le coucher du soleil' });
  if (c.tempMax >= 25) add('bidons', 'emporter', { reason: `Jusqu'à ${deg(c.tempMax)}` });

  const alerts: OutfitAlert[] = [];
  if (c.tempMin <= 2) {
    alerts.push({ id: 'verglas', tone: 'hydro', text: `Risque de verglas : ${deg(c.tempMin)} au plus bas.` });
  }
  if (c.weatherCode >= 95) {
    alerts.push({ id: 'orage', tone: 'brand', text: 'Orage annoncé : suivez les consignes du capitaine de route.' });
  }
  if (c.windGusts >= 60) {
    alerts.push({ id: 'rafales', tone: 'ambre', text: `Rafales jusqu'à ${Math.round(c.windGusts)}${NBSP}km/h.` });
  }
  if (c.tempMax >= 30) {
    alerts.push({ id: 'chaleur', tone: 'ambre', text: 'Forte chaleur : buvez avant d’avoir soif.' });
  }

  const list = [...items.values()];
  const coverage = Object.fromEntries(BODY_ZONES.map((z) => [z, 0])) as Record<BodyZone, number>;
  const shell: BodyZone[] = [];
  for (const item of list) {
    if (item.mode !== 'porter') continue;
    const spec = GARMENTS[item.id];
    for (const [zone, layers] of Object.entries(spec.covers ?? {}) as [BodyZone, number][]) {
      coverage[zone] += layers;
      if (spec.shell && !shell.includes(zone)) shell.push(zone);
    }
  }

  return {
    band,
    bandLabel: bandLabel(band),
    effective: Math.round(effective),
    items: list,
    alerts,
    highlights: pickHighlights(list),
    coverage,
    shell,
  };
}

/** Items that tell the outfit apart (what a member would forget), for the one-line summary. */
const HIGHLIGHT_ORDER: readonly GarmentId[] = [
  'veste-pluie',
  'gants-homard',
  'gants-hiver',
  'veste-hiver',
  'collant-thermique',
  'couvre-chaussures',
  'eclairage',
  'gants-fins',
  'veste-coupe-vent',
  'collant',
  'jambieres',
  'maillot-ml',
  'manchettes',
  'gilet',
  'couvre-orteils',
  'garde-boue',
  'creme-solaire',
  'bidons',
  'maillot-leger',
  'maillot-mc',
  'cuissard',
];

function pickHighlights(items: OutfitItem[]): string[] {
  const byId = new Map(items.map((i) => [i.id, i]));
  return HIGHLIGHT_ORDER.filter((id) => byId.has(id))
    .slice(0, 3)
    .map((id) => GARMENTS[id].label);
}

/** Ride length in hours from the calendar distances ("60 / 85 km"): longest, at 27 km/h. */
export function rideHoursFromDistances(distances?: string, fallback = 3): number {
  const kms = (distances ?? '').match(/\d+(?:[.,]\d+)?/g)?.map((n) => Number(n.replace(',', '.'))) ?? [];
  const longest = Math.max(0, ...kms.filter((n) => n >= 10 && n <= 400));
  if (!longest) return fallback;
  return Math.min(6, Math.max(1.5, longest / 27));
}

export const GROUP_LABELS: Record<GarmentGroup, string> = {
  haut: 'Haut du corps',
  bas: 'Jambes',
  extremites: 'Tête, mains et pieds',
  accessoires: 'Pensez-y',
};
