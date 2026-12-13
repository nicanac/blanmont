'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import polylineCodec from '@mapbox/polyline';
import { toast } from 'sonner';
import {
  ArrowPathIcon,
  ArrowsRightLeftIcon,
  ArrowUturnLeftIcon,
  ArrowDownTrayIcon,
  ArrowTopRightOnSquareIcon,
  BookmarkSquareIcon,
  HomeIcon,
  MapPinIcon,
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
import { cn } from '@/app/utils/cn';
import { formatNumber } from '@/app/utils/format';
import { cumulativeM, profileSamples, thinLine, type LatLon } from '@/app/features/planner/lib/geo';
import { gpxFileName, lineFromGpx, toGpx } from '@/app/features/planner/lib/gpx';
import { CLUB_PACE_KMH, planPoints, type PlanResult } from '@/app/features/planner/lib/plan';
import { MAX_LINE_POINTS } from '@/app/features/planner/lib/plan-input';
import { DEFAULT_PROFILE, ROUTE_PROFILES, brouterWebLink } from '@/app/features/planner/lib/routing';
import { CLUB_HOURS, brusselsParts, clubDeparture, clubHour, departurePresets } from '@/app/features/planner/lib/time';
import { compassPoint, type WindQuarter } from '@/app/features/planner/lib/wind';
import AdminPageHeader from '../../../components/AdminPageHeader';
import AdminSection from '../../../components/AdminSection';
import {
  adminEyebrowClass,
  adminInsetClass,
  adminStatTermClass,
  adminStatValueClass,
  adminTextLinkClass,
} from '../../../components/admin-ui';
import { loadPlannerTraceAction, planRouteAction } from '../actions';
import type { MapArrow, MapRun } from './PlannerMap';
import { WindCompass, WindSplit, WindStrip } from './WindPanels';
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
interface FixedLine {
  source: 'gpx' | 'trace';
  name: string;
  points: LatLon[];
  ele: number[] | null;
  ascentM: number | null;
  traceId?: string;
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
        out.push(arrowAt(points[i], d[i], s.quarter, s.windFrom, s.windKmh, plan));
        next = d[i] + every;
        placed = true;
      }
    }
    if (!placed && s.toM - s.fromM > 600) {
      const mid = Math.min(points.length - 1, Math.floor((s.from + s.to) / 2));
      out.push(arrowAt(points[mid], d[mid], s.quarter, s.windFrom, s.windKmh, plan));
    }
  }
  return out;
}

