// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initOptions } from '../../src/options/options-view.js';
import { FORMATS } from '../../src/lib/formatters.js';
import { MESSAGES } from '../../src/lib/messages.js';
import { DEFAULT_SETTINGS } from '../../src/lib/settings.js';
import { createFakeBrowserApi, flushPromises } from '../helpers/fake-browser.js';
import { dispatchChange, loadExtensionPage } from '../helpers/html.js';

/**
 * Load the options page and initialise it against a fake browser.
 *
 * @param {Parameters<typeof createFakeBrowserApi>[0]} [browser] - Fake browser setup.
 * @returns {Promise<{ browserApi: any, optionsDocument: Document }>} The fake and the page.
 */
async function openOptions(browser = {}) {
  const optionsDocument = await loadExtensionPage('options/options.html');
  const browserApi = createFakeBrowserApi(browser);
  await initOptions({ document: optionsDocument, browserApi });
  return { browserApi, optionsDocument };
}

/**
 * Find the checked radio button in a radio group.
 *
 * @param {Document} optionsDocument - Options page.
 * @param {string} name - Radio group name.
 * @returns {string | undefined} Value of the checked radio, if any.
 */
function checkedValue(optionsDocument, name) {
  return (
    optionsDocument.querySelector(`input[name="${name}"]:checked`)?.getAttribute('value') ??
    undefined
  );
}

/**
 * Get a form input by its name.
 *
 * @param {Document} optionsDocument - Options page.
 * @param {string} name - Input name.
 * @param {string} [value] - Radio value, when the name belongs to a radio group.
 * @returns {HTMLInputElement} Matching input.
 */
function input(optionsDocument, name, value) {
  const selector = value ? `input[name="${name}"][value="${value}"]` : `input[name="${name}"]`;
  return /** @type {HTMLInputElement} */ (optionsDocument.querySelector(selector));
}

describe('options page markup', () => {
  it('loads its script as an ES module and has the static controls', async () => {
    const optionsDocument = await loadExtensionPage('options/options.html');

    const script = optionsDocument.querySelector('script');
    expect(script?.getAttribute('type')).toBe('module');
    expect(script?.getAttribute('src')).toBe('options.js');
    expect(optionsDocument.getElementById('settings-form')).not.toBeNull();
    expect(input(optionsDocument, 'deduplicate').type).toBe('checkbox');
    expect(input(optionsDocument, 'webPagesOnly').type).toBe('checkbox');
    expect(optionsDocument.getElementById('save-status')?.getAttribute('role')).toBe('status');
    expect(optionsDocument.getElementById('shortcut')).not.toBeNull();
  });
});

