/**
 * Options page behaviour. Every control saves as soon as it changes.
 *
 * @module options-view
 */

import { requireElement } from '../lib/dom.js';
import { FORMATS } from '../lib/formatters.js';
import { MESSAGES } from '../lib/messages.js';
import { getSettingsStorageArea, loadSettings, saveSettings } from '../lib/settings.js';
import { TAB_SCOPE_OPTIONS } from '../lib/tabs.js';

/** Name of the command that opens the action popup. */
const OPEN_POPUP_COMMAND = '_execute_action';

/** Settings edited with checkboxes; the input `name` matches the setting key. */
const CHECKBOX_SETTINGS = Object.freeze(['deduplicate', 'webPagesOnly']);

/** Settings edited with radio groups; the input `name` matches the setting key. */
const RADIO_SETTINGS = Object.freeze(['format', 'scope']);

/**
 * Dependencies of the options page.
 *
 * @typedef {object} OptionsDependencies
 * @property {Document} document - Options document.
 * @property {import('../lib/browser-api.js').BrowserApi} browserApi - WebExtension namespace.
 */

/**
 * Build one radio button with a label and optional description.
 *
 * @param {Document} ownerDocument - Document to create elements in.
 * @param {string} name - Radio group name, equal to the setting key.
 * @param {{ id: string, label: string, description?: string }} choice - The option.
 * @returns {HTMLLabelElement} Label wrapping the radio button.
 */
function createRadioChoice(ownerDocument, name, choice) {
  const label = ownerDocument.createElement('label');
  label.className = 'choice';

  const radio = ownerDocument.createElement('input');
  radio.type = 'radio';
  radio.name = name;
  radio.value = choice.id;

  const text = ownerDocument.createElement('span');
  text.className = 'choice__text';
  const title = ownerDocument.createElement('span');
  title.className = 'choice__label';
  title.textContent = choice.label;
  text.append(title);

  if (choice.description) {
    const description = ownerDocument.createElement('span');
    description.className = 'choice__description';
    description.textContent = choice.description;
    text.append(description);
  }

  label.append(radio, text);
  return label;
}

/**
 * Fill a container with a radio group.
 *
 * @param {HTMLElement} container - Element to fill.
 * @param {string} name - Radio group name, equal to the setting key.
 * @param {ReadonlyArray<{ id: string, label: string, description?: string }>} choices - Options.
 * @returns {void}
 */
function renderRadioGroup(container, name, choices) {
  container.replaceChildren(
    ...choices.map((choice) => createRadioChoice(container.ownerDocument, name, choice)),
  );
}

/**
 * Make the form controls reflect the given settings.
 *
 * @param {HTMLFormElement} form - Settings form.
 * @param {import('../lib/settings.js').Settings} settings - Settings to show.
 * @returns {void}
 */
function showSettings(form, settings) {
  for (const name of RADIO_SETTINGS) {
    for (const radio of form.querySelectorAll(`input[type="radio"][name="${name}"]`)) {
      const input = /** @type {HTMLInputElement} */ (radio);
      input.checked = input.value === settings[/** @type {'format' | 'scope'} */ (name)];
    }
  }
  for (const name of CHECKBOX_SETTINGS) {
    const checkbox = /** @type {HTMLInputElement} */ (
      requireElement(form, `input[name="${name}"]`)
    );
    checkbox.checked = settings[/** @type {'deduplicate' | 'webPagesOnly'} */ (name)];
  }
}

/**
 * Turn a change event from a form control into a settings change.
 *
 * @param {EventTarget | null} target - Element that changed.
 * @returns {Record<string, string | boolean> | null} The change, or `null` for unrelated elements.
 */
function toSettingsChange(target) {
  const input = /** @type {HTMLInputElement | null} */ (target);
  if (input && input.type === 'checkbox' && CHECKBOX_SETTINGS.includes(input.name)) {
    return { [input.name]: input.checked };
  }
  if (input && input.type === 'radio' && RADIO_SETTINGS.includes(input.name)) {
    return { [input.name]: input.value };
  }
  return null;
}

/**
 * Read the shortcut that opens the popup.
 *
 * @param {import('../lib/browser-api.js').BrowserApi} browserApi - WebExtension namespace.
 * @returns {Promise<string>} The shortcut, or a message explaining why there is none.
 */
async function describeShortcut(browserApi) {
  if (!browserApi.commands?.getAll) {
    return MESSAGES.shortcutUnavailable;
  }
  try {
    const commands = await browserApi.commands.getAll();
    const openPopup = commands.find((command) => command.name === OPEN_POPUP_COMMAND);
    return openPopup?.shortcut || MESSAGES.shortcutNotSet;
  } catch (error) {
    console.warn('Copy Tab URLs: could not read keyboard shortcuts', error);
    return MESSAGES.shortcutUnavailable;
  }
}

/**
 * Build the options page and keep it in sync with storage.
 *
 * @param {OptionsDependencies} dependencies - Document and browser API.
 * @returns {Promise<void>} Resolves once the page shows the saved settings.
 */
export async function initOptions({ document: optionsDocument, browserApi }) {
  const view = optionsDocument.defaultView ?? globalThis;
  const form = requireElement(optionsDocument, '#settings-form', view.HTMLFormElement);
  const saveStatus = requireElement(optionsDocument, '#save-status');
  const shortcut = requireElement(optionsDocument, '#shortcut');
  const storageArea = getSettingsStorageArea(browserApi);

  renderRadioGroup(requireElement(optionsDocument, '#format-options'), 'format', FORMATS);
  renderRadioGroup(requireElement(optionsDocument, '#scope-options'), 'scope', TAB_SCOPE_OPTIONS);

  let settings = await loadSettings(storageArea);
  showSettings(form, settings);

  /**
   * Save the setting behind a changed control, report the result, and
   * re-render so the form always shows what is actually stored.
   *
   * @param {Event} event - `change` event bubbled up to the form.
   * @returns {Promise<void>}
   */
  async function saveChangedSetting(event) {
    const change = toSettingsChange(event.target);
    if (!change) {
      return;
    }
    try {
      settings = await saveSettings(storageArea, change);
      saveStatus.textContent = MESSAGES.settingsSaved;
    } catch (error) {
      console.warn('Copy Tab URLs: could not save settings', error);
      saveStatus.textContent = MESSAGES.settingsSaveFailed;
    }
    showSettings(form, settings);
  }

  form.addEventListener('change', saveChangedSetting);

  shortcut.textContent = await describeShortcut(browserApi);
}
