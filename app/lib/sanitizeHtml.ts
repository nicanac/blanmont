/**
 * Utility functions to sanitize and safely render HTML content for blog articles,
 * ensuring XSS protection while allowing rich editorial formatting.
 */
import sanitizeHtml from 'sanitize-html';

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  // What the rich text editor produces, nothing else: no script, style, iframe, svg, form or embed.
  allowedTags: [
    'p', 'br', 'hr', 'div', 'span', 'blockquote', 'pre', 'code',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup',
    'a', 'img', 'figure', 'figcaption',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
  ],
  allowedAttributes: {
    '*': ['class'],
    a: ['href', 'title', 'target', 'rel'],
    img: ['src', 'alt', 'title', 'width', 'height', 'loading'],
    th: ['colspan', 'rowspan'],
    td: ['colspan', 'rowspan'],
  },
  // The parser decodes entities (&colon;, &Tab;, &NewLine;, numeric forms) before the scheme
  // check, which a regex cannot do reliably. javascript:, vbscript: and data: never pass.
  allowedSchemes: ['http', 'https', 'mailto', 'tel'],
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  // Links that open a new tab never hand the opener to the target.
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: attribs.target === '_blank' ? { ...attribs, rel: 'noopener noreferrer' } : attribs,
    }),
  },
};

/**
 * Sanitizes the HTML of a blog article with sanitize-html: an allow-list of the editor's tags and
 * attributes, entity-aware URL scheme checks, dangerous tags dropped with their payload.
 */
export function sanitizeBlogHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';
  return sanitizeHtml(html, SANITIZE_OPTIONS).trim();
}

/**
 * True when a link typed in the editor may be inserted: http(s), mailto or tel only.
 * The sanitizer would strip anything else on save; this refuses it at the source.
 */
export function isSafeLinkUrl(raw: string): boolean {
  const value = raw.trim();
  if (!value) return false;
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'mailto:', 'tel:'].includes(url.protocol);
  } catch {
    return false;
  }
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
