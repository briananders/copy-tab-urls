// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initPopup } from '../../src/popup/popup-view.js';
import { FORMATS } from '../../src/lib/formatters.js';
import { MESSAGES } from '../../src/lib/messages.js';
import { createFakeBrowserApi, createTab, flushPromises } from '../helpers/fake-browser.js';
import { dispatchChange, loadExtensionPage } from '../helpers/html.js';

/** Three selected tabs, one unselected tab, and one selected duplicate. */
const TABS = [
  createTab({
    id: 1,
    index: 0,
    highlighted: true,
    title: 'Star Wars',
    url: 'https://www.starwars.com/',
  }),
  createTab({
    id: 2,
    index: 1,
    highlighted: true,
    title: 'Indiana Jones',
    url: 'https://www.indianajones.com/',
  }),
  createTab({
    id: 3,
    index: 2,
    highlighted: false,
    title: 'Unselected',
    url: 'https://unselected.example/',
  }),
  createTab({
    id: 4,
    index: 3,
    highlighted: true,
    title: 'Batman',
    url: 'https://www.dc.com/characters/batman',
  }),
  createTab({
    id: 5,
    index: 4,
    highlighted: true,
    title: 'Star Wars again',
    url: 'https://www.starwars.com/',
  }),
];

const SELECTED_URLS = [
  'https://www.starwars.com/',
  'https://www.indianajones.com/',
  'https://www.dc.com/characters/batman',
].join('\n');

/**
 * Collect the popup's interactive elements by id.
 *
 * @param {Document} popupDocument - Parsed popup page.
 * @returns {Record<string, any>} Elements keyed by role.
 */
function getElements(popupDocument) {
  return {
    status: popupDocument.getElementById('status'),
    detail: popupDocument.getElementById('status-detail'),
    formatSelect: popupDocument.getElementById('format-select'),
    scopeSelect: popupDocument.getElementById('scope-select'),
    preview: popupDocument.getElementById('preview'),
    copyButton: popupDocument.getElementById('copy-button'),
    optionsButton: popupDocument.getElementById('open-options'),
  };
}

/**
 * Load the popup page and initialise it against fakes.
 *
 * @param {object} [options] - Test configuration.
 * @param {Parameters<typeof createFakeBrowserApi>[0]} [options.browser] - Fake browser setup.
 * @param {import('vitest').Mock} [options.writeClipboard] - Fake clipboard writer.
 * @returns {Promise<{ browserApi: any, writeClipboard: import('vitest').Mock, elements: Record<string, any>, popupDocument: Document }>}
 *   Everything a test needs to drive and inspect the popup.
 */
async function openPopup({
  browser = { tabs: TABS },
  writeClipboard = vi.fn().mockResolvedValue({ method: 'clipboard-api' }),
} = {}) {
  const popupDocument = await loadExtensionPage('popup/popup.html');
  const browserApi = createFakeBrowserApi(browser);
  await initPopup({ document: popupDocument, browserApi, writeClipboard });
  return { browserApi, writeClipboard, elements: getElements(popupDocument), popupDocument };
}

describe('popup page markup', () => {
  it('loads its script as an ES module and contains every element the view needs', async () => {
    const popupDocument = await loadExtensionPage('popup/popup.html');

    const script = popupDocument.querySelector('script');
    expect(script?.getAttribute('type')).toBe('module');
    expect(script?.getAttribute('src')).toBe('popup.js');
    for (const [name, element] of Object.entries(getElements(popupDocument))) {
      expect(element, `${name} is missing`).not.toBeNull();
    }
    expect(popupDocument.getElementById('status')?.getAttribute('role')).toBe('status');
    expect(popupDocument.getElementById('preview')?.hasAttribute('readonly')).toBe(true);
  });
});

