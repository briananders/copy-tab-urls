import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  SETTINGS_STORAGE_KEY,
  getSettingsStorageArea,
  loadSettings,
  normalizeSettings,
  saveSettings,
} from '../../src/lib/settings.js';
import { createFakeStorageArea } from '../helpers/fake-browser.js';

describe('DEFAULT_SETTINGS', () => {
  it('copies selected tabs as a plain URL list, without duplicates, including every page', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      format: 'urls',
      scope: 'selected',
      deduplicate: true,
      webPagesOnly: false,
    });
    expect(Object.isFrozen(DEFAULT_SETTINGS)).toBe(true);
  });

  it('is stored under a single namespaced key', () => {
    expect(SETTINGS_STORAGE_KEY).toBe('settings');
  });
});

describe('normalizeSettings', () => {
  it.each([undefined, null, 'markdown', 7, ['markdown']])(
    'returns a fresh copy of the defaults for %j',
    (raw) => {
      const settings = normalizeSettings(raw);

      expect(settings).toEqual(DEFAULT_SETTINGS);
      expect(settings).not.toBe(DEFAULT_SETTINGS);
      expect(Object.isFrozen(settings)).toBe(false);
    },
  );

  it('keeps every valid stored value', () => {
    const stored = { format: 'markdown', scope: 'window', deduplicate: false, webPagesOnly: true };

    expect(normalizeSettings(stored)).toEqual(stored);
  });

  it('replaces each invalid value with its default and keeps the valid ones', () => {
    expect(
      normalizeSettings({ format: 'csv', scope: 'window', deduplicate: 'yes', webPagesOnly: true }),
    ).toEqual({ format: 'urls', scope: 'window', deduplicate: true, webPagesOnly: true });
  });

  it('drops keys this version does not know about', () => {
    expect(normalizeSettings({ format: 'json', retiredOption: true })).toEqual({
      ...DEFAULT_SETTINGS,
      format: 'json',
    });
  });
});

describe('getSettingsStorageArea', () => {
  it('prefers storage.sync so settings follow the user between devices', () => {
    const sync = createFakeStorageArea();
    const local = createFakeStorageArea();

    expect(getSettingsStorageArea({ storage: { sync, local } })).toBe(sync);
  });

  it('falls back to storage.local when sync storage is unavailable', () => {
    const local = createFakeStorageArea();

    expect(getSettingsStorageArea({ storage: { local } })).toBe(local);
  });

  it('throws when the browser exposes no storage at all', () => {
    expect(() => getSettingsStorageArea({ storage: {} })).toThrow(/storage is not available/);
    expect(() => getSettingsStorageArea({})).toThrow(/storage is not available/);
  });
});

describe('loadSettings', () => {
  it('returns the defaults when nothing has been saved yet', async () => {
    const storageArea = createFakeStorageArea();

    await expect(loadSettings(storageArea)).resolves.toEqual(DEFAULT_SETTINGS);
    expect(storageArea.get).toHaveBeenCalledWith('settings');
  });

  it('returns the saved settings, normalized', async () => {
    const storageArea = createFakeStorageArea({
      settings: { format: 'richText', scope: 'bogus', deduplicate: false },
    });

    await expect(loadSettings(storageArea)).resolves.toEqual({
      format: 'richText',
      scope: 'selected',
      deduplicate: false,
      webPagesOnly: false,
    });
  });

  it('falls back to the defaults and warns when storage fails, so copying still works', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failure = new Error('storage.sync is disabled');
    const storageArea = { get: vi.fn().mockRejectedValue(failure), set: vi.fn() };

    await expect(loadSettings(storageArea)).resolves.toEqual(DEFAULT_SETTINGS);
    expect(warn).toHaveBeenCalledWith('Copy Tab URLs: could not load settings', failure);
  });
});

describe('saveSettings', () => {
  it('merges the changes into the saved settings and returns the result', async () => {
    const storageArea = createFakeStorageArea({
      settings: { format: 'markdown', scope: 'window', deduplicate: false, webPagesOnly: true },
    });

    const saved = await saveSettings(storageArea, { format: 'tsv' });

    const expected = { format: 'tsv', scope: 'window', deduplicate: false, webPagesOnly: true };
    expect(saved).toEqual(expected);
    expect(storageArea.set).toHaveBeenCalledWith({ settings: expected });
    expect(storageArea.data.settings).toEqual(expected);
  });

  it('starts from the defaults when nothing has been saved yet', async () => {
    const storageArea = createFakeStorageArea();

    await expect(saveSettings(storageArea, { webPagesOnly: true })).resolves.toEqual({
      ...DEFAULT_SETTINGS,
      webPagesOnly: true,
    });
  });

  it('ignores invalid and unknown changes instead of overwriting good values', async () => {
    const storageArea = createFakeStorageArea({ settings: { format: 'markdown' } });

    const saved = await saveSettings(storageArea, {
      format: 'csv',
      deduplicate: 'no',
      somethingElse: 1,
    });

    expect(saved).toEqual({ ...DEFAULT_SETTINGS, format: 'markdown' });
  });

  it('propagates a storage write failure so the caller can report it', async () => {
    const storageArea = createFakeStorageArea();
    storageArea.set.mockRejectedValue(new Error('QUOTA_BYTES_PER_ITEM quota exceeded'));

    await expect(saveSettings(storageArea, { format: 'json' })).rejects.toThrow(/quota exceeded/);
  });
});
