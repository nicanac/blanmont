/**
 * Utility functions to sanitize and safely render HTML content for blog articles,
 * ensuring XSS protection while allowing rich editorial formatting.
 */

const BLOCK_TAGS_REGEX =
  /<(script|style|iframe|object|svg|math|template|noscript)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;
const DANGEROUS_TAGS_REGEX =
  /<\/?(script|style|iframe|object|embed|applet|form|input|button|textarea|select|svg|math|template|meta|base|link)\b[^>]*>/gi;
const EVENT_HANDLERS_REGEX =
  /(?:^|[\s/])on[a-zA-Z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const SRCDOC_ATTR_REGEX = /(?:^|[\s/])srcdoc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;
const UNSAFE_URL_ATTR_REGEX =
  /(\s+(?:href|src|action|formaction|xlink:href)\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi;

function isUnsafeUri(raw: string): boolean {
  // Decode simple numeric entities and remove ASCII whitespace/control chars before scheme check
  const collapsed = raw
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCharCode(parseInt(dec, 10)))
    .replace(/[\s\u0000-\u001f]+/g, '')
    .toLowerCase();
  return (
    collapsed.startsWith('javascript:') ||
    collapsed.startsWith('vbscript:') ||
    collapsed.startsWith('data:')
  );
}

/**
 * Sanitizes an HTML string by removing dangerous tags (and their inner payloads),
 * inline event handlers, srcdoc attributes, and javascript:/vbscript:/data: pseudo-protocols.
 */
export function sanitizeBlogHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';

  let sanitized = html;
  for (let pass = 0; pass < 5; pass++) {
    const next = sanitized
      .replace(BLOCK_TAGS_REGEX, '')
      .replace(DANGEROUS_TAGS_REGEX, '')
      .replace(EVENT_HANDLERS_REGEX, '')
      .replace(SRCDOC_ATTR_REGEX, '')
      .replace(UNSAFE_URL_ATTR_REGEX, (full, prefix: string, dq?: string, sq?: string, uq?: string) => {
        const val = dq ?? sq ?? uq ?? '';
        return isUnsafeUri(val) ? `${prefix}"#"` : full;
      });
    if (next === sanitized) break;
    sanitized = next;
  }

  // Ensure target="_blank" links include rel="noopener noreferrer" for security
  sanitized = sanitized.replace(
    /<a\s+(?=[^>]*target="_blank")(?!.*rel=)[^>]*>/gi,
    (match) => match.replace('<a', '<a rel="noopener noreferrer"')
  );

  return sanitized.trim();
}

/**
 * Re-levels the headings of an article body under the page's single h1 (the article title):
 * the body's highest heading becomes h2 and each next level follows without a gap, so h1/h3 or
 * a lone h3 print as h2/h3 and h2.
 */
export function demoteArticleHeadings(html: string): string {
  if (!html) return '';
  const pattern = /<(\/?)h([1-6])(?=[\s>])/gi;
  const used = [...new Set([...html.matchAll(pattern)].map((m) => Number(m[2])))].sort();
  if (used.length === 0) return html;
  // Each used level maps to 2, 3, 4… in order, capped at h6.
  const target = new Map(used.map((level, index) => [level, Math.min(6, index + 2)]));
  return html.replace(pattern, (_, slash: string, level: string) => `<${slash}h${target.get(Number(level))}`);
}

/**
 * Determines whether the given content string contains HTML tags
 * produced by the rich text editor (e.g. <p>, <h2>, <ul>, <img>) or is raw markdown.
 */
export function isHtmlContent(content: string): boolean {
  if (!content || typeof content !== 'string') return false;
  // Match any common HTML tag produced by the editor
  return /<\/?(p|h[1-6]|ul|ol|li|strong|b|em|i|u|a|img|blockquote|br|hr|pre|code|div|span)\b[^>]*>/i.test(
    content
  );
}
