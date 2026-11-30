/**
 * One-off data hygiene script for `/traces` in Firebase RTDB.
 * Defaults to `--dry-run`. Pass `--apply` to back up to `backups/` and write patches.
 * Never deletes duplicate records automatically — prints them for manual review.
 *
 * Usage:
 *   npx tsx scripts/clean-traces-data.ts
 *   npx tsx scripts/clean-traces-data.ts --apply
 */
import 'dotenv/config';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { getAdminDatabase, isAdminConfigured } from '@/app/lib/firebase/admin';
import type { Trace } from '@/app/types';
import { buildTraceCleanupPatch, findDuplicateTraceIds } from './lib/trace-cleanup';

const APPLY = process.argv.includes('--apply');

async function main(): Promise<void> {
  if (!isAdminConfigured()) {
    console.error('❌ Firebase Admin is not configured. Check environment variables.');
    process.exit(1);
  }

  console.log(`--- Trace catalogue cleanup (${APPLY ? 'APPLY' : 'dry run'}) ---`);
  const db = getAdminDatabase();
  const snapshot = await db.ref('traces').once('value');
  const raw = (snapshot.val() ?? {}) as Record<string, Omit<Trace, 'id'>>;
  const traces: Trace[] = Object.entries(raw).map(([id, val]) => ({ id, ...val }));

  console.log(`Loaded ${traces.length} traces.`);

  const backup: Record<string, Trace> = {};
  const updates: Record<string, Record<string, unknown>> = {};

  for (const trace of traces) {
    const patch = buildTraceCleanupPatch(trace);
    if (Object.keys(patch).length > 0) {
      backup[trace.id] = trace;
      updates[trace.id] = { ...patch, updatedAt: new Date().toISOString() };
      console.log(`• ${trace.id} (${trace.name}):`, patch);
    }
  }

  const duplicates = findDuplicateTraceIds(traces);
  if (duplicates.length > 0) {
    console.log('\n⚠️  Potential duplicate groups (manual review — never auto-deleted):');
    for (const group of duplicates) {
      const labels = group.map((id) => {
        const t = traces.find((x) => x.id === id);
        return `${id} ("${t?.name}", ${t?.distance ?? '?'} km)`;
      });
      console.log(`  - Keep ${labels[0]} | Duplicates: ${labels.slice(1).join(', ')}`);
    }
  }

  const missingStats = traces.filter(
    (t) => !t.distance || t.distance <= 0 || !t.elevation || t.elevation <= 0 || !t.direction
  );
  console.log(`\nSummary: ${Object.keys(updates).length} patch(es), ${duplicates.length} duplicate group(s), ${missingStats.length} trace(s) missing distance/elevation/direction.`);

  if (!APPLY) {
    console.log('Dry run complete. Re-run with --apply to write patches.');
    return;
  }

  if (Object.keys(updates).length === 0) {
    console.log('Nothing to update.');
    return;
  }

  const backupDir = resolve(process.cwd(), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });
  const backupFile = resolve(
    backupDir,
    `traces-before-cleanup-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  );
  fs.writeFileSync(backupFile, JSON.stringify(backup, null, 2));
  console.log(`Backup written to ${backupFile}`);

  for (const [id, patch] of Object.entries(updates)) {
    await db.ref(`traces/${id}`).update(patch);
  }
  console.log(`✅ Updated ${Object.keys(updates).length} trace(s).`);
}

main().catch((err) => {
  console.error('❌ Cleanup failed:', err);
  process.exit(1);
});
