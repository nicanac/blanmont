import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Every `next/image` goes through the optimizer when its source can (audit item 24): a hardcoded
 * `unoptimized` ships the original file (and, on a 160 px slot, a 1600 px one). The sources that
 * are already cut to size at their host stay unoptimized on purpose, so a second resize would only
 * add a hop: `cloudinaryRendition` (Cloudinary `c_limit,w_…,f_auto`) and `photoSrc` /
 * `googlePhotoThumbnail` (Google Photos `=w…`). Those files are listed with their number of bare
 * `unoptimized` props; any other place writes `unoptimized={!canOptimizeImage(src)}`.
 */
const appDir = path.resolve(__dirname, '..', 'app');

const PRE_SIZED: Record<string, number> = {
  'app/components/ui/MemberAvatar.tsx': 1,
  'app/features/members/components/MemberPortrait.tsx': 2,
  'app/calendrier/EventPhotos.tsx': 1,
  'app/features/traces/components/TraceAlbums.tsx': 1,
  'app/galerie/AlbumDialog.tsx': 2,
  'app/admin/galerie/components/AlbumWizard.tsx': 1,
  'app/admin/members/components/MembersTable.tsx': 1,
  'app/admin/members/photos/MemberPhotosManager.tsx': 1,
};

function tsxFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return tsxFiles(full);
    return entry.name.endsWith('.tsx') ? [full] : [];
  });
}

/** Lines that set the bare `unoptimized` attribute on an <Image> (alone on its line, or inline). */
const BARE = /^\s*unoptimized\s*$|<Image\b[^>]*\sunoptimized\s/;

describe('next/image optimizer rollout', () => {
  const bare: Record<string, number> = {};
  for (const file of tsxFiles(appDir)) {
    const count = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter((line) => BARE.test(line)).length;
    if (count > 0) bare[path.relative(path.resolve(appDir, '..'), file).replace(/\\/g, '/')] = count;
  }

  it('hardcodes `unoptimized` only where the source is already cut to size', () => {
    expect(bare).toEqual(PRE_SIZED);
  });

  it('serves AVIF first with WebP behind it, and keeps optimized renditions a week', () => {
    const config = fs.readFileSync(path.resolve(appDir, '..', 'next.config.ts'), 'utf8');
    expect(config).toMatch(/formats:\s*\['image\/avif',\s*'image\/webp'\]/);
    expect(config).toMatch(/minimumCacheTTL:\s*60 \* 60 \* 24 \* 7/);
  });

  it('keeps the dead image and 3D dependencies out of package.json', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(appDir, '..', 'package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    const all = { ...pkg.dependencies, ...pkg.devDependencies };
    for (const dead of ['@react-three/fiber', 'canvas-confetti', '@types/canvas-confetti']) {
      expect(all[dead], dead).toBeUndefined();
    }
  });
});
