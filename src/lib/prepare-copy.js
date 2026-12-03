/**
 * Gathers the tabs to copy and formats them, without touching the clipboard.
 * Keeping this separate from the clipboard write lets the popup show a
 * preview even when the write fails.
 *
 * @module prepare-copy
 */

import { filterLinks } from './link-filters.js';
import { formatLinks } from './formatters.js';
import { collectTabLinks } from './tabs.js';

/**
 * Everything needed to copy the tabs and describe the result.
 *
 * @typedef {object} PreparedCopy
 * @property {import('./formatters.js').ClipboardPayload} payload - What to write to the clipboard.
 * @property {number} linkCount - Number of links in the payload.
 * @property {number} tabCount - Number of tabs in scope that had a URL, before filtering.
 * @property {number} duplicatesRemoved - Links dropped as duplicates.
 * @property {number} nonWebPagesRemoved - Links dropped as non-web pages.
 * @property {import('./settings.js').Settings} settings - Settings used.
 */

/**
 * Collect, filter, and format the tabs selected by the user's settings.
 *
 * @param {object} options - Inputs.
 * @param {import('./tabs.js').TabsApi} options.tabsApi - The browser's `tabs` namespace.
 * @param {import('./settings.js').Settings} options.settings - Normalized settings.
 * @returns {Promise<PreparedCopy>} Payload and statistics.
 */
export async function prepareCopy({ tabsApi, settings }) {
  const tabLinks = await collectTabLinks(tabsApi, settings.scope);
  const { links, duplicatesRemoved, nonWebPagesRemoved } = filterLinks(tabLinks, settings);
  return {
    payload: formatLinks(links, settings.format),
    linkCount: links.length,
    tabCount: tabLinks.length,
    duplicatesRemoved,
    nonWebPagesRemoved,
    settings,
  };
}
