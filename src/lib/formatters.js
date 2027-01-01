import { isWebUrl } from './link-filters.js';

/**
 * Clipboard formats. Each format turns a list of links into text (and,
 * for rich text, HTML) that pastes cleanly into a particular kind of app.
 *
 * To add a format: write a `formatAs…` function, add its id to
 * {@link FORMAT_IDS}, and register it in {@link FORMATS}. The popup and
 * options page build their controls from {@link FORMATS}, so no UI changes
 * are needed.
 *
 * @module formatters
 */

/**
 * What gets written to the clipboard.
 *
 * @typedef {object} ClipboardPayload
 * @property {string} text - Plain text, always present.
 * @property {string} [html] - HTML for apps that accept rich text.
 */

/**
 * A registered clipboard format.
 *
 * @typedef {object} FormatDefinition
 * @property {string} id - Stable identifier saved in settings. Never rename one.
 * @property {string} label - Short name shown in the UI.
 * @property {string} description - One-line explanation shown in the options page.
 * @property {(links: import('./tabs.js').TabLink[]) => ClipboardPayload} format - Formatter.
 */

/**
 * Stable format identifiers. These are persisted in user settings, so an
 * existing id must never change.
 *
 * @readonly
 * @enum {string}
 */
export const FORMAT_IDS = Object.freeze({
  URLS: 'urls',
  TITLE_AND_URL: 'titleAndUrl',
  MARKDOWN: 'markdown',
  RICH_TEXT: 'richText',
  TSV: 'tsv',
  JSON: 'json',
});

/** Format used until the user picks another one. */
export const DEFAULT_FORMAT_ID = FORMAT_IDS.URLS;

/**
 * Replace every line break with a single space.
 *
 * @param {string} text - Text that may contain line breaks.
 * @returns {string} Single-line text.
 */
function joinLines(text) {
  return text.replace(/\r\n|[\r\n]/g, ' ');
}

/**
 * Escape text for use inside the label of a Markdown link (`[label](url)`).
 * Backslash-escape label delimiters and raw HTML tags supplied by the page.
 *
 * @param {string} text - Link label.
 * @returns {string} Escaped single-line label.
 */
export function escapeMarkdownText(text) {
  return joinLines(text).replace(/[\\[\]<>]/g, (character) => `\\${character}`);
}

/** Characters that end or break a Markdown link destination, and their encodings. */
const MARKDOWN_URL_ESCAPES = Object.freeze({
  ' ': '%20',
  '(': '%28',
  ')': '%29',
  '<': '%3C',
  '>': '%3E',
});

/**
 * Percent-encode the characters that would end or break a Markdown link
 * destination. Wikipedia-style URLs with parentheses are the common case.
 *
 * @param {string} url - Link destination.
 * @returns {string} URL that is safe inside `(…)`.
 */
export function escapeMarkdownUrl(url) {
  return url.replace(
    /[ ()<>]/g,
    (character) =>
      MARKDOWN_URL_ESCAPES[/** @type {keyof typeof MARKDOWN_URL_ESCAPES} */ (character)],
  );
}

/** HTML-significant characters and their entities. */
const HTML_ESCAPES = Object.freeze({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
});

/**
 * Escape text for safe use in HTML element content or a quoted attribute.
 *
 * @param {string} text - Untrusted text such as a page title.
 * @returns {string} Escaped text.
 */
