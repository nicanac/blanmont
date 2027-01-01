/**
 * The one layout of every e-mail the site sends: the map band, a sheet of white paper, the scale
 * strip and the club's footer. Pure functions, no I/O.
 *
 * Mail programs are not browsers, so this does not use the site's Tailwind tokens. It copies their
 * values (design-system/tokens.json, checked by tests/lib/email-sheet.test.ts) into inline styles and
 * tables, which is what Outlook and Gmail keep. `<style>` only adds the night sheet and the phone
 * width, for the programs that read it: the e-mail must stand without it.
 *
 * Not named `layout.ts`: Next.js reads a file of that name as a page layout.
 *
 * Every helper escapes its text. Only `renderEmail` and the `blocks` it receives handle HTML.
 */
import { SITE_HOST, SITE_URL } from '@/app/constants/site';
import { escapeHtml } from './escape-html';

/** Day inks, and the night ones they flip to (design-system/tokens.json). */
export const EMAIL_INKS = {
  paper: '#fbfbf8',
  'paper-2': '#f0f1eb',
  line: '#dcddd4',
  ink: '#16181b',
  'ink-2': '#3c4047',
  'ink-3': '#5c6069',
  brand: '#d63535',
  'brand-strong': '#b82b2b',
  night: '#0d1013',
  'night-2': '#151a1f',
  'night-3': '#1c2228',
  'night-line': '#28303a',
  snow: '#eef1f4',
  'snow-2': '#c9cfd6',
  'snow-3': '#9aa3ad',
  'brand-soft': '#ff7b72',
} as const;
const C = EMAIL_INKS;

/** Archivo for whoever has it installed. No web font: it would call Google each time the e-mail is opened. */
const FONT = "font-family:Archivo,'Helvetica Neue',Helvetica,Arial,sans-serif";
const TABLE = 'role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"';

/** Printed by scripts/build-email-header.mjs. */
export const EMAIL_HEADER_PATH = '/email/entete.jpg';

const STYLE = `
:root{color-scheme:light dark;supported-color-schemes:light dark}
body{margin:0;padding:0}
a{text-decoration:underline}
@media (max-width:620px){
.e-pad{padding-left:22px!important;padding-right:22px!important}
.e-outer{padding:0!important}
.e-title{font-size:23px!important}
.e-btn{display:block!important;width:auto!important;text-align:center!important}
.e-btn-table{width:100%!important}
}
@media (prefers-color-scheme:dark){
.e-bg{background:${C.night}!important}
.e-card{background:${C['night-2']}!important;border-color:${C['night-line']}!important}
.e-well{background:${C['night-3']}!important;border-color:${C['night-line']}!important}
.e-line{border-color:${C['night-line']}!important}
.e-ink{color:${C.snow}!important}
.e-ink2{color:${C['snow-2']}!important}
.e-ink3{color:${C['snow-3']}!important}
.e-link{color:${C['brand-soft']}!important}
.e-strip{background:${C['snow-3']}!important}
.e-rule{border-color:${C['snow-3']}!important}
}`;

export function emailParagraph(text: string): string {
  return `<p class="e-ink2" style="margin:0 0 20px;${FONT};font-size:16px;line-height:1.55;color:${C['ink-2']}">${escapeHtml(text)}</p>`;
}

/** Headline of a part of a longer e-mail. */
export function emailHeading(text: string): string {
  return `<h2 class="e-ink" style="margin:28px 0 8px;${FONT};font-size:17px;line-height:1.3;font-weight:bold;color:${C.ink}">${escapeHtml(text)}</h2>`;
}

/** The one action of the e-mail: a red table cell, so that Outlook keeps its padding. */
export function emailButton(label: string, href: string): string {
  return (
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" class="e-btn-table" style="margin:0 0 24px"><tr>' +
    `<td bgcolor="${C.brand}" style="background:${C.brand};border-radius:3px;mso-padding-alt:15px 26px">` +
    `<a class="e-btn" href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:15px 26px;${FONT};font-size:16px;line-height:1.2;font-weight:bold;color:#ffffff;text-decoration:none">${escapeHtml(label)}</a>` +
    '</td></tr></table>'
  );
}

export function emailLink(label: string, href: string): string {
  return `<a class="e-link" href="${escapeHtml(href)}" target="_blank" style="color:${C['brand-strong']}">${escapeHtml(label)}</a>`;
}

/** Key facts as the legend of a sheet: term on the left, value on the right, hairlines between. */
export function emailFacts(rows: ReadonlyArray<readonly [term: string, value: string]>): string {
  const cell = `padding:11px 0;border-top:1px solid ${C.line};${FONT};font-size:14px;line-height:1.4;vertical-align:top`;
  return (
    `<table ${TABLE} class="e-line" style="margin:0 0 24px;border-bottom:1px solid ${C.line}">` +
    rows
      .map(
        ([term, value]) =>
          `<tr><td class="e-line e-ink3" width="116" style="${cell};width:116px;padding-right:16px;color:${C['ink-3']}">${escapeHtml(term)}</td>` +
          `<td class="e-line e-ink" style="${cell};font-weight:bold;color:${C.ink};word-break:break-word">${escapeHtml(value)}</td></tr>`
      )
      .join('') +
    '</table>'
  );
}

