/**
 * Detach the route catalogue from Notion: every trace is read from, and rendered from,
 * the club database (Firebase RTDB `/traces` + Firebase Storage) only.
 *
 * Why: the old Notion → Firebase migration copied Notion's signed file links (cover photo,
 * map preview, GPX) as they were. They expire after about an hour, so such a trace shows a
 * broken picture and a dead GPX link. This script finds those traces and, for each one:
 *
 *  - cover photo: downloads the file from Notion (fresh signed link), stores it in Firebase
 *    Storage (`traces/<id>/cover.<ext>`) and writes the new `photoUrl`;
 *  - GPX file: downloads it, stores the route as the trace's encoded `polyline` (what the
 *    route sheet draws and what « Télécharger le GPX » rebuilds the file from), fills a
 *    missing distance / elevation, and empties `gpxUrl`;
 *  - `--drop-notion-id`: afterwards removes `notionId` from the traces that no longer
 *    depend on Notion at all.
 *
 * Notion is only read, never written. Nothing is changed without `--apply`; the traces it
 * touches are saved to `backups/traces-before-detach-<timestamp>.json` first. Safe to
 * re-run: a trace with no Notion-hosted link is skipped.
 *
 * Usage (from the repo root, with .env.local holding the variables below):
 *   npx tsx scripts/detach-traces-from-notion.ts                       # dry run: report only
 *   npx tsx scripts/detach-traces-from-notion.ts --apply
 *   npx tsx scripts/detach-traces-from-notion.ts --apply --drop-notion-id
 *
 * Variables: FIREBASE_SERVICE_ACCOUNT_KEY, NEXT_PUBLIC_FIREBASE_DATABASE_URL,
 * NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET, and NOTION_TOKEN (only needed to fetch the files).
 */
import * as dotenv from 'dotenv';
import { resolve } from 'path';
import * as fs from 'fs';
import { randomUUID } from 'crypto';
import { initializeApp, cert } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { getStorage } from 'firebase-admin/storage';
import {
  firstNotionFileUrl,
  imageExtension,
  isNotionHostedUrl,
  notionHostedFields,
  type NotionFilesProperty,
} from '../app/lib/notion-assets';
import { gpxRoute } from '../app/lib/trace-route';
import { isAllowedGpxUrl, readTextCapped } from '../app/lib/gpx-track';

dotenv.config({ path: resolve(process.cwd(), '.env.local') });

const APPLY = process.argv.includes('--apply');
const DROP_NOTION_ID = process.argv.includes('--drop-notion-id');
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

interface StoredTrace {
  name?: string;
  notionId?: string;
  photoUrl?: string;
  gpxUrl?: string;
  photoAlbumUrl?: string;
  photoPreviews?: string[];
  polyline?: string;
  distance?: number;
  elevation?: number;
}

type Patch = Record<string, string | number | null>;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`❌ Missing ${name} (set it in .env.local)`);
    process.exit(1);
  }
  return value;
}

const serviceAccount = JSON.parse(requireEnv('FIREBASE_SERVICE_ACCOUNT_KEY'));
if (serviceAccount.private_key) {
  serviceAccount.private_key = serviceAccount.private_key.replace(/\\n/g, '\n');
}
const firebase = initializeApp({
  credential: cert(serviceAccount),
  databaseURL: requireEnv('NEXT_PUBLIC_FIREBASE_DATABASE_URL'),
  storageBucket: requireEnv('NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'),
});
const db = getDatabase(firebase);
const bucket = getStorage(firebase).bucket();
const NOTION_TOKEN = process.env.NOTION_TOKEN;

/** Notion page properties of a trace (fresh signed file links), or null when unavailable. */
async function fetchNotionProperties(
  notionId: string
): Promise<Record<string, NotionFilesProperty> | null> {
  if (!NOTION_TOKEN) return null;
  const res = await fetch(`https://api.notion.com/v1/pages/${notionId}`, {
    headers: { Authorization: `Bearer ${NOTION_TOKEN}`, 'Notion-Version': '2022-06-28' },
  });
  if (!res.ok) return null;
  const page = (await res.json()) as { properties?: Record<string, NotionFilesProperty> };
  return page.properties ?? null;
}

