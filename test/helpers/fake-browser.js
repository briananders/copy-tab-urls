import { vi } from 'vitest';

/** Window id that the fake tabs API treats as the "current" window. */
export const CURRENT_WINDOW_ID = 1;

/** Window id for a second, unfocused window. */
export const OTHER_WINDOW_ID = 2;

/**
 * Build a tab object shaped like the WebExtension `tabs.Tab` type.
 *
 * @param {Partial<import('../../src/lib/tabs.js').BrowserTab>} overrides - Fields to set on the tab.
 * @returns {import('../../src/lib/tabs.js').BrowserTab} A complete fake tab.
 */
export function createTab(overrides = {}) {
  return {
    id: 100,
    index: 0,
    windowId: CURRENT_WINDOW_ID,
    title: 'Untitled',
    url: 'https://example.com/',
    highlighted: false,
    active: false,
    hidden: false,
    ...overrides,
  };
}

/**
 * Decide whether a fake tab satisfies a `tabs.query()` filter. Only the
 * filter keys this extension uses are supported, so an unexpected key fails
 * loudly instead of silently matching everything.
 *
 * @param {import('../../src/lib/tabs.js').BrowserTab} tab - Tab to test.
 * @param {Record<string, unknown>} queryInfo - Filter passed to `tabs.query()`.
 * @returns {boolean} True when the tab matches every filter key.
 */
function tabMatchesQuery(tab, queryInfo) {
  return Object.entries(queryInfo).every(([key, expected]) => {
    switch (key) {
      case 'currentWindow':
        return (tab.windowId === CURRENT_WINDOW_ID) === expected;
      case 'highlighted':
        return tab.highlighted === expected;
      default:
        throw new Error(`Fake tabs.query() does not support the "${key}" filter`);
    }
  });
}

/**
 * Create a fake `tabs` API whose `query()` applies the supported filters and
 * returns matches in the order they were supplied (deliberately not sorted,
 * so callers must not rely on the browser's ordering).
 *
 * @param {import('../../src/lib/tabs.js').BrowserTab[]} tabs - Every tab in every window.
 * @returns {{ query: import('vitest').Mock }} Fake tabs namespace.
 */
export function createFakeTabsApi(tabs) {
  return {
    query: vi.fn(async (queryInfo) => tabs.filter((tab) => tabMatchesQuery(tab, queryInfo))),
  };
}

/**
 * Create an in-memory fake of a `storage.StorageArea`.
 *
 * @param {Record<string, unknown>} [initialData] - Values present before the test starts.
 * @returns {{ data: Record<string, unknown>, get: import('vitest').Mock, set: import('vitest').Mock }}
 *   Fake storage area whose `data` property exposes the stored values.
 */
export function createFakeStorageArea(initialData = {}) {
  const data = structuredClone(initialData);
  return {
    data,
    get: vi.fn(async (key) => (key in data ? { [key]: structuredClone(data[key]) } : {})),
    set: vi.fn(async (items) => {
      Object.assign(data, structuredClone(items));
    }),
  };
}

/**
 * Create a fake WebExtension API namespace with the members this extension uses.
 *
 * @param {object} [options] - Fake configuration.
 * @param {import('../../src/lib/tabs.js').BrowserTab[]} [options.tabs] - Tabs visible to `tabs.query()`.
 * @param {Record<string, unknown>} [options.syncData] - Initial `storage.sync` contents.
 * @param {Array<{ name?: string, shortcut?: string }> | null} [options.commands] -
 *   Commands returned by `commands.getAll()`; `null` removes the commands API.
 * @returns {object} Fake browser API.
 */
export function createFakeBrowserApi({ tabs = [], syncData = {}, commands = [] } = {}) {
  const api = {
    tabs: createFakeTabsApi(tabs),
    storage: { sync: createFakeStorageArea(syncData), local: createFakeStorageArea() },
    runtime: { id: 'fake-extension-id', openOptionsPage: vi.fn(async () => undefined) },
  };
  if (commands !== null) {
    api.commands = { getAll: vi.fn(async () => commands) };
  }
  return api;
}

/**
 * Wait until every pending promise callback has run. Useful after dispatching
 * DOM events whose handlers are async.
 *
 * @returns {Promise<void>} Resolves on the next macrotask.
 */
export function flushPromises() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}