/** A list of people: the name, and a quiet detail under the same line on the right. */
export function emailRoster(rows: ReadonlyArray<{ name: string; detail?: string }>): string {
  const cell = `padding:8px 0;border-top:1px solid ${C.line};${FONT};line-height:1.4;vertical-align:top`;
  return (
    `<table ${TABLE} class="e-line" style="margin:0 0 20px;border-bottom:1px solid ${C.line}">` +
    rows
      .map(
        ({ name, detail }) =>
          `<tr><td class="e-line e-ink" style="${cell};padding-right:12px;font-size:15px;color:${C.ink}">${escapeHtml(name)}</td>` +
          `<td class="e-line e-ink3" align="right" style="${cell};font-size:13px;color:${C['ink-3']}">${escapeHtml(detail ?? '')}</td></tr>`
      )
      .join('') +
    '</table>'
  );
}

/** A recessed box for what the reader may need but did not open the e-mail for. */
export function emailNote(title: string, text: string): string {
  return (
    `<table ${TABLE} style="margin:0 0 24px"><tr><td class="e-well" bgcolor="${C['paper-2']}" style="background:${C['paper-2']};border:1px solid ${C.line};border-radius:3px;padding:14px 16px;${FONT};font-size:14px;line-height:1.5">` +
    `<strong class="e-ink" style="color:${C.ink}">${escapeHtml(title)}</strong><br>` +
    `<span class="e-ink2" style="color:${C['ink-2']}">${escapeHtml(text)}</span></td></tr></table>`
  );
}

/** The address behind a button, in full, for a program that blocks buttons. */
export function emailFallbackLink(intro: string, href: string): string {
  return (
    `<p class="e-ink3" style="margin:0 0 28px;${FONT};font-size:13px;line-height:1.5;color:${C['ink-3']}">${escapeHtml(intro)}<br>` +
    `<a class="e-ink3" href="${escapeHtml(href)}" target="_blank" style="color:${C['ink-3']};word-break:break-all">${escapeHtml(href)}</a></p>`
  );
}

/** Graduated scale strip of a map sheet, in table cells. */
function scaleStrip(): string {
  const cells = Array.from({ length: 12 }, (_, i) =>
    i % 2 === 0
      ? `<td class="e-strip" bgcolor="${C.ink}" height="4" style="height:4px;background:${C.ink};font-size:0;line-height:0">&nbsp;</td>`
      : '<td height="4" style="height:4px;font-size:0;line-height:0">&nbsp;</td>'
  );
  return `<table ${TABLE} class="e-rule" style="table-layout:fixed;border-top:1px solid ${C.ink};border-bottom:1px solid ${C.ink}"><tr>${cells.join('')}</tr></table>`;
}

export interface EmailLayout {
  /** Shown after the subject in the list of messages. */
  preheader: string;
  title: string;
  /** HTML built with the helpers of this file. */
  blocks: readonly string[];
}

/** The whole HTML document of one e-mail. */
export function renderEmail({ preheader, title, blocks }: EmailLayout): string {
  return [
    '<!DOCTYPE html><html lang="fr" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">',
    // Phones turn dates and numbers into blue links of their own.
    '<meta name="format-detection" content="telephone=no,date=no,address=no,email=no,url=no">',
    `<title>${escapeHtml(title)}</title><style>${STYLE}</style></head>`,
    `<body class="e-bg" bgcolor="${C['paper-2']}" style="margin:0;padding:0;background:${C['paper-2']}">`,
    // The blank run keeps the first words of the body out of the preview.
    `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(preheader)}${'&#8199;&#847;'.repeat(60)}</div>`,
    `<table ${TABLE} class="e-bg" bgcolor="${C['paper-2']}" style="background:${C['paper-2']}"><tr><td class="e-outer" align="center" style="padding:28px 12px">`,
    '<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->',
    `<table ${TABLE} class="e-card" bgcolor="#ffffff" style="max-width:600px;background:#ffffff;border:1px solid ${C.line}">`,
    `<tr><td style="font-size:0;line-height:0"><a href="${escapeHtml(SITE_URL)}" target="_blank" style="text-decoration:none">`,
    `<img class="e-ink" src="${escapeHtml(SITE_URL + EMAIL_HEADER_PATH)}" width="598" alt="Cyclo Club Saint-Martin Blanmont" style="display:block;width:100%;height:auto;border:0;${FONT};font-size:20px;line-height:56px;font-weight:bold;color:${C.ink};text-align:center"></a></td></tr>`,
    '<tr><td class="e-pad" style="padding:34px 40px 12px">',
    `<h1 class="e-ink e-title" style="margin:0 0 16px;${FONT};font-size:27px;line-height:1.15;font-weight:800;text-transform:uppercase;color:${C.ink}">${escapeHtml(title)}</h1>`,
    ...blocks,
    '</td></tr>',
    `<tr><td class="e-pad" style="padding:0 40px">${scaleStrip()}</td></tr>`,
    `<tr><td class="e-pad e-ink3" style="padding:16px 40px 28px;${FONT};font-size:13px;line-height:1.6;color:${C['ink-3']}">`,
    `Message automatique du Cyclo Club Saint-Martin Blanmont.<br>${emailLink(SITE_HOST, SITE_URL)} &nbsp;·&nbsp; ${emailLink('Écrire au club', `${SITE_URL}/contact`)}`,
    '</td></tr></table>',
    '<!--[if mso]></td></tr></table><![endif]-->',
    '</td></tr></table></body></html>',
  ].join('\n');
}
