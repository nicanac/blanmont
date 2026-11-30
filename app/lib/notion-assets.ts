/**
 * Notion-hosted files in the club database.
 *
 * The one-off Notion → Firebase migration copied the `file.url` of each Notion file
 * property (cover photo, map preview, GPX) as is. Those are signed S3 links that expire
 * after about an hour, so a trace that still holds one shows a broken picture and a dead
 * GPX link, and depends on Notion being reachable. `scripts/detach-traces-from-notion.ts`
 * replaces them with files stored by the club; these helpers find what has to move.
 * Pure functions, safe in the browser and on the server.
 */

/** Trace fields that can carry a file link copied from Notion. */
export const TRACE_FILE_FIELDS = ['photoUrl', 'gpxUrl', 'photoAlbumUrl'] as const;
export type TraceFileField = (typeof TRACE_FILE_FIELDS)[number];

/**
 * True for a link that points into Notion's own hosting: signed S3 files
 * (`prod-files-secure.s3…amazonaws.com`, legacy `…/secure.notion-static.com/…`),
 * `notion.so` / `file.notion.so` / `notion.site` and `notion-static.com`.
 * Anything that does not parse as an absolute URL is not Notion-hosted.
 */
export function isNotionHostedUrl(value: unknown): boolean {
  if (typeof value !== 'string' || !value.trim()) return false;
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return false;
  }
  const host = url.hostname.toLowerCase();
  if (/(^|\.)(notion\.so|notion\.site|notion-static\.com)$/.test(host)) return true;
  if (/^prod-files-secure\.s3[.-][a-z0-9-]*\.?amazonaws\.com$/.test(host)) return true;
  return /^s3[.-][a-z0-9-]*\.?amazonaws\.com$/.test(host) && url.pathname.startsWith('/secure.notion-static.com/');
}

/** The file fields of a stored trace whose link still points into Notion. */
export function notionHostedFields(
  trace: Partial<Record<TraceFileField, unknown>> & { photoPreviews?: unknown }
): Array<TraceFileField | 'photoPreviews'> {
  const found: Array<TraceFileField | 'photoPreviews'> = TRACE_FILE_FIELDS.filter((field) =>
    isNotionHostedUrl(trace[field])
  );
  if (Array.isArray(trace.photoPreviews) && trace.photoPreviews.some(isNotionHostedUrl)) {
    found.push('photoPreviews');
  }
  return found;
}

/** A Notion `files` property value, as the REST API returns it. */
export interface NotionFilesProperty {
  files?: Array<{
    name?: string;
    file?: { url?: string };
    external?: { url?: string };
  }>;
}

/** First file URL of a Notion `files` property (the hosted file, else the external link). */
export function firstNotionFileUrl(property: NotionFilesProperty | null | undefined): string | null {
  const first = property?.files?.[0];
  return first?.file?.url || first?.external?.url || null;
}

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/** File extension for an image content type; null when it is not an image the site shows. */
export function imageExtension(contentType: string | null | undefined): string | null {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase();
  return IMAGE_EXTENSIONS[type] ?? null;
}