describe('initOptions', () => {
  beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('renders one labelled, described radio button per format', async () => {
    const { optionsDocument } = await openOptions();

    const radios = [...optionsDocument.querySelectorAll('input[name="format"]')];
    expect(radios.map((radio) => radio.getAttribute('value'))).toEqual(FORMATS.map((f) => f.id));
    for (const format of FORMATS) {
      const label = input(optionsDocument, 'format', format.id).closest('label');
      expect(label?.textContent).toContain(format.label);
      expect(label?.textContent).toContain(format.description);
    }
  });

  it('renders one radio button per tab scope', async () => {
    const { optionsDocument } = await openOptions();

    const labels = [...optionsDocument.querySelectorAll('input[name="scope"]')].map((radio) => [
      radio.getAttribute('value'),
      radio.closest('label')?.textContent?.trim(),
    ]);
    expect(labels).toEqual([
      ['selected', 'Selected tabs'],
      ['window', 'Whole window'],
    ]);
  });

  it('shows the default settings when nothing has been saved', async () => {
    const { optionsDocument } = await openOptions();

    expect(checkedValue(optionsDocument, 'format')).toBe(DEFAULT_SETTINGS.format);
    expect(checkedValue(optionsDocument, 'scope')).toBe(DEFAULT_SETTINGS.scope);
    expect(input(optionsDocument, 'deduplicate').checked).toBe(true);
    expect(input(optionsDocument, 'webPagesOnly').checked).toBe(false);
  });

  it('shows the saved settings', async () => {
    const { optionsDocument } = await openOptions({
      syncData: {
        settings: { format: 'tsv', scope: 'window', deduplicate: false, webPagesOnly: true },
      },
    });

    expect(checkedValue(optionsDocument, 'format')).toBe('tsv');
    expect(checkedValue(optionsDocument, 'scope')).toBe('window');
    expect(input(optionsDocument, 'deduplicate').checked).toBe(false);
    expect(input(optionsDocument, 'webPagesOnly').checked).toBe(true);
  });

  it('saves a radio choice as soon as it changes and confirms it', async () => {
    const { browserApi, optionsDocument } = await openOptions();

    const markdown = input(optionsDocument, 'format', 'markdown');
    markdown.checked = true;
    dispatchChange(markdown);
    await flushPromises();

    expect(browserApi.storage.sync.data.settings).toEqual({
      ...DEFAULT_SETTINGS,
      format: 'markdown',
    });
    expect(optionsDocument.getElementById('save-status')?.textContent).toBe(MESSAGES.settingsSaved);
  });

  it('saves the scope radio group', async () => {
    const { browserApi, optionsDocument } = await openOptions();

    const windowScope = input(optionsDocument, 'scope', 'window');
    windowScope.checked = true;
    dispatchChange(windowScope);
    await flushPromises();

    expect(browserApi.storage.sync.data.settings.scope).toBe('window');
  });

  it.each([
    ['deduplicate', false],
    ['webPagesOnly', true],
  ])('saves the "%s" checkbox as a boolean', async (name, expected) => {
    const { browserApi, optionsDocument } = await openOptions();

    const checkbox = input(optionsDocument, name);
    checkbox.checked = expected;
    dispatchChange(checkbox);
    await flushPromises();

    expect(browserApi.storage.sync.data.settings[name]).toBe(expected);
  });

  it('reports a failed save and restores the controls to the stored values', async () => {
    const { browserApi, optionsDocument } = await openOptions();
    browserApi.storage.sync.set.mockRejectedValue(new Error('QUOTA_BYTES quota exceeded'));

    const json = input(optionsDocument, 'format', 'json');
    json.checked = true;
    dispatchChange(json);
    await flushPromises();

    expect(optionsDocument.getElementById('save-status')?.textContent).toBe(
      MESSAGES.settingsSaveFailed,
    );
    expect(checkedValue(optionsDocument, 'format')).toBe('urls');
    expect(console.warn).toHaveBeenCalledWith(
      'Copy Tab URLs: could not save settings',
      expect.any(Error),
    );
  });

  it('ignores change events from elements that are not settings', async () => {
    const { browserApi, optionsDocument } = await openOptions();
    const form = optionsDocument.getElementById('settings-form');
    const stray = optionsDocument.createElement('input');
    stray.name = 'unrelated';
    form?.append(stray);

    dispatchChange(stray);
    await flushPromises();

    expect(browserApi.storage.sync.set).not.toHaveBeenCalled();
  });

  it('shows the keyboard shortcut that opens the popup', async () => {
    const { optionsDocument } = await openOptions({
      commands: [
        { name: 'something-else', shortcut: 'Ctrl+Q' },
        { name: '_execute_action', shortcut: 'Alt+Shift+C' },
      ],
    });

    expect(optionsDocument.getElementById('shortcut')?.textContent).toBe('Alt+Shift+C');
  });

  it('says when no shortcut is assigned', async () => {
    const { optionsDocument } = await openOptions({
      commands: [{ name: '_execute_action', shortcut: '' }],
    });

    expect(optionsDocument.getElementById('shortcut')?.textContent).toBe(MESSAGES.shortcutNotSet);
  });

  it('treats a missing _execute_action command as unassigned', async () => {
    const { optionsDocument } = await openOptions({ commands: [] });

    expect(optionsDocument.getElementById('shortcut')?.textContent).toBe(MESSAGES.shortcutNotSet);
  });

  it('explains when the browser has no commands API', async () => {
    const { optionsDocument } = await openOptions({ commands: null });

    expect(optionsDocument.getElementById('shortcut')?.textContent).toBe(
      MESSAGES.shortcutUnavailable,
    );
  });

  it('explains when reading commands fails', async () => {
    const optionsDocument = await loadExtensionPage('options/options.html');
    const browserApi = createFakeBrowserApi();
    browserApi.commands.getAll.mockRejectedValue(new Error('not supported'));

    await initOptions({ document: optionsDocument, browserApi });

    expect(optionsDocument.getElementById('shortcut')?.textContent).toBe(
      MESSAGES.shortcutUnavailable,
    );
  });
});
