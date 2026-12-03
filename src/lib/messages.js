/**
 * Every user-facing string, and the logic that turns a copy result into a
 * status message. Keeping text here makes future translation a one-file job.
 *
 * @module messages
 */

import { TAB_SCOPES } from './tabs.js';

/**
 * User-facing strings.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const MESSAGES = Object.freeze({
  copying: 'Copying…',
  nothingToCopy: 'Nothing to copy',
  noTabsFound: 'None of the tabs have a URL yet.',
  clipboardFailed: 'Couldn’t write to the clipboard',
  clipboardFailedHint: 'Press Copy to try again, or select the preview and copy it yourself.',
  tabsFailed: 'Couldn’t read your tabs',
  tabsFailedHint: 'Close this panel and try again.',
  multiSelectTip: 'Tip: Shift-click or Ctrl-click (⌘-click on Mac) tabs to copy several at once.',
  settingsSaved: 'Saved',
  settingsSaveFailed: 'Couldn’t save your settings',
  shortcutNotSet: 'Not set',
  shortcutUnavailable: 'This browser does not support keyboard shortcuts for extensions.',
});

/**
 * A status message for the popup.
 *
 * @typedef {object} StatusMessage
 * @property {'pending' | 'success' | 'warning' | 'error'} tone - Visual treatment.
 * @property {string} status - Headline.
 * @property {string} detail - Secondary line; may be empty.
 */

/**
 * Write a count with its noun in the right number, such as "1 URL" or "30 URLs".
 *
 * @param {number} count - How many.
 * @param {string} singular - Noun for exactly one.
 * @param {string} [plural] - Noun for any other count; defaults to `singular` + "s".
 * @returns {string} Count and noun.
 */
export function countLabel(count, singular, plural = `${singular}s`) {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Summarize what the filters removed, such as
 * "2 duplicates removed · 1 non-web page skipped".
 *
 * @param {import('./prepare-copy.js').PreparedCopy} prepared - Result of `prepareCopy`.
 * @returns {string} Summary, or an empty string when nothing was removed.
 */
export function describeRemovals(prepared) {
  const parts = [];
  if (prepared.duplicatesRemoved > 0) {
    parts.push(`${countLabel(prepared.duplicatesRemoved, 'duplicate')} removed`);
  }
  if (prepared.nonWebPagesRemoved > 0) {
    parts.push(`${countLabel(prepared.nonWebPagesRemoved, 'non-web page')} skipped`);
  }
  return parts.join(' · ');
}

/**
 * Describe the outcome of a copy attempt for the popup's status area.
 *
 * @param {import('./prepare-copy.js').PreparedCopy} prepared - Result of `prepareCopy`.
 * @param {{ copied: boolean }} outcome - Whether the clipboard write succeeded.
 * @returns {StatusMessage} Message to display.
 */
export function describeCopyOutcome(prepared, { copied }) {
  if (prepared.linkCount === 0) {
    return {
      tone: 'warning',
      status: MESSAGES.nothingToCopy,
      detail: describeRemovals(prepared) || MESSAGES.noTabsFound,
    };
  }
  if (!copied) {
    return {
      tone: 'error',
      status: MESSAGES.clipboardFailed,
      detail: MESSAGES.clipboardFailedHint,
    };
  }
  const onlyOneTabSelected =
    prepared.settings.scope === TAB_SCOPES.SELECTED && prepared.tabCount === 1;
  return {
    tone: 'success',
    status: `Copied ${countLabel(prepared.linkCount, 'URL')}`,
    detail: describeRemovals(prepared) || (onlyOneTabSelected ? MESSAGES.multiSelectTip : ''),
  };
}
