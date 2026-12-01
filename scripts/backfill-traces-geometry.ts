/**
 * Non-destructive backfill for all Firebase `/traces` records:
 *   1. Normalizes titles / splits surfaceType + roadCondition / clears broken placeholder photoUrls.
 *   2. Fetches full geometry (`polyline`), `elevationProfile`, `startCoords`, `bounds`,
 *      missing `distance`/`elevation`, and `photoUrl` from Komoot / Garmin / GPX links.
 *   3. Cross-links matching Komoot tour IDs (e.g. `2722779276`) when a sibling trace has polyline geometry.
 *
 * Defaults to dry run. Pass `--apply` to write a full JSON backup to `backups/` and patch RTDB.
 *
 * Usage:
 *   npx tsx scripts/backfill-traces-geometry.ts
 *   npx tsx scripts/backfill-traces-geometry.ts --apply
 */
import dotenv from 'dotenv';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { getAdminDatabase, isAdminConfigured } from '@/app/lib/firebase/admin';
import { enrichTraceFromSources } from '@/app/lib/trace-enrichment';
import {
  generateAndUploadTraceMapImage,
  hasUsableTracePhoto,
} from '@/app/lib/trace-map-image';
import { komootTourId } from '@/app/lib/trace-route';
import { computeDirectionFromPolyline } from '@/app/utils/direction';
import type { Trace } from '@/app/types';
import { buildTraceCleanupPatch } from './lib/trace-cleanup';

dotenv.config({ path: fs.existsSync(resolve(process.cwd(), '.env.local')) ? '.env.local' : '.env' });

const APPLY = process.argv.includes('--apply');
const POLITE_DELAY_MS = 900;

interface AuditRow {
  id: string;
  name: string;
  source: string;
  status: 'enriched' | 'polyline-only' | 'private-403-or-unavailable' | 'no-link';
  hasPolyline: boolean;
  hasProfile: boolean;
  hasPhoto: boolean;
  dir: string;
  ele: number;
  patchKeys: string[];
}

