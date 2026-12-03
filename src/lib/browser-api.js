/**
 * Cross-browser access to the WebExtension API.
 *
 * Firefox and Safari expose a promise-based `browser` namespace. Chrome and
 * Edge expose `chrome`, which also returns promises under Manifest V3, and
 * recent Chrome versions alias it as `browser`. Every module in this project
 * receives the namespace as an argument instead of reading a global, so tests
 * can pass a fake.
 *
 * @module browser-api
 */

/**
 * The subset of the WebExtension API this extension uses.
 *
 * @typedef {object} BrowserApi
 * @property {import('./tabs.js').TabsApi} tabs - Tab querying.
 * @property {{ sync?: import('./settings.js').StorageArea, local?: import('./settings.js').StorageArea }} storage -
 *   Settings persistence.
 * @property {{ id?: string, openOptionsPage: () => Promise<void> }} runtime - Extension runtime.
 * @property {{ getAll: () => Promise<Array<{ name?: string, shortcut?: string }>> }} [commands] -
 *   Keyboard shortcuts. Missing in browsers that do not support them.
 */

/**
 * Return the WebExtension API namespace for the running browser.
 *
 * @param {Record<string, any>} [globalScope] - Object to search; defaults to `globalThis`.
 * @returns {BrowserApi} The `browser` namespace when available, otherwise `chrome`.
 * @throws {Error} When called outside an extension page, where neither namespace has `runtime`.
 */
export function getBrowserApi(globalScope = globalThis) {
  for (const candidate of [globalScope.browser, globalScope.chrome]) {
    if (candidate?.runtime) {
      return candidate;
    }
  }
  throw new Error('The WebExtension API is not available. Is this running in an extension page?');
}
