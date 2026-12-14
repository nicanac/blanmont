import { describe, it, expect } from 'vitest';
import { sanitizeBlogHtml, isHtmlContent, demoteArticleHeadings } from '@/app/lib/sanitizeHtml';

describe('sanitizeHtml utility', () => {
  it('detects HTML content correctly', () => {
    expect(isHtmlContent('<p>Bonjour le peloton</p>')).toBe(true);
    expect(isHtmlContent('<h2>Titre de section</h2>')).toBe(true);
    expect(isHtmlContent('Texte avec <strong>gras</strong>')).toBe(true);
    expect(isHtmlContent('<ul><li>Item</li></ul>')).toBe(true);
    expect(isHtmlContent('<img src="https://res.cloudinary.com/test.jpg" />')).toBe(true);
    expect(isHtmlContent('# Markdown Titre\n\nTexte normal')).toBe(false);
    expect(isHtmlContent('')).toBe(false);
  });

  it('strips dangerous script and iframe tags', () => {
    const malicious = '<p>Normal</p><script>alert("xss")</script><iframe src="//evil.com"></iframe>';
    const clean = sanitizeBlogHtml(malicious);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('<iframe');
    expect(clean).toContain('<p>Normal</p>');
  });

  it('strips inline event handlers', () => {
    const malicious = '<img src="valid.jpg" onerror="alert(\'xss\')" onclick="doEvil()" />';
    const clean = sanitizeBlogHtml(malicious);
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('src="valid.jpg"');
  });

  it('strips javascript: URLs', () => {
    const malicious = '<a href="javascript:alert(\'xss\')">Click me</a>';
    const clean = sanitizeBlogHtml(malicious);
    expect(clean).not.toContain('javascript:');
  });

  it('adds rel="noopener noreferrer" to target="_blank" links', () => {
    const link = '<a href="https://strava.com" target="_blank">Strava</a>';
    const clean = sanitizeBlogHtml(link);
    expect(clean).toContain('rel="noopener noreferrer"');
  });

  it('strips nested, slash-separated event, svg, data: and srcdoc XSS vectors', () => {
    expect(sanitizeBlogHtml('<scr<script>ipt>alert(1)</scr</script>ipt>')).not.toContain('alert(1)');
    expect(sanitizeBlogHtml('<img/src="x"/onerror="alert(1)">')).not.toContain('onerror');
    expect(sanitizeBlogHtml('<svg onload="alert(1)"><circle/></svg>')).not.toContain('onload');
    expect(sanitizeBlogHtml('<iframe srcdoc="<script>alert(1)</script>"></iframe>')).not.toContain('srcdoc');
    expect(sanitizeBlogHtml('<a href="  javascript:alert(1)">x</a>')).not.toContain('javascript:');
    expect(sanitizeBlogHtml('<a href="data:text/html,<script>alert(1)</script>">x</a>')).not.toContain('data:');
  });

  it('preserves valid editorial formatting', () => {
    const html = '<h2>Titre</h2><p>Paragraphe avec <strong>gras</strong>, <em>italique</em> et <u>souligné</u>.</p><ul><li>Puce 1</li></ul>';
    const clean = sanitizeBlogHtml(html);
    expect(clean).toBe(html);
  });
});

describe('demoteArticleHeadings', () => {
  it('prints article h1 headings as h2, attributes kept', () => {
    expect(demoteArticleHeadings('<h1 class="x">Titre</h1><p>Texte</p><H1>Autre</H1>')).toBe(
      '<h2 class="x">Titre</h2><p>Texte</p><h2>Autre</h2>'
    );
  });

  it('closes the gaps: h1 then h3 print as h2 then h3, a lone h3 as h2', () => {
    expect(demoteArticleHeadings('<h1>A</h1><h3>B</h3>')).toBe('<h2>A</h2><h3>B</h3>');
    expect(demoteArticleHeadings('<p>x</p><h3>Seul</h3>')).toBe('<p>x</p><h2>Seul</h2>');
  });

  it('leaves well-levelled bodies and lookalike tags alone', () => {
    const html = '<h2>A</h2><h3>B</h3><header>C</header><hr>';
    expect(demoteArticleHeadings(html)).toBe(html);
  });
});
