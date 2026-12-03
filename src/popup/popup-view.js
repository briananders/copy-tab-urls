/**
 * Popup behaviour. Opening the popup copies the tabs immediately; the
 * controls let the user switch format or scope (which re-copies and is
 * remembered) and retry.
 *
 * @module popup-view
 */

import { populateSelect, requireElement } from '../lib/dom.js';
import { FORMATS } from '../lib/formatters.js';
import { MESSAGES, describeCopyOutcome } from '../lib/messages.js';
import { prepareCopy } from '../lib/prepare-copy.js';
import { getSettingsStorageArea, loadSettings, saveSettings } from '../lib/settings.js';
import { TAB_SCOPE_OPTIONS } from '../lib/tabs.js';

/**
 * Elements the popup reads from and writes to.
 *
 * @typedef {object} PopupElements
 * @property {HTMLElement} status - Headline status, announced to screen readers.
 * @property {HTMLElement} detail - Secondary status line.
 * @property {HTMLSelectElement} formatSelect - Format chooser.
 * @property {HTMLSelectElement} scopeSelect - Scope chooser.
 * @property {HTMLTextAreaElement} preview - Read-only copy of the clipboard text.
 * @property {HTMLButtonElement} copyButton - Copies again.
 * @property {HTMLButtonElement} optionsButton - Opens the options page.
 */

/**
 * Dependencies of the popup.
 *
 * @typedef {object} PopupDependencies
 * @property {Document} document - Popup document.
 * @property {import('../lib/browser-api.js').BrowserApi} browserApi - WebExtension namespace.
 * @property {(payload: import('../lib/formatters.js').ClipboardPayload) => Promise<unknown>} writeClipboard -
 *   Clipboard writer; rejects on failure.
 */

/**
 * Find the popup's elements, failing fast if the markup and code disagree.
 *
 * @param {Document} popupDocument - Popup document.
 * @returns {PopupElements} The elements.
 */
function getPopupElements(popupDocument) {
  const view = popupDocument.defaultView ?? globalThis;
  return {
    status: requireElement(popupDocument, '#status'),
    detail: requireElement(popupDocument, '#status-detail'),
    formatSelect: requireElement(popupDocument, '#format-select', view.HTMLSelectElement),
    scopeSelect: requireElement(popupDocument, '#scope-select', view.HTMLSelectElement),
    preview: requireElement(popupDocument, '#preview', view.HTMLTextAreaElement),
    copyButton: requireElement(popupDocument, '#copy-button', view.HTMLButtonElement),
    optionsButton: requireElement(popupDocument, '#open-options', view.HTMLButtonElement),
  };
}

/**
 * Show a status message.
 *
 * @param {PopupElements} elements - Popup elements.
 * @param {import('../lib/messages.js').StatusMessage} message - Message to show.
 * @returns {void}
 */
function renderStatus(elements, { tone, status, detail }) {
  elements.status.dataset.tone = tone;
  elements.status.textContent = status;
  elements.detail.textContent = detail;
}

/**
 * Wire up the popup and copy the tabs straight away.
 *
 * @param {PopupDependencies} dependencies - Document, browser API, and clipboard writer.
 * @returns {Promise<void>} Resolves after the first copy attempt finishes.
 */
export async function initPopup({ document: popupDocument, browserApi, writeClipboard }) {
  const elements = getPopupElements(popupDocument);
  const storageArea = getSettingsStorageArea(browserApi);
  let settings = await loadSettings(storageArea);
  /** @type {import('../lib/prepare-copy.js').PreparedCopy | null} */
  let prepared = null;
  let latestRefreshId = 0;

  populateSelect(elements.formatSelect, FORMATS);
  populateSelect(elements.scopeSelect, TAB_SCOPE_OPTIONS);
  elements.formatSelect.value = settings.format;
  elements.scopeSelect.value = settings.scope;

  /**
   * Write the prepared payload to the clipboard and report the result.
   *
   * @returns {Promise<void>}
   */
  async function copyPrepared() {
    if (!prepared) {
      return;
    }
    elements.copyButton.disabled = prepared.linkCount === 0;
    if (prepared.linkCount === 0) {
      renderStatus(elements, describeCopyOutcome(prepared, { copied: false }));
      return;
    }
    let copied = true;
    try {
      await writeClipboard(prepared.payload);
    } catch (error) {
      console.warn('Copy Tab URLs: could not write to the clipboard', error);
      copied = false;
    }
    renderStatus(elements, describeCopyOutcome(prepared, { copied }));
  }

  /**
   * Re-read the tabs with the current settings, update the preview, and copy.
   * If another refresh starts before this one finishes, this one stops so the
   * newest choice always wins.
   *
   * @returns {Promise<void>}
   */
  async function refresh() {
    const refreshId = ++latestRefreshId;
    renderStatus(elements, { tone: 'pending', status: MESSAGES.copying, detail: '' });
    /** @type {import('../lib/prepare-copy.js').PreparedCopy} */
    let nextPrepared;
    try {
      nextPrepared = await prepareCopy({ tabsApi: browserApi.tabs, settings });
    } catch (error) {
      if (refreshId !== latestRefreshId) {
        return;
      }
      console.warn('Copy Tab URLs: could not read tabs', error);
      prepared = null;
      elements.preview.value = '';
      elements.copyButton.disabled = true;
      renderStatus(elements, {
        tone: 'error',
        status: MESSAGES.tabsFailed,
        detail: MESSAGES.tabsFailedHint,
      });
      return;
    }
    if (refreshId !== latestRefreshId) {
      return;
    }
    prepared = nextPrepared;
    elements.preview.value = prepared.payload.text;
    await copyPrepared();
  }

  /**
   * Save a settings change (or, if saving fails, apply it for this popup
   * only) and copy again with it.
   *
   * @param {Partial<import('../lib/settings.js').Settings>} changes - Settings to change.
   * @returns {Promise<void>}
   */
  async function changeSettings(changes) {
    try {
      settings = await saveSettings(storageArea, changes);
    } catch (error) {
      console.warn('Copy Tab URLs: could not save settings', error);
      settings = { ...settings, ...changes };
    }
    await refresh();
  }

  elements.formatSelect.addEventListener('change', () =>
    changeSettings({ format: elements.formatSelect.value }),
  );
  elements.scopeSelect.addEventListener('change', () =>
    changeSettings({ scope: elements.scopeSelect.value }),
  );
  elements.copyButton.addEventListener('click', () => copyPrepared());
  elements.optionsButton.addEventListener('click', () => browserApi.runtime.openOptionsPage());

  await refresh();
}
