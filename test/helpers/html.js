import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Absolute path of the extension source directory. */
const SOURCE_DIRECTORY = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src');

/**
 * Parse one of the extension's HTML pages into a standalone Document. Scripts
 * in the page are not executed, so tests can call the page's init function
 * with fakes instead of real browser APIs.
 *
 * @param {string} pathFromSrc - Path relative to `src/`, for example `popup/popup.html`.
 * @returns {Promise<Document>} Parsed document.
 */
export async function loadExtensionPage(pathFromSrc) {
  const html = await readFile(path.join(SOURCE_DIRECTORY, pathFromSrc), 'utf8');
  return new DOMParser().parseFromString(html, 'text/html');
}

/**
 * Dispatch a bubbling `change` event, as a browser does after user input.
 *
 * @param {Element} element - Form control that changed.
 * @returns {void}
 */
export function dispatchChange(element) {
  element.dispatchEvent(new Event('change', { bubbles: true }));
}