async function main(): Promise<void> {
  if (!isAdminConfigured()) {
    console.error('❌ Firebase Admin is not configured. Check environment variables.');
    process.exit(1);
  }

  console.log(`--- Trace geometry & metadata backfill (${APPLY ? 'APPLY' : 'dry run'}) ---`);
  const db = getAdminDatabase();
  const snapshot = await db.ref('traces').once('value');
  const raw = (snapshot.val() ?? {}) as Record<string, Omit<Trace, 'id'>>;
  const traces: Trace[] = Object.entries(raw).map(([id, val]) => ({ id, ...val }));
  console.log(`Loaded ${traces.length} traces.`);

  const updates: Record<string, Record<string, unknown>> = {};
  const backup: Record<string, Trace> = {};
  const audit: AuditRow[] = [];

  for (const trace of traces) {
    const cleanupPatch = buildTraceCleanupPatch(trace);
    const working: Trace = { ...trace, ...(cleanupPatch as Partial<Trace>) };

    // Polite spacing before any trace that needs remote enrichment
    if (working.mapUrl || working.gpxUrl) {
      await new Promise((r) => setTimeout(r, POLITE_DELAY_MS));
    }

    const enrichPatch = await enrichTraceFromSources({
      name: working.name,
      distance: typeof working.distance === 'number' ? working.distance : undefined,
      elevation: typeof working.elevation === 'number' ? working.elevation : undefined,
      direction: working.direction,
      polyline: working.polyline,
      elevationProfile: working.elevationProfile,
      startCoords: working.startCoords,
      bounds: working.bounds,
      mapUrl: working.mapUrl,
      gpxUrl: working.gpxUrl,
      photoUrl: working.photoUrl,
      gpxContent: working.gpxContent,
    });

    const merged: Record<string, unknown> = { ...cleanupPatch, ...enrichPatch };
    const after: Trace = { ...trace, ...(merged as Partial<Trace>) };

    // Cross-link: if a Komoot trace lacks polyline because Komoot is private (403), reuse
    // an existing sibling trace whose original filename / name embeds the exact same Komoot tour id.
    const kId = komootTourId(after.mapUrl ?? '');
    if (kId && !after.polyline?.trim()) {
      const sibling = traces.find(
        (other) => other.id !== trace.id && other.polyline?.trim() && other.name?.includes(kId)
      );
      if (sibling?.polyline) {
        const siblingPatch = await enrichTraceFromSources(
          { polyline: sibling.polyline },
          { fetchRemote: false }
        );
        merged.polyline = sibling.polyline;
        if (siblingPatch.startCoords) merged.startCoords = siblingPatch.startCoords;
        if (siblingPatch.bounds) merged.bounds = siblingPatch.bounds;
        after.polyline = sibling.polyline;
        after.startCoords = siblingPatch.startCoords;
        after.bounds = siblingPatch.bounds;
      }
    }

    if (after.polyline?.trim()) {
      const computedDir = computeDirectionFromPolyline(after.polyline);
      if (computedDir && after.direction !== computedDir.label) {
        merged.direction = computedDir.label;
        after.direction = computedDir.label;
      }
    }

    let pendingMapPhoto = false;
    if (after.polyline?.trim() && !hasUsableTracePhoto(after.photoUrl)) {
      if (APPLY) {
        const mapPhoto = await generateAndUploadTraceMapImage(trace.id, after.polyline);
        if (mapPhoto) {
          merged.photoUrl = mapPhoto;
          after.photoUrl = mapPhoto;
        }
      } else {
        pendingMapPhoto = true;
      }
    }

    if (Object.keys(merged).length > 0 || pendingMapPhoto) {
      backup[trace.id] = trace;
      updates[trace.id] = {
        ...merged,
        updatedAt: new Date().toISOString(),
      };
    }

    const patchKeys = [
      ...Object.keys(merged),
      ...(pendingMapPhoto ? ['photoUrl(map-image)'] : []),
    ];

    const hasPoly = Boolean(after.polyline?.trim());
    const hasProf = Array.isArray(after.elevationProfile) && after.elevationProfile.length >= 2;
    const hasPhoto = Boolean(after.photoUrl?.trim());
    const source = kId
      ? 'komoot'
      : after.mapUrl?.includes('garmin')
        ? 'garmin'
        : after.mapUrl?.includes('strava')
          ? 'strava'
          : 'none';
    const status: AuditRow['status'] =
      hasPoly && hasProf
        ? 'enriched'
        : hasPoly
          ? 'polyline-only'
          : source === 'none'
            ? 'no-link'
            : 'private-403-or-unavailable';

    audit.push({
      id: trace.id,
      name: String(after.name || trace.name).slice(0, 34),
      source,
      status,
      hasPolyline: hasPoly,
      hasProfile: hasProf,
      hasPhoto,
      dir: String(after.direction || '(none)'),
      ele: Number(after.elevation) || 0,
      patchKeys,
    });
  }

  console.table(
    audit.map((r) => ({
      id: r.id.slice(0, 14),
      name: r.name,
      src: r.source,
      status: r.status,
      poly: r.hasPolyline,
      prof: r.hasProfile,
      photo: r.hasPhoto,
      dir: r.dir,
      ele: r.ele,
      patched: r.patchKeys.join(','),
    }))
  );

  const enrichedCount = audit.filter((r) => r.status === 'enriched').length;
  const polyOnlyCount = audit.filter((r) => r.status === 'polyline-only').length;
  const blocked = audit.filter((r) => r.status === 'private-403-or-unavailable' || r.status === 'no-link');

  console.log(`\nSummary:`);
  console.log(`  - Total traces: ${traces.length}`);
  console.log(`  - Interactive map + elevation profile + GPX: ${enrichedCount}`);
  console.log(`  - Interactive map + GPX (Strava / cross-linked polyline without DEM profile): ${polyOnlyCount}`);
  console.log(`  - Missing geometry (private Komoot without share_token / no URL): ${blocked.length}`);
  for (const row of blocked) {
    const t = traces.find((x) => x.id === row.id);
    console.log(`    • ${row.id} (${row.name}) — mapUrl=${t?.mapUrl || '(none)'}`);
  }
  console.log(`  - Records to update: ${Object.keys(updates).length}`);

  if (!APPLY) {
    console.log('\nDry run complete. Re-run with --apply to write backup and update Firebase RTDB.');
    process.exit(0);
  }

  if (Object.keys(updates).length === 0) {
    console.log('Nothing to update.');
    process.exit(0);
  }

  const backupDir = resolve(process.cwd(), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = resolve(
    backupDir,
    `traces-before-backfill-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  );
  fs.writeFileSync(backupFile, JSON.stringify(raw, null, 2));
  console.log(`Backup written to ${backupFile}`);

  for (const [id, patch] of Object.entries(updates)) {
    await db.ref(`traces/${id}`).update(patch);
  }
  console.log(`✅ Updated ${Object.keys(updates).length} trace(s) in Firebase RTDB.`);
  process.exit(0);
}

main().catch((err) => {
  console.error('❌ Backfill failed:', err);
  process.exit(1);
});
