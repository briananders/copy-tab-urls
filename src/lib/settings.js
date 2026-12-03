/**
 * User settings: defaults, validation, and persistence.
 *
 * Settings live under one key so a future version can migrate them in one
 * place. Every read is normalized, so a corrupt or outdated value can never
 * reach the rest of the extension.
 *
 * @module settings
 */

import { DEFAULT_FORMAT_ID, isFormatId } from './formatters.js';
import { TAB_SCOPES, isTabScope } from './tabs.js';

/**
 * The user's choices.
 *
 * @typedef {object} Settings
 * @property {string} format - One of `FORMAT_IDS`.
 * @property {string} scope - One of `TAB_SCOPES`.
 * @property {boolean} deduplicate - Remove repeated URLs.
 * @property {boolean} webPagesOnly - Skip browser, extension, file, and data URLs.
 */

/**
 * The `storage.StorageArea` members this module calls.
 *
 * @typedef {object} StorageArea
 * @property {(key: string) => Promise<Record<string, unknown>>} get - Read a key.
 * @property {(items: Record<string, unknown>) => Promise<void>} set - Write keys.
 */

/** Storage key holding the settings object. */
export const SETTINGS_STORAGE_KEY = 'settings';

/**
 * Settings used until the user changes them.
 *
 * @type {Readonly<Settings>}
 */
export const DEFAULT_SETTINGS = Object.freeze({
  format: DEFAULT_FORMAT_ID,
  scope: TAB_SCOPES.SELECTED,
  deduplicate: true,
  webPagesOnly: false,
});

/**
 * Check whether a value is a boolean.
 *
 * @param {unknown} value - Value to check.
 * @returns {value is boolean} True for `true` or `false`.
 */
function isBoolean(value) {
  return typeof value === 'boolean';
}

/**
 * Validator for each setting. A setting is only accepted when its validator
 * returns true.
 *
 * @type {Readonly<Record<keyof Settings, (value: unknown) => boolean>>}
 */
const SETTING_VALIDATORS = Object.freeze({
  format: isFormatId,
  scope: isTabScope,
  deduplicate: isBoolean,
  webPagesOnly: isBoolean,
});

/**
 * Check whether a value is a plain object (not null and not an array).
 *
 * @param {unknown} value - Value to check.
 * @returns {value is Record<string, unknown>} True for plain objects.
 */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Copy the valid, known settings from `changes` onto `base`.
 *
 * @param {Settings} base - Settings to start from.
 * @param {unknown} changes - Possibly invalid values to apply.
 * @returns {Settings} New settings object.
 */
function applyValidSettings(base, changes) {
  const result = { ...base };
  if (!isPlainObject(changes)) {
    return result;
  }
  for (const [key, isValid] of Object.entries(SETTING_VALIDATORS)) {
    if (Object.hasOwn(changes, key) && isValid(changes[key])) {
      Object.assign(result, { [key]: changes[key] });
    }
  }
  return result;
}

/**
 * Turn any stored value into complete, valid settings. Invalid values fall
 * back to their defaults and unknown keys are dropped.
 *
 * @param {unknown} rawSettings - Value read from storage.
 * @returns {Settings} A new, mutable settings object.
 */
export function normalizeSettings(rawSettings) {
  return applyValidSettings({ ...DEFAULT_SETTINGS }, rawSettings);
}

/**
 * Choose where settings are stored: `storage.sync` so they follow the user
 * across devices, or `storage.local` where sync is unavailable.
 *
 * @param {Pick<import('./browser-api.js').BrowserApi, 'storage'> | { storage?: undefined }} browserApi -
 *   WebExtension namespace.
 * @returns {StorageArea} Storage area to use.
 * @throws {Error} When the browser exposes neither area.
 */
export function getSettingsStorageArea(browserApi) {
  const storageArea = browserApi.storage?.sync ?? browserApi.storage?.local;
  if (!storageArea) {
    throw new Error('Extension storage is not available');
  }
  return storageArea;
}

/**
 * Read the saved settings. A storage failure is logged and the defaults are
 * returned, so copying keeps working even if settings cannot be read.
 *
 * @param {StorageArea} storageArea - Where settings are stored.
 * @returns {Promise<Settings>} Normalized settings.
 */
export async function loadSettings(storageArea) {
  try {
    const stored = await storageArea.get(SETTINGS_STORAGE_KEY);
    return normalizeSettings(stored[SETTINGS_STORAGE_KEY]);
  } catch (error) {
    console.warn('Copy Tab URLs: could not load settings', error);
    return normalizeSettings(undefined);
  }
}

/**
 * Save some settings, keeping the others. Invalid or unknown values in
 * `changes` are ignored rather than overwriting good ones.
 *
 * @param {StorageArea} storageArea - Where settings are stored.
 * @param {Partial<Settings> | Record<string, unknown>} changes - Settings to change.
 * @returns {Promise<Settings>} The complete settings after saving.
 * @throws {Error} When the storage write fails.
 */
export async function saveSettings(storageArea, changes) {
  const current = await loadSettings(storageArea);
  const updated = applyValidSettings(current, changes);
  await storageArea.set({ [SETTINGS_STORAGE_KEY]: updated });
  return updated;
}
