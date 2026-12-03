/**
 * Writing to the clipboard from an extension page.
 *
 * The asynchronous Clipboard API is tried first. If the browser rejects it
 * (Safari without a user gesture, an unfocused document, or a browser
 * without `ClipboardItem` when HTML is needed), the legacy
 * `document.execCommand('copy')` path is used, which extension pages with
 * the `clipboardWrite` permission may call. Both paths preserve HTML.
 *
 * @module clipboard
 */

/**
 * How the payload reached the clipboard.
 *
 * @readonly
 * @enum {string}
 */
export const CLIPBOARD_METHODS = Object.freeze({
  CLIPBOARD_API: 'clipboard-api',
  EXEC_COMMAND: 'exec-command',
});

/**
 * Thrown when no clipboard method succeeded.
 */
export class ClipboardWriteError extends Error {
  /**
   * Create the error.
   *
   * @param {string} message - What went wrong.
   * @param {ErrorOptions} [options] - Standard error options, such as `cause`.
   */
  constructor(message, options) {
    super(message, options);
    this.name = 'ClipboardWriteError';
  }
}

/**
 * The browser globals the clipboard code uses, injectable for tests.
 *
 * @typedef {object} ClipboardEnvironment
 * @property {{ clipboard?: Partial<Pick<Clipboard, 'write' | 'writeText'>> }} [navigator] - Navigator.
 * @property {Pick<Document, 'addEventListener' | 'removeEventListener' | 'execCommand'>} [document] -
 *   Document used for the `execCommand` fallback.
 * @property {new (items: Record<string, Blob>) => ClipboardItem} [ClipboardItem] - Constructor.
 */

/**
 * Result of a successful write.
 *
 * @typedef {object} ClipboardWriteResult
 * @property {string} method - One of {@link CLIPBOARD_METHODS}.
 */

/**
 * Copy using `document.execCommand('copy')`, filling the resulting copy event
 * with the payload. Works without a text selection.
 *
 * @param {import('./formatters.js').ClipboardPayload} payload - Text and optional HTML.
 * @param {NonNullable<ClipboardEnvironment['document']>} targetDocument - Document to copy from.
 * @returns {void}
 * @throws {ClipboardWriteError} When the browser refuses the copy command.
 */
export function copyWithExecCommand(payload, targetDocument) {
  /**
   * Put the payload on the clipboard instead of the (empty) selection.
   *
   * @param {ClipboardEvent} event - The copy event.
   * @returns {void}
   */
  const fillClipboard = (event) => {
    event.clipboardData?.setData('text/plain', payload.text);
    if (payload.html !== undefined) {
      event.clipboardData?.setData('text/html', payload.html);
    }
    event.preventDefault();
  };

  targetDocument.addEventListener('copy', fillClipboard);
  try {
    if (!targetDocument.execCommand('copy')) {
      throw new ClipboardWriteError('The copy command was refused');
    }
  } finally {
    targetDocument.removeEventListener('copy', fillClipboard);
  }
}

/**
 * Write with the asynchronous Clipboard API, if this payload can be written
 * that way in this browser.
 *
 * @param {import('./formatters.js').ClipboardPayload} payload - Text and optional HTML.
 * @param {ClipboardEnvironment} environment - Browser globals.
 * @returns {Promise<boolean>} False when the API is unavailable for this payload.
 * @throws {unknown} Whatever the browser rejects with.
 */
async function copyWithClipboardApi(payload, environment) {
  const clipboard = environment.navigator?.clipboard;
  if (payload.html !== undefined) {
    if (!clipboard?.write || !environment.ClipboardItem) {
      return false;
    }
    const item = new environment.ClipboardItem({
      'text/plain': new Blob([payload.text], { type: 'text/plain' }),
      'text/html': new Blob([payload.html], { type: 'text/html' }),
    });
    await clipboard.write([item]);
    return true;
  }
  if (!clipboard?.writeText) {
    return false;
  }
  await clipboard.writeText(payload.text);
  return true;
}

/**
 * Read the clipboard-related globals of the current page.
 *
 * @returns {ClipboardEnvironment} The real browser globals.
 */
function getDefaultEnvironment() {
  return {
    navigator: globalThis.navigator,
    document: globalThis.document,
    ClipboardItem: globalThis.ClipboardItem,
  };
}

/**
 * Write text, and HTML when present, to the clipboard.
 *
 * @param {import('./formatters.js').ClipboardPayload} payload - What to write.
 * @param {ClipboardEnvironment} [environment] - Browser globals; defaults to the real ones.
 * @returns {Promise<ClipboardWriteResult>} Which method succeeded.
 * @throws {ClipboardWriteError} When every method failed. `cause` holds the first failure.
 */
export async function writeToClipboard(payload, environment = getDefaultEnvironment()) {
  /** @type {unknown} */
  let firstFailure;
  try {
    if (await copyWithClipboardApi(payload, environment)) {
      return { method: CLIPBOARD_METHODS.CLIPBOARD_API };
    }
  } catch (error) {
    firstFailure = error;
  }

  try {
    if (!environment.document) {
      throw new ClipboardWriteError('No document is available for the copy command');
    }
    copyWithExecCommand(payload, environment.document);
    return { method: CLIPBOARD_METHODS.EXEC_COMMAND };
  } catch (error) {
    throw new ClipboardWriteError('The browser blocked writing to the clipboard', {
      cause: firstFailure ?? error,
    });
  }
}