describe('initPopup', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('copies the selected tabs as soon as it opens', async () => {
    const { writeClipboard, elements } = await openPopup();

    expect(writeClipboard).toHaveBeenCalledTimes(1);
    expect(writeClipboard).toHaveBeenCalledWith({ text: SELECTED_URLS });
    expect(elements.status.textContent).toBe('Copied 3 URLs');
    expect(elements.status.dataset.tone).toBe('success');
    expect(elements.detail.textContent).toBe('1 duplicate removed');
    expect(elements.preview.value).toBe(SELECTED_URLS);
    expect(elements.copyButton.disabled).toBe(false);
  });

  it('lists every format and scope, preselecting the saved settings', async () => {
    const { elements } = await openPopup({
      browser: { tabs: TABS, syncData: { settings: { format: 'markdown', scope: 'window' } } },
    });

    expect([...elements.formatSelect.options].map((option) => option.value)).toEqual(
      FORMATS.map((format) => format.id),
    );
    expect([...elements.scopeSelect.options].map((option) => option.value)).toEqual([
      'selected',
      'window',
    ]);
    expect(elements.formatSelect.value).toBe('markdown');
    expect(elements.scopeSelect.value).toBe('window');
    expect(elements.preview.value).toBe(
      [
        '- [Star Wars](https://www.starwars.com/)',
        '- [Indiana Jones](https://www.indianajones.com/)',
        '- [Unselected](https://unselected.example/)',
        '- [Batman](https://www.dc.com/characters/batman)',
      ].join('\n'),
    );
  });

  it('saves a new format, then re-copies in that format', async () => {
    const { browserApi, writeClipboard, elements } = await openPopup();

    elements.formatSelect.value = 'titleAndUrl';
    dispatchChange(elements.formatSelect);
    await flushPromises();

    expect(browserApi.storage.sync.data.settings.format).toBe('titleAndUrl');
    expect(writeClipboard).toHaveBeenCalledTimes(2);
    expect(writeClipboard).toHaveBeenLastCalledWith({
      text: [
        'Star Wars',
        'https://www.starwars.com/',
        '',
        'Indiana Jones',
        'https://www.indianajones.com/',
        '',
        'Batman',
        'https://www.dc.com/characters/batman',
      ].join('\n'),
    });
    expect(elements.preview.value).toContain('Indiana Jones\nhttps://www.indianajones.com/');
  });

  it('copies rich text with an HTML part and shows the plain-text fallback in the preview', async () => {
    const { writeClipboard, elements } = await openPopup();

    elements.formatSelect.value = 'richText';
    dispatchChange(elements.formatSelect);
    await flushPromises();

    const [payload] = writeClipboard.mock.lastCall;
    expect(payload.html).toContain('<a href="https://www.starwars.com/">Star Wars</a>');
    expect(elements.preview.value).toBe(payload.text);
  });

  it('saves a new scope, then re-copies every tab in the window', async () => {
    const { browserApi, writeClipboard, elements } = await openPopup();

    elements.scopeSelect.value = 'window';
    dispatchChange(elements.scopeSelect);
    await flushPromises();

    expect(browserApi.storage.sync.data.settings.scope).toBe('window');
    expect(browserApi.tabs.query).toHaveBeenLastCalledWith({ currentWindow: true });
    expect(writeClipboard).toHaveBeenLastCalledWith({
      text: [
        'https://www.starwars.com/',
        'https://www.indianajones.com/',
        'https://unselected.example/',
        'https://www.dc.com/characters/batman',
      ].join('\n'),
    });
    expect(elements.status.textContent).toBe('Copied 4 URLs');
  });

  it('still applies a new format for this session when saving it fails', async () => {
    const { browserApi, writeClipboard, elements } = await openPopup();
    browserApi.storage.sync.set.mockRejectedValue(new Error('MAX_WRITE_OPERATIONS_PER_MINUTE'));

    elements.formatSelect.value = 'json';
    dispatchChange(elements.formatSelect);
    await flushPromises();

    expect(JSON.parse(writeClipboard.mock.lastCall[0].text)).toHaveLength(3);
    expect(console.warn).toHaveBeenCalledWith(
      'Copy Tab URLs: could not save settings',
      expect.any(Error),
    );
  });

  it('copies again when the Copy button is pressed', async () => {
    const { writeClipboard, elements } = await openPopup();

    elements.copyButton.click();
    await flushPromises();

    expect(writeClipboard).toHaveBeenCalledTimes(2);
    expect(writeClipboard).toHaveBeenLastCalledWith({ text: SELECTED_URLS });
  });

  it('shows the preview and a recovery hint when the clipboard write fails', async () => {
    const writeClipboard = vi.fn().mockRejectedValue(new Error('NotAllowedError'));

    const { elements } = await openPopup({ writeClipboard });

    expect(elements.status.textContent).toBe(MESSAGES.clipboardFailed);
    expect(elements.status.dataset.tone).toBe('error');
    expect(elements.detail.textContent).toBe(MESSAGES.clipboardFailedHint);
    expect(elements.preview.value).toBe(SELECTED_URLS);
    expect(elements.copyButton.disabled).toBe(false);
  });

  it('recovers when a retry succeeds after a failed write', async () => {
    const writeClipboard = vi
      .fn()
      .mockRejectedValueOnce(new Error('NotAllowedError'))
      .mockResolvedValue({ method: 'exec-command' });
    const { elements } = await openPopup({ writeClipboard });

    elements.copyButton.click();
    await flushPromises();

    expect(elements.status.textContent).toBe('Copied 3 URLs');
    expect(elements.status.dataset.tone).toBe('success');
  });

  it('does not touch the clipboard and disables Copy when nothing is copyable', async () => {
    const { writeClipboard, elements } = await openPopup({
      browser: {
        tabs: [createTab({ highlighted: true, url: 'chrome://newtab/' })],
        syncData: { settings: { webPagesOnly: true } },
      },
    });

    expect(writeClipboard).not.toHaveBeenCalled();
    expect(elements.status.textContent).toBe(MESSAGES.nothingToCopy);
    expect(elements.status.dataset.tone).toBe('warning');
    expect(elements.detail.textContent).toBe('1 non-web page skipped');
    expect(elements.preview.value).toBe('');
    expect(elements.copyButton.disabled).toBe(true);
  });

  it('reports a failure to read tabs', async () => {
    const popupDocument = await loadExtensionPage('popup/popup.html');
    const browserApi = createFakeBrowserApi();
    browserApi.tabs.query.mockRejectedValue(new Error('No current window'));
    const writeClipboard = vi.fn();

    await initPopup({ document: popupDocument, browserApi, writeClipboard });

    const elements = getElements(popupDocument);
    expect(writeClipboard).not.toHaveBeenCalled();
    expect(elements.status.textContent).toBe(MESSAGES.tabsFailed);
    expect(elements.status.dataset.tone).toBe('error');
    expect(elements.detail.textContent).toBe(MESSAGES.tabsFailedHint);
    expect(elements.copyButton.disabled).toBe(true);
    expect(console.warn).toHaveBeenCalledWith(
      'Copy Tab URLs: could not read tabs',
      expect.any(Error),
    );
  });

  it('ignores a slow, superseded refresh so the newest choice always wins', async () => {
    const { browserApi, writeClipboard, elements } = await openPopup();
    const slowQuery = Promise.withResolvers();
    browserApi.tabs.query.mockImplementationOnce(() => slowQuery.promise);

    elements.formatSelect.value = 'json';
    dispatchChange(elements.formatSelect);
    await flushPromises();
    elements.formatSelect.value = 'markdown';
    dispatchChange(elements.formatSelect);
    await flushPromises();
    slowQuery.resolve([
      createTab({ highlighted: true, title: 'Stale', url: 'https://stale.example/' }),
    ]);
    await flushPromises();

    expect(elements.preview.value).toMatch(/^- \[Star Wars\]/);
    expect(writeClipboard.mock.lastCall[0].text).toMatch(/^- \[Star Wars\]/);
    expect(writeClipboard.mock.calls.some(([payload]) => payload.text.includes('stale'))).toBe(
      false,
    );
  });

  it('ignores a superseded refresh that fails after a newer one succeeded', async () => {
    const { browserApi, elements } = await openPopup();
    const slowQuery = Promise.withResolvers();
    browserApi.tabs.query.mockImplementationOnce(() => slowQuery.promise);

    elements.scopeSelect.value = 'window';
    dispatchChange(elements.scopeSelect);
    await flushPromises();
    elements.scopeSelect.value = 'selected';
    dispatchChange(elements.scopeSelect);
    await flushPromises();
    slowQuery.reject(new Error('Window closed'));
    await flushPromises();

    expect(elements.status.textContent).toBe('Copied 3 URLs');
    expect(elements.preview.value).toBe(SELECTED_URLS);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('does nothing if Copy is somehow pressed when no tabs could be read', async () => {
    const popupDocument = await loadExtensionPage('popup/popup.html');
    const browserApi = createFakeBrowserApi();
    browserApi.tabs.query.mockRejectedValue(new Error('No current window'));
    const writeClipboard = vi.fn();
    await initPopup({ document: popupDocument, browserApi, writeClipboard });
    const elements = getElements(popupDocument);

    elements.copyButton.disabled = false;
    elements.copyButton.click();
    await flushPromises();

    expect(writeClipboard).not.toHaveBeenCalled();
    expect(elements.status.textContent).toBe(MESSAGES.tabsFailed);
  });

  it('opens the options page from the Settings button', async () => {
    const { browserApi, elements } = await openPopup();

    elements.optionsButton.click();
    await flushPromises();

    expect(browserApi.runtime.openOptionsPage).toHaveBeenCalledTimes(1);
  });
});
