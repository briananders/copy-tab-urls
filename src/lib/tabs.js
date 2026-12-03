/**
 * Reading tabs from the browser and turning them into plain links.
 *
 * @module tabs
 */

/**
 * Which tabs to copy.
 *
 * @readonly
 * @enum {string}
 */
export const TAB_SCOPES = Object.freeze({
  /** Tabs the user highlighted (Shift- or Ctrl/Cmd-clicked) in the current window. */
  SELECTED: 'selected',
  /** Every tab in the current window. */
  WINDOW: 'window',
});

/**
 * Tab scopes with display labels, in the order the UI lists them.
 *
 * @type {ReadonlyArray<Readonly<{ id: string, label: string }>>}
 */
export const TAB_SCOPE_OPTIONS = Object.freeze([
  Object.freeze({ id: TAB_SCOPES.SELECTED, label: 'Selected tabs' }),
  Object.freeze({ id: TAB_SCOPES.WINDOW, label: 'Whole window' }),
]);

/**
 * The fields of a WebExtension `tabs.Tab` this extension reads.
 *
 * @typedef {object} BrowserTab
 * @property {number} [id] - Tab id.
 * @property {number} index - Zero-based position in the tab strip.
 * @property {number} [windowId] - Window containing the tab.
 * @property {string} [title] - Page title. Missing without the `tabs` permission.
 * @property {string} [url] - Committed URL. Missing without the `tabs` permission.
 * @property {string} [pendingUrl] - URL being loaded, before it commits (Chromium only).
 * @property {boolean} [highlighted] - Whether the tab is part of the multi-selection.
 * @property {boolean} [active] - Whether the tab is the focused tab of its window.
 * @property {boolean} [hidden] - Whether the tab is hidden from the tab strip (Firefox only).
 */

/**
 * The `tabs` API members this extension calls.
 *
 * @typedef {object} TabsApi
 * @property {(queryInfo: Record<string, unknown>) => Promise<BrowserTab[]>} query - `tabs.query()`.
 */

/**
 * A tab reduced to what gets copied.
 *
 * @typedef {object} TabLink
 * @property {string} title - Single-line page title; the URL when the page has no title.
 * @property {string} url - Page address.
 */

/**
 * Check whether a value is a known tab scope.
 *
 * @param {unknown} value - Value to check.
 * @returns {value is string} True for `selected` or `window`.
 */
export function isTabScope(value) {
  return TAB_SCOPE_OPTIONS.some((option) => option.id === value);
}

/**
 * Build the `tabs.query()` filter for a scope.
 *
 * @param {string} scope - One of {@link TAB_SCOPES}.
 * @returns {Record<string, boolean>} Query filter.
 * @throws {RangeError} For an unknown scope.
 */
export function buildTabQuery(scope) {
  switch (scope) {
    case TAB_SCOPES.SELECTED:
      return { currentWindow: true, highlighted: true };
    case TAB_SCOPES.WINDOW:
      return { currentWindow: true };
    default:
      throw new RangeError(`Unknown tab scope: ${scope}`);
  }
}

/**
 * Query the tabs in a scope, in tab-strip order, leaving out hidden tabs.
 *
 * @param {TabsApi} tabsApi - The browser's `tabs` namespace.
 * @param {string} scope - One of {@link TAB_SCOPES}.
 * @returns {Promise<BrowserTab[]>} Matching tabs sorted by position.
 */
export async function queryTabs(tabsApi, scope) {
  const tabs = await tabsApi.query(buildTabQuery(scope));
  return tabs
    .filter((tab) => tab.hidden !== true)
    .sort((first, second) => first.index - second.index);
}

/**
 * Collapse whitespace (including line breaks and tabs) to single spaces.
 *
 * @param {string} text - Text to tidy.
 * @returns {string} Trimmed single-line text.
 */
function collapseWhitespace(text) {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Reduce a browser tab to a title and URL.
 *
 * @param {BrowserTab} tab - Tab from `tabs.query()`.
 * @returns {TabLink | null} The link, or `null` when the tab has no URL yet.
 */
export function toTabLink(tab) {
  const url = tab.url || tab.pendingUrl;
  if (!url) {
    return null;
  }
  const title = collapseWhitespace(tab.title ?? '') || url;
  return { title, url };
}

/**
 * Query the tabs in a scope and convert them to links.
 *
 * @param {TabsApi} tabsApi - The browser's `tabs` namespace.
 * @param {string} scope - One of {@link TAB_SCOPES}.
 * @returns {Promise<TabLink[]>} Links in tab-strip order; tabs without a URL are skipped.
 */
export async function collectTabLinks(tabsApi, scope) {
  const tabs = await queryTabs(tabsApi, scope);
  return tabs.map(toTabLink).filter((link) => link !== null);
}
