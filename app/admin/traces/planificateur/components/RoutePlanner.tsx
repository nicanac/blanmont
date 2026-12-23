'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import polylineCodec from '@mapbox/polyline';
import { toast } from 'sonner';
import {
  ArrowPathIcon,
  ArrowsRightLeftIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  ArrowsPointingInIcon,
  ArrowsPointingOutIcon,
  BookmarkSquareIcon,
  HomeIcon,
  MapPinIcon,
  PencilSquareIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { Button, buttonVariants } from '@/app/components/ui/Button';
import { fieldClass, labelClass } from '@/app/components/ui/Field';
import { Select } from '@/app/components/ui/Select';
import ElevationProfile from '@/app/features/traces/components/ElevationProfile';
import TracePreviewForm, { type TraceImportData } from '@/app/features/import/components/TracePreviewForm';
import { importGpxTraceAction } from '@/app/import/garmin/actions';
import { parseGpx } from '@/app/lib/gpx-parse';
import { encodeTrackPolyline } from '@/app/lib/polyline';
import { useFocusTrap } from '@/app/hooks/useFocusTrap';
import { cn } from '@/app/utils/cn';
import { formatNumber } from '@/app/utils/format';
import { cumulativeM, lengthM, profileSamples, thinLine, type LatLon } from '@/app/features/planner/lib/geo';
import { gpxFileName, keyPointsFromGpx, lineFromGpx, toGpx } from '@/app/features/planner/lib/gpx';
import { KEY_POINT_META, MAX_KEY_POINTS, placeAlong, placeOnLine, type KeyPoint, type KeyPointKind } from '@/app/features/planner/lib/key-points';
import { CLUB_PACE_KMH, planPoints, type PlanResult } from '@/app/features/planner/lib/plan';
import { MAX_LINE_POINTS } from '@/app/features/planner/lib/plan-input';
import {
  MAX_HANDLES,
  addHandle,
  grabLine,
  initialHandles,
  legWaypoints,
  replaceLeg,
  trimEnd,
  waypointInsertIndex,
  type EditableLine,
} from '@/app/features/planner/lib/route-edit';
import { DEFAULT_PROFILE, ROUTE_PROFILES, brouterWebLink } from '@/app/features/planner/lib/routing';
import { suggestStops, type StopSuggestion } from '@/app/features/planner/lib/stops';
import { CLUB_HOURS, brusselsParts, clubDeparture, clubHour, departurePresets } from '@/app/features/planner/lib/time';
import { compassPoint } from '@/app/features/planner/lib/wind';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminSection from '../../../components/AdminSection';
import {
  adminEyebrowClass,
  adminInsetClass,
  adminStatTermClass,
  adminStatValueClass,
  adminTextLinkClass,
} from '../../../components/admin-ui';
import { loadPlannerTraceAction, planRouteAction, routeLegAction, savePlannerTraceAction } from '../actions';
import EditHistory, { mapToolClass } from './EditHistory';
import KeyPointsPanel, { filterSuggestions, type SuggestionFilter } from './KeyPointsPanel';
import type { MapArrow, MapRun } from './PlannerMap';
import { WindCompass, WindSplit, WindStrip } from './WindPanels';
import { useFullScreen } from './useFullScreen';
import { useHistory } from './useHistory';
import { useStopCandidates } from './useStopCandidates';
import { QUARTER_STYLE } from './wind-style';

const PlannerMap = dynamic(() => import('./PlannerMap'), {
  ssr: false,
  loading: () => <div className="h-full w-full animate-pulse bg-paper-2 dark:bg-night-3" />,
});

/** A catalogue trace the planner can load. */
export interface PlannerTraceOption {
  id: string;
  name: string;
  distanceKm: number;
}

/** A line taken as it is: an imported GPX or a catalogue trace. */
interface FixedLine extends EditableLine {
  source: 'gpx' | 'trace';
  name: string;
  traceId?: string;
  /** Points of the line that can be moved, null until the admin asks to edit it. */
  handles: number[] | null;
}

/** What the admin is drawing, in one value so that the history covers every edit. */
interface RouteDraft {
  waypoints: LatLon[];
  fixed: FixedLine | null;
  keyPoints: KeyPoint[];
}

const EMPTY: RouteDraft = { waypoints: [], fixed: null, keyPoints: [] };
const MAX_WAYPOINTS = 40;
const NO_ARROWS: MapArrow[] = [];

/** What the catalogue holds of a trace, as loaded or last saved: same arrays, nothing to save. */
interface Stored {
  points: LatLon[];
  keyPoints: KeyPoint[];
}

/** The line, or the points to join, that a plan is asked for. An edit always makes a new array. */
const lineOf = (d: RouteDraft): LatLon[] => d.fixed?.points ?? d.waypoints;
/** Which route it is, whatever its edits: going back to another one frames it again. */
const routeOf = (d: RouteDraft): string => (d.fixed ? `${d.fixed.source}:${d.fixed.traceId ?? d.fixed.name}` : 'dessin');

/** Last plan of each line still in the history: going back in time does not ask the servers again. */
const plans = new WeakMap<LatLon[], { settings: string; plan: PlanResult }>();
const lengths = new WeakMap<LatLon[], number>();

/** « 83,4 km » for a state of the history; null while a drawn route has not been calculated. */
function lengthOf(d: RouteDraft): string | null {
  const line = lineOf(d);
  const m = d.fixed ? (lengths.get(line) ?? lengthM(line)) : plans.get(line)?.plan.lengthM;
  if (!m) return null;
  lengths.set(line, m);
  return `${km(m)} km`;
}

type View = 'wind' | 'plain';

const km = (m: number): string => formatNumber(m / 1000, 1);
const pct = (v: number): string => `${formatNumber(Math.round(v * 100))} %`;
const duration = (s: number): string => {
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  return `${h} h ${String(m).padStart(2, '0')}`;
};
const pushOrPull = (kmh: number): string =>
  kmh < 0 ? `${formatNumber(Math.abs(kmh), 1)} km/h qui pousse` : `${formatNumber(kmh, 1)} km/h contre`;

/** Every `every` metres along the line, one arrow turned the way the wind blows on that stretch. */
function windArrows(points: LatLon[], plan: PlanResult): MapArrow[] {
  if (!plan.wind || points.length < 2) return [];
  const d = cumulativeM(points);
  const total = d[d.length - 1] ?? 0;
  // About twenty arrows on any route, never closer than 3 km: enough to read the turns of the wind.
  const every = Math.max(3000, total / 20);
  const out: MapArrow[] = [];
  let next = every / 2;
  for (const s of plan.wind.stretches) {
    let placed = false;
    for (let i = s.from; i <= s.to && i < points.length; i++) {
      if (d[i] >= next) {
        out.push({ at: points[i], windFrom: s.windFrom, quarter: s.quarter });
        next = d[i] + every;
        placed = true;
      }
    }
    if (!placed && s.toM - s.fromM > 600) {
      const mid = Math.min(points.length - 1, Math.floor((s.from + s.to) / 2));
      out.push({ at: points[mid], windFrom: s.windFrom, quarter: s.quarter });
    }
  }
  return out;
}

/** « Km 72 · vers 15 h 45 · vent du SO, 18 km/h · de gauche ». */
function readPlace(at: { index: number; atM: number }, plan: PlanResult, withWind: boolean): string {
  const when = new Date(Date.parse(plan.depart) + (at.atM / 1000 / plan.speedKmh) * 3_600_000);
  const wind = withWind ? plan.wind?.stretches.find((s) => at.index <= s.to) : undefined;
  return [
    `Km ${formatNumber(Math.round(at.atM / 1000))}`,
    `vers ${clubHour(when)}`,
    ...(wind ? [`vent du ${compassPoint(wind.windFrom)}, ${formatNumber(wind.windKmh)} km/h`, QUARTER_STYLE[wind.quarter].label.toLowerCase()] : []),
  ].join(' · ');
}

/** The browser saves `text` as a file. */
function download(name: string, text: string, type = 'application/gpx+xml'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * The back-office route planner: a route drawn by clicks on the map (BRouter) or taken from a GPX
 * file or the catalogue, read against the forecast wind for a club departure — four sides of wind
 * on the line, arrows and compass, « the other way round » when it is kinder, the best hours to
 * leave that day, what to wear — then downloaded as GPX or saved as a new catalogue trace.
 */
export default function RoutePlanner({
  home,
  traces,
  initialTraceId,
  unknownTrace = false,
}: {
  home: LatLon;
  traces: PlannerTraceOption[];
  initialTraceId?: string;
  /** The address asked for a route the catalogue does not have, or that has no line. */
  unknownTrace?: boolean;
}): React.ReactElement {
  const [presets] = useState(() => departurePresets());
  const { present: route, steps, index, update, amend, load, goTo } = useHistory<RouteDraft>(EMPTY, 'Carte vide');
  const { waypoints, fixed, keyPoints } = route;
  const [date, setDate] = useState(presets[0].date);
  const [time, setTime] = useState(presets[0].time);
  const [speed, setSpeed] = useState(String(CLUB_PACE_KMH));
  const [profile, setProfile] = useState<string>(DEFAULT_PROFILE);
  const [plan, setPlan] = useState<PlanResult | null>(null);
  /** The points `plan` was made for: a plan kept on screen while the next one is pending, or failed, is not saved. */
  const [planOf, setPlanOf] = useState<LatLon[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Why the last edit of the line failed; kept apart, or the next plan to arrive would wipe it. */
  const [editError, setEditError] = useState<string | null>(
    unknownTrace ? 'Ce parcours n’existe pas dans le catalogue, ou n’a pas de tracé. Choisissez-en un autre.' : null
  );
  const [view, setView] = useState<View>('wind');
  const [hover, setHover] = useState<number | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const seeded = useRef(false);
  const [placing, setPlacing] = useState<KeyPointKind | null>(null);
  const [stopFilter, setStopFilter] = useState<SuggestionFilter>('choix');
  /** By trace id. The history may hold several traces, each before and after it was saved. */
  const [stored, setStored] = useState<Record<string, Stored>>({});
  /** A stretch is being routed: the next edit waits for it. */
  const [editing, setEditing] = useState(false);
  /** Rank of the last stretch asked for: an answer to another one is dropped. */
  const legAsked = useRef(0);
  const { full, enter, leave } = useFullScreen();
  /** In full screen the map is alone until the panel is asked for. */
  const [panel, setPanel] = useState(false);
  const fullButton = useRef<HTMLButtonElement>(null);
  const planner = useFocusTrap<HTMLDivElement>({ isOpen: full, onClose: leave, initialFocusRef: fullButton });
  const [revision, setRevision] = useState(0);

  const points = useMemo(() => (plan ? planPoints(plan) : []), [plan]);
  const speedKmh = Number(speed.replace(',', '.'));
  const speedOk = Number.isFinite(speedKmh) && speedKmh >= 10 && speedKmh <= 45;
  // The line alone, not its handles: opening « Modifier le tracé » must not ask for the same plan again.
  const fixedPoints = fixed?.points ?? null;
  const fixedEle = fixed?.ele ?? null;
  const fixedAscentM = fixed?.ascentM ?? null;
  const fixedPolyline = useMemo(() => (fixedPoints ? polylineCodec.encode(fixedPoints) : ''), [fixedPoints]);
  const showWind = view === 'wind' && Boolean(plan?.wind);
  const planIsCurrent = planOf === lineOf(route);
  // A loaded line is drawn as soon as it changes, its wind once the plan is there.
  const mapLine = fixedPoints && !planIsCurrent ? fixedPoints : points;

  // The plan is asked again (after a short pause) whenever the line or a setting changes.
  useEffect(() => {
    if (!fixedPoints && waypoints.length < 2) {
      queueMicrotask(() => {
        setPlan(null);
        setError(null);
        setBusy(false);
      });
      return;
    }
    if (!speedOk) return;
    const line = fixedPoints ?? waypoints;
    const settings = [date, time, speedKmh, profile].join('|');
    const known = plans.get(line);
    let alive = true;
    if (known?.settings === settings) {
      queueMicrotask(() => {
        if (!alive) return;
        setPlan(known.plan);
        setPlanOf(line);
        setError(null);
        setBusy(false);
      });
      return () => {
        alive = false;
      };
    }
    const timer = setTimeout(() => {
      setBusy(true);
      planRouteAction({
        date,
        time,
        speedKmh,
        line: fixedPoints
          ? { kind: 'polyline', polyline: fixedPolyline, ele: fixedEle, ascentM: fixedAscentM }
          : { kind: 'waypoints', waypoints, profile },
      })
        .then((res) => {
          if (!alive) return;
          if (res.ok) {
            plans.set(line, { settings, plan: res.plan });
            setPlan(res.plan);
            setPlanOf(line);
            setError(null);
          } else setError(res.error);
        })
        .catch(() => alive && setError('Le planificateur ne répond pas. Réessayez.'))
        .finally(() => alive && setBusy(false));
    }, 450);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [waypoints, fixedPoints, fixedEle, fixedAscentM, fixedPolyline, date, time, speedKmh, speedOk, profile]);

  const loadTrace = useCallback(async (id: string) => {
    if (!id) return;
    setError(null);
    setEditError(null);
    setBusy(true);
    try {
      const res = await loadPlannerTraceAction(id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const decoded = polylineCodec.decode(res.polyline) as LatLon[];
      const thin = thinLine(decoded, res.ele, MAX_LINE_POINTS);
      setSaved(null);
      setPlan(null);
      setStored((all) => ({ ...all, [id]: { points: thin.points, keyPoints: res.keyPoints } }));
      load(`« ${res.name} » ouvert`, {
        waypoints: [],
        fixed: { source: 'trace', traceId: id, name: res.name, points: thin.points, ele: thin.ele, ascentM: res.ascentM, handles: null },
        keyPoints: res.keyPoints,
      });
      setFitSignal((n) => n + 1);
    } catch {
      setError('Ce parcours n’a pas pu être chargé.');
    } finally {
      setBusy(false);
    }
  }, [load]);

  // A trace handed over in the address (?trace=<id>), loaded once.
  useEffect(() => {
    if (seeded.current || !initialTraceId) return;
    seeded.current = true;
    queueMicrotask(() => void loadTrace(initialTraceId));
  }, [initialTraceId, loadTrace]);

  const onFile = async (e: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (file.size > 25_000_000) throw new Error('Ce fichier est trop lourd (25 Mo au plus).');
      const parsed = parseGpx(await file.text());
      const line = lineFromGpx(parsed);
      if (!line) throw new Error('Aucune trace trouvée dans ce fichier GPX.');
      const thin = thinLine(line.points, line.ele, MAX_LINE_POINTS);
      const label = line.name ?? file.name.replace(/\.gpx$/i, '');
      setSaved(null);
      setPlan(null);
      setEditError(null);
      load(`« ${label} » ouvert`, {
        waypoints: [],
        fixed: {
          source: 'gpx',
          name: label,
          points: thin.points,
          ele: thin.ele,
          ascentM: null,
          handles: null,
        },
        keyPoints: keyPointsFromGpx(parsed, () => crypto.randomUUID()),
      });
      setFitSignal((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ce fichier ne se lit pas.');
    }
  };

  const clearFixed = (): void => {
    setEditError(null);
    update('Parcours retiré', () => EMPTY);
    setPlan(null);
    setSaved(null);
  };

  /** Drops the stretch being routed: its answer will not be for anyone. */
  const cancelLeg = (): void => {
    legAsked.current += 1;
    setEditing(false);
    setRevision((n) => n + 1);
  };

  /** Back or forward to a step of the history. */
  const travel = (to: number): void => {
    const target = steps[to]?.value;
    if (!target) return;
    setSaved(null);
    setEditError(null);
    setError(null);
    if (routeOf(target) !== routeOf(route)) {
      setPlan(null);
      if (lineOf(target).length > 1) setFitSignal((n) => n + 1);
    }
    goTo(to);
  };

  const reverse = (): void => {
    setSaved(null);
    update('Sens inversé', (d) => {
      if (!d.fixed) return { ...d, waypoints: [...d.waypoints].reverse() };
      const last = d.fixed.points.length - 1;
      return {
        ...d,
        fixed: {
          ...d.fixed,
          points: [...d.fixed.points].reverse(),
          ele: d.fixed.ele ? [...d.fixed.ele].reverse() : null,
          handles: d.fixed.handles ? d.fixed.handles.map((i) => last - i).reverse() : null,
        },
      };
    });
  };

  const setWaypoints = (label: string, next: (w: LatLon[]) => LatLon[]): void => {
    setSaved(null);
    update(label, (d) => {
      const w = next(d.waypoints);
      return w === d.waypoints ? d : { ...d, waypoints: w };
    });
  };

  /** « km 42 » at a place of the route, for the history. */
  const along = useMemo(() => cumulativeM(mapLine), [mapLine]);
  const kmAt = (p: LatLon): string => {
    const at = placeOnLine(mapLine, along, p);
    return at ? ` au km ${formatNumber(Math.round(at.atM / 1000))}` : '';
  };
  const readingAt = (p: LatLon): string | null => {
    const at = plan && planIsCurrent ? placeOnLine(mapLine, along, p) : null;
    return at && plan ? readPlace(at, plan, showWind) : null;
  };

  /** Routes the road around handle `n` of a loaded line again, through `to` (null: straight past it). */
  const reroute = async (base: FixedLine, handles: number[], n: number, to: LatLon | null, label: string): Promise<void> => {
    const asked = ++legAsked.current;
    setEditing(true);
    setEditError(null);
    try {
      const leg = await routeLegAction({ waypoints: legWaypoints(base.points, handles, n, to), profile });
      if (asked !== legAsked.current) return;
      if (leg.ok) replaceFixed(base, replaceLeg(base, handles, n, leg, to), label);
      else setEditError(leg.error);
    } catch {
      if (asked === legAsked.current) setEditError('Le calculateur d’itinéraire ne répond pas. Réessayez.');
    } finally {
      if (asked === legAsked.current) {
        setEditing(false);
        setRevision((r) => r + 1);
      }
    }
  };
  const replaceFixed = (base: FixedLine, next: { line: EditableLine; handles: number[] }, label: string): void => {
    setSaved(null);
    // Another line loaded meanwhile: the answer is not for it.
    update(label, (d) => (d.fixed === base ? { ...d, fixed: { ...base, ...next.line, handles: next.handles } } : d));
  };

  /** Moves (or, with `to` null, removes) a numbered point; on a loaded line only the road around it changes. */
  const editPoint = async (n: number, to: LatLon | null): Promise<void> => {
    const label = `Point ${n + 1} ${to ? 'déplacé' : 'retiré'}`;
    if (!fixed) {
      setWaypoints(label, (w) => (to ? w.map((q, j) => (j === n ? to : q)) : w.filter((_, j) => j !== n)));
      return;
    }
    const { handles } = fixed;
    if (!handles || editing) {
      setRevision((r) => r + 1);
      return;
    }
    if (!to && (n === 0 || n === handles.length - 1)) {
      if (handles.length > 2) replaceFixed(fixed, trimEnd(fixed, handles, n), label);
      else setEditError('Il faut garder au moins un départ et une arrivée.');
      return;
    }
    await reroute(fixed, handles, n, to, label);
  };

  const tooMany = (most: number): void => setEditError(`${most} points au plus : retirez-en un avant d’en ajouter.`);

  /** The route pulled by its line: a new point there, and the road goes through it. */
  const reshape = async (from: LatLon, to: LatLon): Promise<void> => {
    setEditError(null);
    const label = `Tracé déplacé${kmAt(from)}`;
    if (!fixed) {
      if (waypoints.length >= MAX_WAYPOINTS) tooMany(MAX_WAYPOINTS);
      else setWaypoints(label, (w) => w.toSpliced(waypointInsertIndex(points, w, from), 0, to));
      return;
    }
    const grabbed = editing ? null : grabLine(fixed.points, fixed.handles, from);
    if (!grabbed) return;
    if (grabbed.handles.length > MAX_HANDLES) tooMany(MAX_HANDLES);
    else await reroute(fixed, grabbed.handles, grabbed.n, to, label);
  };
  const neighboursOf = (p: LatLon): [LatLon | undefined, LatLon | undefined] => {
    if (!fixed) {
      const i = waypointInsertIndex(points, waypoints, p);
      return [waypoints[i - 1], waypoints[i]];
    }
    const grabbed = grabLine(fixed.points, fixed.handles, p);
    return grabbed ? [fixed.points[grabbed.handles[grabbed.n - 1]], fixed.points[grabbed.handles[grabbed.n + 1]]] : [undefined, undefined];
  };

  const insertPoint = (p: LatLon): void => {
    const label = `Point ajouté${kmAt(p)}`;
    if (!fixed) {
      setWaypoints(label, (w) => (w.length >= MAX_WAYPOINTS ? w : w.toSpliced(waypointInsertIndex(points, w, p), 0, p)));
      return;
    }
    update(label, (d) => {
      if (!d.fixed) return d;
      const handles = d.fixed.handles ?? initialHandles(d.fixed.points);
      if (handles.length >= MAX_HANDLES) return d;
      return { ...d, fixed: { ...d.fixed, handles: addHandle(d.fixed.points, handles, p) } };
    });
  };

  const addKeyPoints = (added: KeyPoint[]): void => {
    setSaved(null);
    update(added.length === 1 ? `Arrêt ajouté : ${added[0].name}` : `${added.length} arrêts ajoutés`, (d) => {
      const fresh = added.filter((p) => !d.keyPoints.some((q) => q.id === p.id));
      return fresh.length ? { ...d, keyPoints: [...d.keyPoints, ...fresh].slice(0, MAX_KEY_POINTS) } : d;
    });
  };
  const placeKeyPoint = (kind: KeyPointKind, [lat, lon]: LatLon): void => {
    addKeyPoints([{ id: crypto.randomUUID(), kind, name: KEY_POINT_META[kind].name, lat, lon }]);
    setPlacing(null);
  };
  const acceptStops = (stops: StopSuggestion[]): void =>
    addKeyPoints(stops.map(({ id, kind, name: label, lat, lon }) => ({ id, kind, name: label, lat, lon })));
  /** Changes a key point; `patch` null removes it. */
  const changeKeyPoint = (id: string, patch: Partial<KeyPoint> | null): void => {
    const known = keyPoints.find((p) => p.id === id);
    if (!known || (patch?.name !== undefined && patch.name === known.name)) return;
    setSaved(null);
    const what = !patch ? 'retiré' : patch.name === undefined ? 'déplacé' : 'renommé';
    update(`Arrêt ${what} : ${patch?.name ?? known.name}`, (d) => ({
      ...d,
      keyPoints: patch ? d.keyPoints.map((p) => (p.id === id ? { ...p, ...patch } : p)) : d.keyPoints.filter((p) => p.id !== id),
    }));
  };

  // Stops: looked for again when the line changes, chosen again when the departure or the pace does.
  const search = useStopCandidates(plan?.polyline ?? null);
  const placed = useMemo(() => placeAlong(points, keyPoints), [points, keyPoints]);
  const suggestions = useMemo(
    () => (plan ? suggestStops(search.stops, plan, placed) : []),
    [plan, search.stops, placed]
  );
  const shownSuggestions = useMemo(() => filterSuggestions(suggestions, stopFilter), [suggestions, stopFilter]);
  /** Hour the group reaches a place, to five minutes: a ride is not a train. */
  const hourAt = (atM: number): string => {
    if (!plan) return '';
    const at = Date.parse(plan.depart) + (atM / 1000 / plan.speedKmh) * 3_600_000;
    return clubHour(new Date(Math.round(at / 300_000) * 300_000));
  };

  // The line on the map: one run per wind stretch, or the plain route red.
  const runs = useMemo<MapRun[]>(() => {
    if (mapLine !== points) return [{ points: mapLine, quarter: null, pending: true }];
    if (!plan || points.length < 2) return [];
    if (showWind && plan.wind) {
      return plan.wind.stretches.map((s) => ({ points: points.slice(s.from, s.to + 1), quarter: s.quarter }));
    }
    return [{ points, quarter: null }];
  }, [plan, points, mapLine, showWind]);
  const arrows = useMemo(() => (plan && showWind ? windArrows(points, plan) : []), [plan, points, showWind]);
  const profileData = useMemo(
    () => (plan?.ele && plan.ele.length === points.length ? profileSamples(points, plan.ele) : null),
    [plan, points]
  );
  const cursor = hover !== null && profileData ? points[profileData.index[hover]] ?? null : null;

  // The other way round is worth saying when it spares at least 1.5 km/h of headwind (the way home counting double).
  const flip = plan?.reverse && plan.wind && plan.reverse.cost < plan.reverse.costNow - 1.5 ? plan.reverse : null;
  const name = fixed?.name ?? `Parcours ${plan ? formatNumber(Math.round(plan.lengthM / 1000)) : ''} km`;
  const chosenHour = plan ? Math.floor(Date.parse(plan.depart) / 3_600_000) : 0;
  const draft: TraceImportData | null =
    plan && points.length > 1
      ? {
          name,
          distance: plan.lengthM,
          total_elevation_gain: plan.ascentM ?? 0,
          map: { summary_polyline: encodeTrackPolyline(points) },
          total_photo_count: 0,
        }
      : null;

  // 150 samples, like a GPX import, so the route sheet and the planner draw the profile.
  const elevationProfile = plan?.ele && plan.ele.length === points.length ? profileSamples(points, plan.ele, 150).samples : [];

  const catalogueId = fixed?.source === 'trace' ? fixed.traceId : undefined;
  const inCatalogue = catalogueId ? stored[catalogueId] : undefined;
  /** The line is not the one the catalogue holds. */
  const edited = Boolean(inCatalogue) && fixedPoints !== inCatalogue?.points;
  /** Something the catalogue trace does not have yet: a new line, or other stops. */
  const unsaved = edited || (inCatalogue !== undefined && keyPoints !== inCatalogue.keyPoints);
  // A catalogue trace is saved as a new one only once its line differs from the stored one.
  const canSaveNew = !catalogueId || edited;

  /** Saves the stops, and the line when it was edited, on the catalogue trace itself. */
  const updateCatalogueTrace = async (): Promise<void> => {
    if (!catalogueId || !fixed || !plan || !draft) return;
    const base = fixed;
    const stops = keyPoints;
    const newLine = edited;
    if (
      newLine &&
      !window.confirm(
        `Remplacer le tracé de « ${base.name} » dans le catalogue ?\n\nLa carte et le GPX du site suivront le nouveau tracé. Le lien Garmin ou Komoot de la fiche, lui, montrera toujours l’ancien.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const res = await savePlannerTraceAction({
        id: catalogueId,
        keyPoints: stops,
        ...(newLine
          ? {
              line: {
                polyline: draft.map.summary_polyline,
                distance: Math.round(plan.lengthM / 100) / 10,
                ...(plan.ascentM === null ? {} : { elevation: plan.ascentM }),
                elevationProfile: elevationProfile.length >= 2 ? elevationProfile : null,
              },
            }
          : {}),
      });
      if (res.ok) {
        setStored((all) => ({ ...all, [catalogueId]: { points: base.points, keyPoints: stops } }));
        toast.success(newLine ? 'Parcours mis à jour.' : 'Arrêts enregistrés.');
      } else toast.error(res.error);
    } catch {
      toast.error('Le parcours n’a pas pu être enregistré.');
    } finally {
      setSaving(false);
    }
  };

  const saveTrace = async (details: {
    name: string;
    direction: string;
    surface: string;
    rating: string;
    distance: number;
    elevation: number;
    description: string;
  }): Promise<void> => {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await importGpxTraceAction({
        ...details,
        polyline: draft.map.summary_polyline,
        ...(elevationProfile.length >= 2 ? { elevationProfile } : {}),
        keyPoints,
      });
      if (res.success) {
        setSaved({ id: res.traceId, name: details.name });
        toast.success('Parcours ajouté au catalogue.');
      } else toast.error(res.error);
    } catch {
      toast.error('Le parcours n’a pas pu être enregistré.');
    } finally {
      setSaving(false);
    }
  };

  const choice = (active: boolean): string =>
    cn(
      'min-h-9 rounded-md border px-2.5 font-narrow text-xs font-bold uppercase tracking-[0.08em] transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand',
      active
        ? 'border-ink bg-ink text-paper dark:border-snow dark:bg-snow dark:text-night'
        : 'border-line bg-white text-ink-2 hover:text-ink dark:border-night-line dark:bg-night-2 dark:text-snow-2 dark:hover:text-snow'
    );

  const editToggle = fixed ? (
    <Button
      variant={fixed.handles ? 'admin-secondary' : 'admin-primary'}
      size="sm"
      leftIcon={PencilSquareIcon}
      onClick={() => amend((d) => (d.fixed ? { ...d, fixed: { ...d.fixed, handles: d.fixed.handles ? null : initialHandles(d.fixed.points) } } : d))}
    >
      {fixed.handles ? 'Terminer la modification' : 'Modifier le tracé'}
    </Button>
  ) : null;
  const recentre =
    points.length > 1 ? (
      <Button variant="admin-secondary" size="sm" leftIcon={ArrowPathIcon} onClick={() => setFitSignal((n) => n + 1)}>
        Recentrer
      </Button>
    ) : null;
  const problem = (className: string): React.ReactElement | null =>
    error || editError ? (
      <p role="alert" className={cn('rounded-md border border-brand/30 bg-brand-tint px-3 py-2 text-sm font-semibold text-brand-strong', className)}>
        {error ?? editError}
      </p>
    ) : null;
  /** The form is on the page, under the planner: full screen has to go first. */
  const goToSave = (): void => {
    leave();
    setTimeout(() => document.getElementById('planner-save')?.scrollIntoView({ behavior: 'smooth' }), full ? 300 : 0);
  };

  return (
    <div className="space-y-6">
      <AdminPageHeader
        variant="compact"
        backHref="/admin/traces"
        backLabel="Traces & Parcours"
        sheet="Traces & Parcours"
        title="Planificateur de parcours"
        icon={MapPinIcon}
        description="Tracez un parcours ou reprenez-en un, puis lisez le vent qu’il rencontrera au départ choisi."
      />

      <div
        ref={planner}
        {...(full ? { role: 'dialog', 'aria-modal': true, 'aria-label': 'Planificateur en plein écran' } : {})}
        className={cn(
          'grid grid-cols-[minmax(0,1fr)]',
          // m-0: the page's own spacing would leave a strip of it under the map.
          full ? 'fixed inset-0 z-50 m-0 bg-paper dark:bg-night' : 'gap-6',
          full && panel && 'grid-rows-[45dvh_minmax(0,1fr)] lg:grid-rows-1',
          (!full || panel) && 'lg:grid-cols-[minmax(0,1fr)_440px]'
        )}
      >
        {/* The map stays in view while the panel scrolls. */}
        <div
          className={cn(
            'relative overflow-hidden',
            full
              ? 'h-full min-h-0'
              : 'h-[60dvh] min-h-[340px] rounded-md border border-line dark:border-night-line lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)]'
          )}
        >
          <PlannerMap
            home={home}
            waypoints={fixed ? (fixed.handles ?? []).map((i) => fixed.points[i]) : waypoints}
            editable={!fixed || fixed.handles !== null}
            extendable={!fixed}
            onAdd={(p) => setWaypoints(waypoints.length ? `Point ${waypoints.length + 1} placé` : 'Départ placé', (w) => (w.length >= MAX_WAYPOINTS ? w : [...w, p]))}
            onMove={editPoint}
            onRemove={(i) => void editPoint(i, null)}
            onInsert={insertPoint}
            onReshape={reshape}
            grabbable={!editing}
            neighboursOf={neighboursOf}
            readingAt={readingAt}
            placing={placing}
            onPlace={placeKeyPoint}
            keyPoints={placed}
            onKeyPointMove={(id, [lat, lon]) => changeKeyPoint(id, { lat, lon })}
            onKeyPointRemove={(id) => changeKeyPoint(id, null)}
            suggestions={shownSuggestions}
            onAccept={(s) => acceptStops([s])}
            hourAt={hourAt}
            revision={revision}
            runs={runs}
            // Twelve handles and twenty arrows on one line hide each other: the colours still tell the wind.
            arrows={fixed?.handles || !planIsCurrent ? NO_ARROWS : arrows}
            cursor={cursor}
            fitSignal={fitSignal}
            line={mapLine}
          />
          <EditHistory
            steps={steps}
            index={index}
            waiting={editing}
            onGoTo={travel}
            onCancel={cancelLeg}
            figureOf={lengthOf}
          />
          <button
            ref={fullButton}
            type="button"
            onClick={full ? leave : enter}
            aria-label={full ? 'Quitter le plein écran' : 'Plein écran'}
            title={full ? 'Quitter le plein écran (Échap)' : 'Plein écran'}
            className={cn(mapToolClass, 'absolute left-3 top-[208px] z-[400] rounded-md border border-line bg-paper/95 dark:border-night-line dark:bg-night-2/95')}
          >
            {full ? <ArrowsPointingInIcon className="size-4" aria-hidden="true" /> : <ArrowsPointingOutIcon className="size-4" aria-hidden="true" />}
          </button>
          {full ? (
            // What the panel would say, short enough to leave the map alone.
            <div
              className={cn(
                panel ? 'bottom-7' : 'bottom-36 sm:bottom-7',
                'absolute right-3 z-[460] flex max-w-[calc(100%-1.5rem)] flex-wrap items-center justify-end gap-x-4 gap-y-2 rounded-md border border-line bg-paper/95 py-1.5 pl-3 pr-1.5 dark:border-night-line dark:bg-night-2/95'
              )}
            >
              {plan && !panel ? (
                <p aria-busy={busy} className={cn(adminStatValueClass, 'text-sm')}>
                  {km(plan.lengthM)}&nbsp;km{plan.ascentM === null ? '' : ` · ${formatNumber(plan.ascentM)} m D+`} · {duration(plan.durationS)}
                </p>
              ) : null}
              {panel ? null : editToggle}
              {panel ? null : recentre}
              <Button variant="admin-secondary" size="sm" aria-expanded={panel} onClick={() => setPanel((p) => !p)}>
                {panel ? 'Masquer le panneau' : 'Afficher le panneau'}
              </Button>
            </div>
          ) : null}
          {full && !panel ? problem('absolute inset-x-14 top-16 z-[400] mx-auto w-fit') : null}
          {/* The panel, when it is open in full screen, has the same figures. */}
          {showWind && plan?.wind && !(full && panel) ? (
            <WindCompass
              from={plan.wind.meanFrom}
              kmh={plan.wind.meanWindKmh}
              gust={plan.weather?.gustKmh}
              className="absolute bottom-7 left-3 z-[400]"
            />
          ) : null}
          {!waypoints.length && !fixed ? (
            <p className="pointer-events-none absolute inset-x-14 top-14 z-[400] mx-auto w-fit rounded-md border border-line border-l-4 border-l-brand bg-paper/95 px-3 py-1.5 text-sm font-semibold text-ink dark:border-night-line dark:bg-night-2/95 dark:text-snow">
              Cliquez le départ sur la carte, puis chaque endroit où passe la sortie
            </p>
          ) : null}
          {busy || editing ? (
            <p role="status" className={cn(full ? (panel ? 'bottom-24' : 'bottom-64 sm:bottom-24') : 'bottom-7', 'absolute right-3 z-[400] rounded-md border border-line bg-paper/95 px-2.5 py-1 text-xs font-semibold text-ink-2 dark:border-night-line dark:bg-night-2/95 dark:text-snow-2')}>
              Calcul…
            </p>
          ) : null}
        </div>

        {!full || panel ? (
        <aside
          className={cn('space-y-6', full && 'min-h-0 overflow-y-auto overscroll-contain border-t border-line p-4 dark:border-night-line lg:border-l lg:border-t-0')}
          aria-label="Panneau du parcours"
        >
          <AdminSection title="Parcours" tone="band" id="planner-route">
            {fixed ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <p className="text-sm text-ink dark:text-snow">
                    {fixed.source === 'trace' ? 'Parcours du catalogue' : 'Fichier GPX'} :{' '}
                    <strong>{fixed.name}</strong>{' '}
                    <span className="tabular-nums text-ink-3 dark:text-snow-3">({formatNumber(fixed.points.length)} points)</span>
                  </p>
                  <Button variant="admin-secondary" size="sm" leftIcon={XMarkIcon} onClick={clearFixed}>
                    Retirer
                  </Button>
                </div>
                <p className="mt-2 text-sm text-ink-2 dark:text-snow-2">
                  {fixed.handles
                    ? 'Faites glisser le tracé ou un numéro : seule la route entre les deux numéros voisins change. Cliquez un numéro pour le retirer, le tracé pour y ajouter un point ou un arrêt.'
                    : 'Faites glisser le tracé sur la carte pour le faire passer ailleurs, ou cliquez-le pour y ajouter un point ou un arrêt.'}
                </p>
              </>
            ) : (
              <>
                <p className="text-sm text-ink-2 dark:text-snow-2">
                  {waypoints.length === 0
                    ? 'Cliquez la carte pour placer le départ, puis chaque endroit de passage.'
                    : waypoints.length === 1
                      ? 'Un point placé. Cliquez le prochain endroit de passage.'
                      : `${waypoints.length} points. Faites glisser le tracé ou un numéro pour le déplacer, cliquez un numéro pour le retirer, le tracé pour insérer un point.`}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {!waypoints.length ? (
                    <Button variant="admin-primary" size="sm" leftIcon={HomeIcon} onClick={() => setWaypoints('Départ placé', () => [home])}>
                      Départ Place de la Féchère
                    </Button>
                  ) : null}
                  <Button variant="admin-secondary" size="sm" leftIcon={HomeIcon} disabled={waypoints.length < 2} onClick={() => setWaypoints('Retour au départ', (w) => [...w, w[0]])}>
                    Retour au départ
                  </Button>
                  <Button
                    variant="admin-secondary"
                    size="sm"
                    leftIcon={TrashIcon}
                    disabled={!waypoints.length}
                    onClick={() => {
                      setSaved(null);
                      update('Tracé effacé', () => EMPTY);
                    }}
                  >
                    Effacer
                  </Button>
                </div>
              </>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              {editToggle}
              <Button variant="admin-secondary" size="sm" leftIcon={ArrowsRightLeftIcon} disabled={!fixed && waypoints.length < 2} onClick={reverse}>
                Inverser le sens
              </Button>
              {recentre}
            </div>

            <div className="mt-5 grid gap-4 border-t border-line pt-4 dark:border-night-line">
              <div>
                <span id="planner-trace-label" className={labelClass}>
                  Reprendre un parcours du catalogue
                </span>
                <Select
                  aria-labelledby="planner-trace-label"
                  value={catalogueId ?? ''}
                  onValueChange={(v) => void loadTrace(v)}
                  placeholder={traces.length ? 'Choisir un parcours…' : 'Aucun parcours avec un tracé'}
                  disabled={!traces.length}
                  searchable
                  className={fieldClass}
                  options={traces.map((t) => ({
                    value: t.id,
                    label: t.name,
                    description: t.distanceKm ? `${formatNumber(t.distanceKm)} km` : undefined,
                  }))}
                />
              </div>
              <div>
                <label htmlFor="planner-gpx" className={labelClass}>
                  Ou vérifier un fichier GPX (Garmin, Komoot, Strava…)
                </label>
                <input
                  id="planner-gpx"
                  type="file"
                  accept=".gpx,application/gpx+xml"
                  onChange={onFile}
                  className={cn(fieldClass, 'file:mr-3 file:rounded-sm file:border-0 file:bg-paper-2 file:px-2 file:py-1 file:font-narrow file:text-xs file:font-bold file:uppercase dark:file:bg-night')}
                />
              </div>
            </div>

            <fieldset className="mt-5 grid gap-4 border-t border-line pt-4 dark:border-night-line">
              <legend className={cn(adminEyebrowClass, 'float-left mb-1 w-full')}>Départ</legend>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Départs du club">
                {presets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={date === p.date && time === p.time}
                    onClick={() => {
                      setDate(p.date);
                      setTime(p.time);
                    }}
                    className={choice(date === p.date && time === p.time)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="planner-date" className={labelClass}>
                    Jour
                  </label>
                  <input id="planner-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={fieldClass} />
                </div>
                <div>
                  <label htmlFor="planner-time" className={labelClass}>
                    Heure (Blanmont)
                  </label>
                  <input id="planner-time" type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} className={fieldClass} />
                </div>
              </div>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Heures de départ du club">
                {CLUB_HOURS.map((h) => (
                  <button key={h} type="button" aria-pressed={time === h} onClick={() => setTime(h)} className={choice(time === h)}>
                    {h.replace(':', ' h ').replace(' h 00', ' h')}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="planner-speed" className={labelClass}>
                    Allure (km/h)
                  </label>
                  <input
                    id="planner-speed"
                    type="number"
                    inputMode="decimal"
                    min={10}
                    max={45}
                    step={0.5}
                    value={speed}
                    onChange={(e) => setSpeed(e.target.value)}
                    aria-invalid={!speedOk || undefined}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <span id="planner-profile-label" className={labelClass}>
                    Type de routes
                  </span>
                  <Select
                    aria-labelledby="planner-profile-label"
                    value={profile}
                    onValueChange={setProfile}
                    disabled={Boolean(fixed && !fixed.handles)}
                    className={fieldClass}
                    options={ROUTE_PROFILES.map((p) => ({ value: p.id, label: p.label }))}
                  />
                </div>
              </div>
              {!speedOk ? <p className="text-xs font-semibold text-brand-strong dark:text-brand-soft">Allure entre 10 et 45 km/h.</p> : null}
            </fieldset>

            {problem('mt-4')}
          </AdminSection>

          {plan ? (
            <>
              <dl className={cn(adminInsetClass, 'grid grid-cols-3 gap-3 p-4')} aria-busy={busy}>
                <div>
                  <dt className={cn(adminStatTermClass, 'text-xs')}>Distance</dt>
                  <dd className={cn(adminStatValueClass, 'text-xl')}>{km(plan.lengthM)}&nbsp;km</dd>
                </div>
                <div>
                  <dt className={cn(adminStatTermClass, 'text-xs')}>Dénivelé</dt>
                  <dd className={cn(adminStatValueClass, 'text-xl')}>{plan.ascentM === null ? '–' : `${formatNumber(plan.ascentM)} m`}</dd>
                </div>
                <div>
                  <dt className={cn(adminStatTermClass, 'text-xs')}>Durée</dt>
                  <dd className={cn(adminStatValueClass, 'text-xl')}>{duration(plan.durationS)}</dd>
                  <dd className="text-xs tabular-nums text-ink-3 dark:text-snow-3">à {formatNumber(plan.speedKmh, 1)} km/h</dd>
                </div>
              </dl>

              <KeyPointsPanel
                points={placed}
                hourAt={hourAt}
                placing={placing}
                onPlacing={setPlacing}
                onRename={(id, label) => changeKeyPoint(id, { name: label })}
                onRemove={(id) => changeKeyPoint(id, null)}
                suggestions={suggestions}
                filter={stopFilter}
                onFilter={setStopFilter}
                loading={search.loading}
                error={search.error}
                onRetry={search.retry}
                onAccept={acceptStops}
              />

              <AdminSection
                title="Sur la carte"
                aside={
                  <div role="group" aria-label="Couleur du parcours" className="flex gap-1.5">
                    <button type="button" aria-pressed={showWind} disabled={!plan.wind} onClick={() => setView('wind')} className={cn(choice(showWind), 'disabled:opacity-50')}>
                      Vent
                    </button>
                    <button type="button" aria-pressed={!showWind} onClick={() => setView('plain')} className={choice(!showWind)}>
                      Tracé
                    </button>
                  </div>
                }
              >
                {profileData && profileData.samples.length > 1 ? (
                  <div className="mx-auto max-w-xl">
                    <ElevationProfile points={profileData.samples} totalDistanceKm={plan.lengthM / 1000} activeIndex={hover} onHoverIndex={setHover} />
                    {showWind && plan.wind ? (
                      <div className="mt-1">
                        <WindStrip stretches={plan.wind.stretches} totalM={cumulativeM(points)[points.length - 1] ?? plan.lengthM} />
                        <p className="mt-1 text-xs text-ink-3 dark:text-snow-3">Bande : côté d’où vient le vent, kilomètre par kilomètre.</p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-sm text-ink-3 dark:text-snow-3">Pas de profil d’altitude pour ce tracé.</p>
                )}
              </AdminSection>

              <AdminSection title={`Vent, départ ${clubDeparture(plan.depart)}`} tone="band">
                {plan.wind ? (
                  <>
                    {flip ? (
                      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-line border-l-4 border-l-vert bg-paper-2 px-3 py-2 text-sm text-ink dark:border-night-line dark:bg-night dark:text-snow">
                        <p>
                          <strong>Faites-le dans l’autre sens.</strong> Vent de face {pct(plan.wind.shares.face)} → {pct(flip.shares.face)}, et le retour à{' '}
                          {pushOrPull(flip.secondHalfKmh)} au lieu de {pushOrPull(plan.wind.secondHalfKmh)}.
                        </p>
                        <Button variant="admin-primary" size="sm" leftIcon={ArrowsRightLeftIcon} onClick={reverse}>
                          Inverser
                        </Button>
                      </div>
                    ) : null}
                    <WindSplit shares={plan.wind.shares} />
                    <p className="mt-3 text-sm text-ink-2 dark:text-snow-2">
                      {formatNumber(plan.wind.meanWindKmh, 1)}&nbsp;km/h du {compassPoint(plan.wind.meanFrom)}
                      {plan.weather?.gustKmh ? `, rafales ${formatNumber(Math.round(plan.weather.gustKmh))} km/h` : ''}. Aller : {pushOrPull(plan.wind.firstHalfKmh)} ; retour :{' '}
                      {pushOrPull(plan.wind.secondHalfKmh)}.
                    </p>
                    {plan.notes.length ? (
                      <ul className="mt-3 space-y-1.5">
                        {plan.notes.map((n) => (
                          <li key={n} className="rounded-md border border-ambre/40 bg-paper-2 px-3 py-1.5 text-sm text-ink dark:bg-night dark:text-snow">
                            {n}
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </>
                ) : (
                  <p className="rounded-md border border-ambre/40 bg-paper-2 px-3 py-2 text-sm text-ink dark:bg-night dark:text-snow">
                    {plan.weatherError ? `Pas de prévision : ${plan.weatherError}.` : 'Pas de prévision pour ce départ (elle va jusqu’à 15 jours).'}
                  </p>
                )}

                {plan.slots.length ? (
                  <div className="mt-5 border-t border-line pt-4 dark:border-night-line">
                    <h3 id="planner-slots-title" className={adminEyebrowClass}>
                      Meilleures heures pour partir ce jour-là
                    </h3>
                    <div className="mt-2 overflow-x-auto" role="region" aria-labelledby="planner-slots-title" tabIndex={0}>
                      <table className="min-w-[360px] w-full text-sm tabular-nums">
                        <thead>
                          <tr className="text-left font-narrow text-xs uppercase tracking-wider text-ink-3 dark:text-snow-3">
                            <th scope="col" className="py-1.5 pr-2 font-semibold">Départ</th>
                            <th scope="col" className="py-1.5 pr-2 text-right font-semibold">Face</th>
                            <th scope="col" className="py-1.5 pr-2 text-right font-semibold">Dos</th>
                            <th scope="col" className="py-1.5 pr-2 text-right font-semibold">Vent</th>
                            <th scope="col" className="py-1.5 pr-2 text-right font-semibold">°C</th>
                            <th scope="col" className="py-1.5 pr-2 text-right font-semibold">Pluie</th>
                            <th scope="col" className="py-1.5">
                              <span className="sr-only">Choisir cette heure</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line dark:divide-night-line">
                          {plan.slots.slice(0, 6).map((s, i) => {
                            const current = Math.floor(Date.parse(s.time) / 3_600_000) === chosenHour;
                            return (
                              <tr key={s.time} className="text-ink dark:text-snow">
                                <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                                  {clubHour(s.time)}
                                  {i === 0 ? <span className="ml-1.5 font-narrow text-xs font-bold uppercase text-vert">meilleure</span> : null}
                                </th>
                                <td className="py-1.5 pr-2 text-right">{pct(s.face)}</td>
                                <td className="py-1.5 pr-2 text-right">{pct(s.dos)}</td>
                                <td className="py-1.5 pr-2 text-right">
                                  {formatNumber(Math.round(s.windKmh))} {compassPoint(s.windFrom)}
                                </td>
                                <td className="py-1.5 pr-2 text-right">{s.tempC === null ? '–' : formatNumber(Math.round(s.tempC))}</td>
                                <td className="py-1.5 pr-2 text-right">{s.rainProb === null ? '–' : `${formatNumber(Math.round(s.rainProb))} %`}</td>
                                <td className="py-1.5 text-right">
                                  {current ? (
                                    <span className="text-xs text-ink-3 dark:text-snow-3">choisie</span>
                                  ) : (
                                    <button
                                      type="button"
                                      className={adminTextLinkClass}
                                      onClick={() => {
                                        const at = brusselsParts(new Date(s.time));
                                        setDate(at.date);
                                        setTime(`${String(at.hour).padStart(2, '0')}:${String(at.minute).padStart(2, '0')}`);
                                      }}
                                    >
                                      Choisir
                                    </button>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : null}
              </AdminSection>

              {plan.kit ? (
                <AdminSection
                  title="Que porter"
                  aside={<span className="text-xs tabular-nums text-ink-3 dark:text-snow-3">ressenti {formatNumber(plan.kit.feelsC)} °C sur le vélo</span>}
                >
                  <p className="font-semiwide text-sm font-bold text-ink dark:text-snow">{plan.kit.label}</p>
                  <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm text-ink dark:text-snow">
                    {plan.kit.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                  {plan.kit.notes.map((n) => (
                    <p key={n} className="mt-2 text-sm text-ink-2 dark:text-snow-2">
                      {n}
                    </p>
                  ))}
                </AdminSection>
              ) : null}

              <div className="flex flex-wrap gap-2">
                {unsaved ? (
                  <Button variant="admin-primary" leftIcon={BookmarkSquareIcon} isLoading={saving} disabled={editing || !planIsCurrent} onClick={() => void updateCatalogueTrace()}>
                    {edited ? 'Mettre à jour ce parcours' : 'Enregistrer les arrêts'}
                  </Button>
                ) : null}
                <Button
                  variant={unsaved ? 'admin-secondary' : 'admin-primary'}
                  leftIcon={ArrowDownTrayIcon}
                  onClick={() => download(gpxFileName(name), toGpx(name, points, plan.ele, placed))}
                >
                  Télécharger le GPX
                </Button>
                {canSaveNew ? (
                  <Button variant="admin-secondary" leftIcon={BookmarkSquareIcon} onClick={goToSave}>
                    Enregistrer comme trace
                  </Button>
                ) : null}
                {!fixed && waypoints.length > 1 ? (
                  <a href={brouterWebLink(waypoints, profile)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: 'admin-secondary' })}>
                    <ArrowTopRightOnSquareIcon className="h-4 w-4" aria-hidden="true" />
                    Affiner dans BRouter
                  </a>
                ) : null}
              </div>
            </>
          ) : busy ? (
            <p role="status" className="text-sm text-ink-3 dark:text-snow-3">
              Calcul du parcours…
            </p>
          ) : null}
        </aside>
        ) : null}
      </div>

      {draft && canSaveNew ? (
        <AdminSection
          id="planner-save"
          title="Enregistrer comme nouvelle trace"
          description="Le parcours planifié rejoint le catalogue : vérifiez le nom, l’orientation et le revêtement."
          tone="band"
          flush
        >
          {saved ? (
            <div className="flex flex-wrap items-center justify-between gap-3 p-5">
              <p className="text-sm text-ink dark:text-snow">
                <strong>{saved.name}</strong> est dans le catalogue.
              </p>
              <Link href={`/admin/traces/${saved.id}/edit`} className={buttonVariants({ variant: 'admin-secondary', size: 'sm' })}>
                Compléter la fiche
              </Link>
            </div>
          ) : (
            // Keyed on the line: a new route resets the form with its own name and figures.
            <TracePreviewForm key={draft.map.summary_polyline.slice(0, 64) + draft.distance} data={draft} onImport={saveTrace} isLoading={saving || editing || !planIsCurrent} />
          )}
        </AdminSection>
      ) : null}
    </div>
  );
}