function arrowAt(at: LatLon, atM: number, quarter: WindQuarter, windFrom: number, windKmh: number, plan: PlanResult): MapArrow {
  const when = new Date(Date.parse(plan.depart) + (atM / 1000 / plan.speedKmh) * 3_600_000);
  return {
    at,
    windFrom,
    quarter,
    label: `Km ${formatNumber(Math.round(atM / 1000))} · vers ${clubHour(when)} · vent du ${compassPoint(windFrom)}, ${formatNumber(windKmh)} km/h · ${QUARTER_STYLE[quarter].label.toLowerCase()}`,
  };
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
}: {
  home: LatLon;
  traces: PlannerTraceOption[];
  initialTraceId?: string;
}): React.ReactElement {
  const [presets] = useState(() => departurePresets());
  const [waypoints, setWaypoints] = useState<LatLon[]>([]);
  const [fixed, setFixed] = useState<FixedLine | null>(null);
  const [date, setDate] = useState(presets[0].date);
  const [time, setTime] = useState(presets[0].time);
  const [speed, setSpeed] = useState(String(CLUB_PACE_KMH));
  const [profile, setProfile] = useState<string>(DEFAULT_PROFILE);
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>('wind');
  const [hover, setHover] = useState<number | null>(null);
  const [fitSignal, setFitSignal] = useState(0);
  const [traceId, setTraceId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const seeded = useRef(false);

  const points = useMemo(() => (plan ? planPoints(plan) : []), [plan]);
  const speedKmh = Number(speed.replace(',', '.'));
  const speedOk = Number.isFinite(speedKmh) && speedKmh >= 10 && speedKmh <= 45;
  const fixedPolyline = useMemo(() => (fixed ? polylineCodec.encode(fixed.points) : ''), [fixed]);
  const showWind = view === 'wind' && Boolean(plan?.wind);

  // The plan is asked again (after a short pause) whenever the line or a setting changes.
  useEffect(() => {
    if (!fixed && waypoints.length < 2) {
      queueMicrotask(() => {
        setPlan(null);
        setError(null);
      });
      return;
    }
    if (!speedOk) return;
    let alive = true;
    const timer = setTimeout(() => {
      setBusy(true);
      planRouteAction({
        date,
        time,
        speedKmh,
        line: fixed
          ? { kind: 'polyline', polyline: fixedPolyline, ele: fixed.ele, ascentM: fixed.ascentM }
          : { kind: 'waypoints', waypoints, profile },
      })
        .then((res) => {
          if (!alive) return;
          if (res.ok) {
            setPlan(res.plan);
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
  }, [waypoints, fixed, fixedPolyline, date, time, speedKmh, speedOk, profile]);

  const loadTrace = useCallback(async (id: string) => {
    setTraceId(id);
    if (!id) return;
    setError(null);
    setBusy(true);
    try {
      const res = await loadPlannerTraceAction(id);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const decoded = polylineCodec.decode(res.polyline) as LatLon[];
      const thin = thinLine(decoded, res.ele, MAX_LINE_POINTS);
      setWaypoints([]);
      setSaved(null);
      setPlan(null);
      setFixed({ source: 'trace', traceId: id, name: res.name, points: thin.points, ele: thin.ele, ascentM: res.ascentM });
      setFitSignal((n) => n + 1);
    } catch {
      setError('Ce parcours n’a pas pu être chargé.');
    } finally {
      setBusy(false);
    }
  }, []);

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
      const line = lineFromGpx(parseGpx(await file.text()));
      if (!line) throw new Error('Aucune trace trouvée dans ce fichier GPX.');
      const thin = thinLine(line.points, line.ele, MAX_LINE_POINTS);
      setWaypoints([]);
      setTraceId('');
      setSaved(null);
      setPlan(null);
      setFixed({ source: 'gpx', name: line.name ?? file.name.replace(/\.gpx$/i, ''), points: thin.points, ele: thin.ele, ascentM: null });
      setFitSignal((n) => n + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ce fichier ne se lit pas.');
    }
  };

  const clearFixed = (): void => {
    setFixed(null);
    setTraceId('');
    setPlan(null);
    setSaved(null);
  };

  const reverse = (): void => {
    setSaved(null);
    if (fixed) setFixed({ ...fixed, points: [...fixed.points].reverse(), ele: fixed.ele ? [...fixed.ele].reverse() : null });
    else setWaypoints((w) => [...w].reverse());
  };

  // The line on the map: one run per wind stretch, or the plain route red.
  const runs = useMemo<MapRun[]>(() => {
    if (!plan || points.length < 2) return [];
    if (showWind && plan.wind) {
      return plan.wind.stretches.map((s) => ({ points: points.slice(s.from, s.to + 1), quarter: s.quarter }));
    }
    return [{ points, quarter: null }];
  }, [plan, points, showWind]);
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
      // 150 samples, like a GPX import, so the route sheet and the planner draw the profile.
      const elevationProfile = plan?.ele && plan.ele.length === points.length ? profileSamples(points, plan.ele, 150).samples : [];
      const res = await importGpxTraceAction({
        ...details,
        polyline: draft.map.summary_polyline,
        ...(elevationProfile.length >= 2 ? { elevationProfile } : {}),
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

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_440px]">
        {/* The map stays in view while the panel scrolls. */}
        <div className="relative h-[60dvh] min-h-[340px] overflow-hidden rounded-md border border-line dark:border-night-line lg:sticky lg:top-20 lg:h-[calc(100dvh-7rem)]">
          <PlannerMap
            home={home}
            waypoints={waypoints}
            editable={!fixed}
            onAdd={(p) => {
              setSaved(null);
              setWaypoints((w) => (w.length >= 40 ? w : [...w, p]));
            }}
            onMove={(i, p) => {
              setSaved(null);
              setWaypoints((w) => w.map((q, j) => (j === i ? p : q)));
            }}
            runs={runs}
            arrows={arrows}
            cursor={cursor}
            fitSignal={fitSignal}
            line={points}
          />
          {showWind && plan?.wind ? (
            <WindCompass
              from={plan.wind.meanFrom}
              kmh={plan.wind.meanWindKmh}
              gust={plan.weather?.gustKmh}
              className="absolute bottom-7 left-3 z-[400]"
            />
          ) : null}
          {!waypoints.length && !fixed ? (
            <p className="pointer-events-none absolute inset-x-0 top-14 z-[400] mx-auto w-fit max-w-[80%] rounded-md border border-line border-l-4 border-l-brand bg-paper/95 px-3 py-1.5 text-sm font-semibold text-ink dark:border-night-line dark:bg-night-2/95 dark:text-snow">
              Cliquez le départ sur la carte, puis chaque endroit où passe la sortie
            </p>
          ) : null}
          {busy ? (
            <p role="status" className="absolute bottom-7 right-3 z-[400] rounded-md border border-line bg-paper/95 px-2.5 py-1 text-xs font-semibold text-ink-2 dark:border-night-line dark:bg-night-2/95 dark:text-snow-2">
              Calcul…
            </p>
          ) : null}
        </div>

        <aside className="space-y-6" aria-label="Panneau du parcours">
          <AdminSection title="Parcours" tone="band" id="planner-route">
            {fixed ? (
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
            ) : (
              <>
                <p className="text-sm text-ink-2 dark:text-snow-2">
                  {waypoints.length === 0
                    ? 'Cliquez la carte pour placer le départ, puis chaque endroit de passage.'
                    : waypoints.length === 1
                      ? 'Un point placé. Cliquez le prochain endroit de passage.'
                      : `${waypoints.length} points. Faites glisser un numéro pour le déplacer.`}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {!waypoints.length ? (
                    <Button variant="admin-primary" size="sm" leftIcon={HomeIcon} onClick={() => setWaypoints([home])}>
                      Départ Place de la Féchère
                    </Button>
                  ) : null}
                  <Button variant="admin-secondary" size="sm" leftIcon={ArrowUturnLeftIcon} disabled={!waypoints.length} onClick={() => setWaypoints((w) => w.slice(0, -1))}>
                    Annuler le dernier
                  </Button>
                  <Button variant="admin-secondary" size="sm" leftIcon={HomeIcon} disabled={waypoints.length < 2} onClick={() => setWaypoints((w) => [...w, w[0]])}>
                    Retour au départ
                  </Button>
                  <Button variant="admin-secondary" size="sm" leftIcon={TrashIcon} disabled={!waypoints.length} onClick={() => setWaypoints([])}>
                    Effacer
                  </Button>
                </div>
              </>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button variant="admin-secondary" size="sm" leftIcon={ArrowsRightLeftIcon} disabled={!fixed && waypoints.length < 2} onClick={reverse}>
                Inverser le sens
              </Button>
              {points.length > 1 ? (
                <Button variant="admin-secondary" size="sm" leftIcon={ArrowPathIcon} onClick={() => setFitSignal((n) => n + 1)}>
                  Recentrer
                </Button>
              ) : null}
            </div>

            <div className="mt-5 grid gap-4 border-t border-line pt-4 dark:border-night-line">
              <div>
                <span id="planner-trace-label" className={labelClass}>
                  Reprendre un parcours du catalogue
                </span>
                <Select
                  aria-labelledby="planner-trace-label"
                  value={traceId}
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
                    disabled={Boolean(fixed)}
                    className={fieldClass}
                    options={ROUTE_PROFILES.map((p) => ({ value: p.id, label: p.label }))}
                  />
                </div>
              </div>
              {!speedOk ? <p className="text-xs font-semibold text-brand-strong dark:text-brand-soft">Allure entre 10 et 45 km/h.</p> : null}
            </fieldset>

            {error ? (
              <p role="alert" className="mt-4 rounded-md border border-brand/30 bg-brand-tint px-3 py-2 text-sm font-semibold text-brand-strong">
                {error}
              </p>
            ) : null}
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
                <Button variant="admin-primary" leftIcon={ArrowDownTrayIcon} onClick={() => download(gpxFileName(name), toGpx(name, points, plan.ele))}>
                  Télécharger le GPX
                </Button>
                {fixed?.source !== 'trace' ? (
                  <Button variant="admin-secondary" leftIcon={BookmarkSquareIcon} onClick={() => document.getElementById('planner-save')?.scrollIntoView({ behavior: 'smooth' })}>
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
      </div>

      {draft && fixed?.source !== 'trace' ? (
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
            <TracePreviewForm key={draft.map.summary_polyline.slice(0, 64) + draft.distance} data={draft} onImport={saveTrace} isLoading={saving} />
          )}
        </AdminSection>
      ) : null}
    </div>
  );
}