export function escapeHtml(text) {
  return text.replace(
    /[&<>"']/g,
    (character) => HTML_ESCAPES[/** @type {keyof typeof HTML_ESCAPES} */ (character)],
  );
}

/**
 * Make text safe for one cell of tab-separated values by replacing tabs and
 * line breaks, which would otherwise shift columns or rows.
 *
 * @param {string} text - Cell text.
 * @returns {string} Text without tabs or line breaks.
 */
function toTsvCell(text) {
  const cell = joinLines(text).replace(/\t/g, ' ');
  // A title is controlled by the page. Keep formulas literal even after whitespace trimming.
  if (/^\s*[=+@＝＋＠－-]/u.test(cell)) return "'" + cell;
  return cell;
}

/**
 * One URL per line. Pastes cleanly anywhere and is auto-linked by most chat
 * and email apps.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links to format.
 * @returns {string} Newline-separated URLs.
 */
export function formatAsUrlList(links) {
  return links.map((link) => link.url).join('\n');
}

/**
 * Each page's title on one line and its URL on the next, with a blank line
 * between pages. A page without a title is written as its URL alone.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links to format.
 * @returns {string} Title-and-URL blocks.
 */
export function formatAsTitleAndUrl(links) {
  return links
    .map((link) => (link.title === link.url ? link.url : `${link.title}\n${link.url}`))
    .join('\n\n');
}

/**
 * Keep non-web addresses visible without activating their scheme in a Markdown reader.
 *
 * @param {import('./tabs.js').TabLink} link - Browser title and address.
 * @returns {string} One bulleted link or literal code span.
 */
function markdownItem(link) {
  if (isWebUrl(link.url)) {
    return `- [${escapeMarkdownText(link.title)}](${escapeMarkdownUrl(link.url)})`;
  }
  const literal = joinLines(`${link.title} — ${link.url}`);
  // Use a delimiter longer than any run supplied by a page, including at the edges.
  let length = 1;
  for (const run of literal.matchAll(/`+/g)) {
    length = Math.max(length, run[0].length + 1);
  }
  const delimiter = '`'.repeat(length);
  return `- ${delimiter} ${literal} ${delimiter}`;
}

/**
 * A Markdown bulleted list of links, for GitHub, Notion, Obsidian, and other
 * Markdown editors.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links to format.
 * @returns {string} Lines of the form `- [Title](url)`.
 */
export function formatAsMarkdownList(links) {
  return links.map(markdownItem).join('\n');
}

/**
 * An HTML bulleted list of links. Rich-text editors such as Google Docs,
 * Gmail, Outlook, and Word paste it as clickable titles.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links to format.
 * @returns {string} A `<ul>` element, or an empty string for no links.
 */
export function formatAsHtmlList(links) {
  if (links.length === 0) {
    return '';
  }
  const items = links.map((link) => {
    const title = escapeHtml(link.title);
    const url = escapeHtml(link.url);
    if (!isWebUrl(link.url)) return `  <li>${title} — ${url}</li>`;
    return `  <li><a href="${url}">${title}</a></li>`;
  });
  return ['<ul>', ...items, '</ul>'].join('\n');
}

/**
 * Tab-separated `title<TAB>url` rows with no header. Pasting into Google
 * Sheets, Excel, or Numbers fills two columns.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links to format.
 * @returns {string} Newline-separated rows.
 */
export function formatAsTsv(links) {
  return links.map((link) => `${toTsvCell(link.title)}\t${toTsvCell(link.url)}`).join('\n');
}

/**
 * A pretty-printed JSON array of `{ title, url }` objects, for scripts and
 * developer tools.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links to format.
 * @returns {string} JSON text.
 */
export function formatAsJson(links) {
  return JSON.stringify(
    links.map(({ title, url }) => ({ title, url })),
    null,
    2,
  );
}

/**
 * Wrap a text-only formatter so it returns a {@link ClipboardPayload}.
 *
 * @param {(links: import('./tabs.js').TabLink[]) => string} formatText - Text formatter.
 * @returns {(links: import('./tabs.js').TabLink[]) => ClipboardPayload} Payload formatter.
 */
function plainTextFormat(formatText) {
  return (links) => ({ text: formatText(links) });
}

/**
 * Rich text: HTML links, plus title-and-URL text for apps that only accept
 * plain text.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links to format.
 * @returns {ClipboardPayload} Payload with both `text` and `html`.
 */
function formatAsRichText(links) {
  return { text: formatAsTitleAndUrl(links), html: formatAsHtmlList(links) };
}

/**
 * Every format, in the order the UI lists them.
 *
 * @type {ReadonlyArray<Readonly<FormatDefinition>>}
 */
export const FORMATS = Object.freeze([
  Object.freeze({
    id: FORMAT_IDS.URLS,
    label: 'URLs only',
    description: 'One URL per line. Works anywhere.',
    format: plainTextFormat(formatAsUrlList),
  }),
  Object.freeze({
    id: FORMAT_IDS.TITLE_AND_URL,
    label: 'Titles and URLs',
    description: 'Each page title above its URL, with a blank line between pages.',
    format: plainTextFormat(formatAsTitleAndUrl),
  }),
  Object.freeze({
    id: FORMAT_IDS.MARKDOWN,
    label: 'Markdown links',
    description: 'A bulleted list of [Title](URL) links for GitHub, Notion, and Obsidian.',
    format: plainTextFormat(formatAsMarkdownList),
  }),
  Object.freeze({
    id: FORMAT_IDS.RICH_TEXT,
    label: 'Rich text links',
    description: 'Clickable titles in Google Docs, Gmail, Outlook, and Word.',
    format: formatAsRichText,
  }),
  Object.freeze({
    id: FORMAT_IDS.TSV,
    label: 'Spreadsheet rows',
    description: 'Title and URL columns for Google Sheets, Excel, and Numbers.',
    format: plainTextFormat(formatAsTsv),
  }),
  Object.freeze({
    id: FORMAT_IDS.JSON,
    label: 'JSON',
    description: 'An array of { "title", "url" } objects for scripts and tools.',
    format: plainTextFormat(formatAsJson),
  }),
]);

/**
 * Check whether a value is a registered format id.
 *
 * @param {unknown} value - Value to check.
 * @returns {value is string} True when a format with this id exists.
 */
export function isFormatId(value) {
  return FORMATS.some((format) => format.id === value);
}

/**
 * Look up a format by id.
 *
 * @param {string} formatId - One of {@link FORMAT_IDS}.
 * @returns {Readonly<FormatDefinition>} The format definition.
 * @throws {RangeError} For an unknown id.
 */
export function getFormat(formatId) {
  const format = FORMATS.find((candidate) => candidate.id === formatId);
  if (!format) {
    throw new RangeError(`Unknown format: ${formatId}`);
  }
  return format;
}

/**
 * Format links for the clipboard.
 *
 * @param {import('./tabs.js').TabLink[]} links - Links to format.
 * @param {string} formatId - One of {@link FORMAT_IDS}.
 * @returns {ClipboardPayload} Text, plus HTML for the rich text format.
 * @throws {RangeError} For an unknown format id.
 */
export function formatLinks(links, formatId) {
  return getFormat(formatId).format(links);
}