/** Downloads an image into Firebase Storage and returns its public download URL. */
async function storeCover(traceId: string, sourceUrl: string): Promise<string | null> {
  const res = await fetch(sourceUrl);
  if (!res.ok) return null;
  const extension = imageExtension(res.headers.get('content-type'));
  if (!extension) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return null;

  const path = `traces/${traceId}/cover.${extension}`;
  const token = randomUUID();
  await bucket.file(path).save(bytes, {
    contentType: res.headers.get('content-type')?.split(';')[0].trim(),
    metadata: {
      cacheControl: 'public, max-age=31536000',
      metadata: { firebaseStorageDownloadTokens: token },
    },
  });
  return `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}

/** Builds the database patch of one trace and the notes to print; never writes. */
async function planTrace(
  id: string,
  trace: StoredTrace
): Promise<{ patch: Patch; notes: string[]; stillOnNotion: boolean }> {
  const patch: Patch = {};
  const notes: string[] = [];
  const hosted = notionHostedFields(trace);
  const properties = trace.notionId ? await fetchNotionProperties(trace.notionId) : null;
  let unresolved = 0;

  if (hosted.includes('photoUrl')) {
    // Same priority as the migration: the map preview first, then the photo.
    const source =
      firstNotionFileUrl(properties?.['map-preview']) ?? firstNotionFileUrl(properties?.photo);
    if (!source) {
      notes.push('photoUrl: Notion has no file any more (or no Notion access) — left as is');
      unresolved++;
    } else if (!isNotionHostedUrl(source)) {
      patch.photoUrl = source; // an external link kept as the page's own value
      notes.push(`photoUrl: external link ${source}`);
    } else if (APPLY) {
      const stored = await storeCover(id, source);
      if (stored) {
        patch.photoUrl = stored;
        notes.push('photoUrl: copied to Firebase Storage');
      } else {
        notes.push('photoUrl: download failed (not an image, empty, or > 10 MB) — left as is');
        unresolved++;
      }
    } else {
      notes.push('photoUrl: would be copied to Firebase Storage');
    }
  }

  if (hosted.includes('gpxUrl')) {
    const source = firstNotionFileUrl(properties?.GPX);
    if (!source) {
      notes.push('gpxUrl: Notion has no file any more (or no Notion access) — left as is');
      unresolved++;
    } else if (!isAllowedGpxUrl(source)) {
      notes.push('gpxUrl: refused (not a public https link) — left as is');
      unresolved++;
    } else {
      const res = await fetch(source);
      const text = res.ok ? await readTextCapped(res) : null;
      const route = text ? gpxRoute(text) : null;
      if (!route) {
        notes.push('gpxUrl: file unreadable or without a track — left as is');
        unresolved++;
      } else {
        if (!trace.polyline) patch.polyline = route.polyline;
        if (!trace.distance) patch.distance = Math.round(route.distanceKm * 10) / 10;
        if (!trace.elevation && route.elevationM) patch.elevation = route.elevationM;
        patch.gpxUrl = '';
        notes.push(
          `gpxUrl: route stored as polyline (${route.distanceKm.toFixed(1)} km)${APPLY ? '' : ' — would be'}`
        );
      }
    }
  }

  if (hosted.includes('photoAlbumUrl') || hosted.includes('photoPreviews')) {
    notes.push('photoAlbumUrl / photoPreviews point into Notion: fix by hand in /admin/traces');
    unresolved++;
  }

  return { patch, notes, stillOnNotion: unresolved > 0 };
}

async function main(): Promise<void> {
  console.log(`--- Detach traces from Notion (${APPLY ? 'APPLY' : 'dry run'}) ---`);
  if (!NOTION_TOKEN) console.warn('⚠️  NOTION_TOKEN not set: files cannot be fetched, only reported.');

  const snapshot = await db.ref('traces').once('value');
  const traces = (snapshot.val() ?? {}) as Record<string, StoredTrace>;
  const ids = Object.keys(traces);
  console.log(`${ids.length} traces in the database.`);

  const backup: Record<string, StoredTrace> = {};
  const updates: Record<string, Patch> = {};
  let withNotionFiles = 0;
  let stillOnNotion = 0;

  for (const id of ids) {
    const trace = traces[id];
    if (notionHostedFields(trace).length === 0) continue;
    withNotionFiles++;
    const { patch, notes, stillOnNotion: unresolved } = await planTrace(id, trace);
    console.log(`\n• ${id} — ${trace.name ?? '?'}`);
    notes.forEach((note) => console.log(`    ${note}`));
    if (unresolved) stillOnNotion++;
    if (Object.keys(patch).length > 0) {
      backup[id] = trace;
      updates[id] = patch;
    }
  }

  // `notionId` goes only where nothing depends on Notion any more.
  let idsToDrop: string[] = [];
  if (DROP_NOTION_ID) {
    idsToDrop = ids.filter((id) => {
      const merged = { ...traces[id], ...(updates[id] ?? {}) };
      return Boolean(traces[id].notionId) && notionHostedFields(merged).length === 0;
    });
    idsToDrop.forEach((id) => {
      backup[id] = traces[id];
      updates[id] = { ...(updates[id] ?? {}), notionId: null };
    });
  }

  console.log(
    `\nSummary: ${withNotionFiles} trace(s) with a Notion-hosted file, ${stillOnNotion} still need attention` +
      (DROP_NOTION_ID ? `, ${idsToDrop.length} would lose notionId` : '') +
      `, ${Object.keys(updates).length} database update(s).`
  );

  if (!APPLY) {
    console.log('Dry run: nothing written. Re-run with --apply.');
    return;
  }
  if (Object.keys(updates).length === 0) return;

  const backupDir = resolve(process.cwd(), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = resolve(
    backupDir,
    `traces-before-detach-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  );
  fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2));
  console.log(`Backup of the touched traces: ${backupFile}`);

  for (const [id, patch] of Object.entries(updates)) {
    await db.ref(`traces/${id}`).update(patch);
  }
  console.log(`✅ Updated ${Object.keys(updates).length} trace(s). The site refreshes within 5 minutes.`);
}

main().catch((error) => {
  console.error('❌ Failed:', error);
  process.exit(1);
});
