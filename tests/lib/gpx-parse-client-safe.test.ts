import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const appDir = path.resolve(__dirname, '..', '..', 'app');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('GPX helpers in client bundles', () => {
  it('keeps gpx-parse free of Node built-ins, so client components can import it', () => {
    const src = fs.readFileSync(path.join(appDir, 'lib', 'gpx-parse.ts'), 'utf8');
    expect(src).not.toMatch(/from ['"](?:node:)?(?:net|fs|dns|http|https|tls|crypto)['"]/);
  });

  it('never imports the server-only gpx-track from a client component (Vercel build broke on `net`)', () => {
    const offenders = sourceFiles(appDir).filter((file) => {
      const src = fs.readFileSync(file, 'utf8');
      return /^['"]use client['"]/.test(src.trimStart()) && /from ['"][^'"]*gpx-track['"]/.test(src);
    });
    expect(offenders.map((f) => path.relative(appDir, f))).toEqual([]);
  });
});
