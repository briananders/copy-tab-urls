import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CLIPBOARD_METHODS,
  ClipboardWriteError,
  copyWithExecCommand,
  writeToClipboard,
} from '../../src/lib/clipboard.js';

/**
 * Fake of the browser's `ClipboardItem` that records the data it was given.
 */
class FakeClipboardItem {
  /**
   * Record the MIME-type-to-Blob map.
   *
   * @param {Record<string, Blob>} items - Data keyed by MIME type.
   */
  constructor(items) {
    this.items = items;
  }
}

/**
 * Create a fake `document` whose `execCommand('copy')` dispatches a fake copy
 * event to the registered listeners, mimicking what browsers do.
 *
 * @param {object} [options] - Fake behaviour.
 * @param {boolean} [options.execCommandResult] - Value `execCommand` returns.
 * @returns {object} Fake document exposing the captured clipboard data.
 */
function createFakeDocument({ execCommandResult = true } = {}) {
  const listeners = new Set();
  const fakeDocument = {
    clipboardData: {},
    preventDefaultCalls: 0,
    listeners,
    addEventListener: vi.fn((type, listener) => {
      if (type === 'copy') listeners.add(listener);
    }),
    removeEventListener: vi.fn((type, listener) => {
      if (type === 'copy') listeners.delete(listener);
    }),
    execCommand: vi.fn((command) => {
      if (command !== 'copy') return false;
      const event = {
        clipboardData: {
          setData: (type, value) => {
            fakeDocument.clipboardData[type] = value;
          },
        },
        preventDefault: () => {
          fakeDocument.preventDefaultCalls += 1;
        },
      };
      for (const listener of listeners) listener(event);
      return execCommandResult;
    }),
  };
  return fakeDocument;
}

/**
 * Read every Blob in a fake ClipboardItem back into strings.
 *
 * @param {FakeClipboardItem} item - Item passed to `clipboard.write`.
 * @returns {Promise<Record<string, string>>} Text keyed by MIME type.
 */
async function readClipboardItem(item) {
  const entries = await Promise.all(
    Object.entries(item.items).map(async ([type, blob]) => [type, await blob.text()]),
  );
  return Object.fromEntries(entries);
}

describe('CLIPBOARD_METHODS', () => {
  it('names the two ways the extension can write to the clipboard', () => {
    expect(CLIPBOARD_METHODS).toEqual({
      CLIPBOARD_API: 'clipboard-api',
      EXEC_COMMAND: 'exec-command',
    });
  });
});

describe('ClipboardWriteError', () => {
  it('is an Error with a recognisable name and an optional cause', () => {
    const cause = new Error('NotAllowedError');
    const error = new ClipboardWriteError('Could not copy', { cause });

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('ClipboardWriteError');
    expect(error.message).toBe('Could not copy');
    expect(error.cause).toBe(cause);
  });
});

describe('copyWithExecCommand', () => {
  it('fills the copy event with plain text and HTML, then removes its listener', () => {
    const fakeDocument = createFakeDocument();

    copyWithExecCommand({ text: 'plain', html: '<b>rich</b>' }, fakeDocument);

    expect(fakeDocument.execCommand).toHaveBeenCalledWith('copy');
    expect(fakeDocument.clipboardData).toEqual({
      'text/plain': 'plain',
      'text/html': '<b>rich</b>',
    });
    expect(fakeDocument.preventDefaultCalls).toBe(1);
    expect(fakeDocument.listeners.size).toBe(0);
  });

  it('writes only text/plain when the payload has no HTML', () => {
    const fakeDocument = createFakeDocument();

    copyWithExecCommand({ text: 'https://example.com/' }, fakeDocument);

    expect(fakeDocument.clipboardData).toEqual({ 'text/plain': 'https://example.com/' });
  });

  it('throws ClipboardWriteError and still removes its listener when the browser refuses', () => {
    const fakeDocument = createFakeDocument({ execCommandResult: false });

    expect(() => copyWithExecCommand({ text: 'x' }, fakeDocument)).toThrow(ClipboardWriteError);
    expect(fakeDocument.listeners.size).toBe(0);
  });

  it('removes its listener even when execCommand itself throws', () => {
    const fakeDocument = createFakeDocument();
    fakeDocument.execCommand.mockImplementation(() => {
      throw new Error('SecurityError');
    });

    expect(() => copyWithExecCommand({ text: 'x' }, fakeDocument)).toThrow('SecurityError');
    expect(fakeDocument.listeners.size).toBe(0);
  });
});

describe('writeToClipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('writes plain text with navigator.clipboard.writeText', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const fakeDocument = createFakeDocument();

    const result = await writeToClipboard(
      { text: 'https://www.starwars.com/' },
      { navigator: { clipboard: { writeText } }, document: fakeDocument },
    );

    expect(result).toEqual({ method: 'clipboard-api' });
    expect(writeText).toHaveBeenCalledWith('https://www.starwars.com/');
    expect(fakeDocument.execCommand).not.toHaveBeenCalled();
  });

  it('writes HTML and plain text together with navigator.clipboard.write', async () => {
    const write = vi.fn().mockResolvedValue(undefined);

    const result = await writeToClipboard(
      {
        text: 'Star Wars\nhttps://www.starwars.com/',
        html: '<a href="https://www.starwars.com/">Star Wars</a>',
      },
      { navigator: { clipboard: { write } }, ClipboardItem: FakeClipboardItem },
    );

    expect(result).toEqual({ method: 'clipboard-api' });
    expect(write).toHaveBeenCalledTimes(1);
    const [items] = write.mock.calls[0];
    expect(items).toHaveLength(1);
    await expect(readClipboardItem(items[0])).resolves.toEqual({
      'text/plain': 'Star Wars\nhttps://www.starwars.com/',
      'text/html': '<a href="https://www.starwars.com/">Star Wars</a>',
    });
    expect(items[0].items['text/html'].type).toBe('text/html');
    expect(items[0].items['text/plain'].type).toBe('text/plain');
  });

  it('falls back to execCommand when writeText is rejected', async () => {
    const writeText = vi
      .fn()
      .mockRejectedValue(new DOMException('Document is not focused', 'NotAllowedError'));
    const fakeDocument = createFakeDocument();

    const result = await writeToClipboard(
      { text: 'https://www.nin.com/' },
      { navigator: { clipboard: { writeText } }, document: fakeDocument },
    );

    expect(result).toEqual({ method: 'exec-command' });
    expect(fakeDocument.clipboardData).toEqual({ 'text/plain': 'https://www.nin.com/' });
  });

  it('falls back to execCommand, keeping the HTML, when clipboard.write is rejected', async () => {
    const write = vi.fn().mockRejectedValue(new Error('NotAllowedError'));
    const fakeDocument = createFakeDocument();

    const result = await writeToClipboard(
      { text: 'plain', html: '<i>rich</i>' },
      {
        navigator: { clipboard: { write } },
        ClipboardItem: FakeClipboardItem,
        document: fakeDocument,
      },
    );

    expect(result).toEqual({ method: 'exec-command' });
    expect(fakeDocument.clipboardData).toEqual({
      'text/plain': 'plain',
      'text/html': '<i>rich</i>',
    });
  });

  it('uses execCommand for HTML when ClipboardItem is unsupported, rather than dropping the HTML', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const fakeDocument = createFakeDocument();

    const result = await writeToClipboard(
      { text: 'plain', html: '<i>rich</i>' },
      { navigator: { clipboard: { writeText } }, document: fakeDocument },
    );

    expect(result).toEqual({ method: 'exec-command' });
    expect(writeText).not.toHaveBeenCalled();
    expect(fakeDocument.clipboardData).toEqual({
      'text/plain': 'plain',
      'text/html': '<i>rich</i>',
    });
  });

  it('uses execCommand when navigator.clipboard does not exist', async () => {
    const fakeDocument = createFakeDocument();

    const result = await writeToClipboard(
      { text: 'plain' },
      { navigator: {}, document: fakeDocument },
    );

    expect(result).toEqual({ method: 'exec-command' });
  });

  it('throws ClipboardWriteError carrying the original failure when every method fails', async () => {
    const apiFailure = new Error('NotAllowedError');
    const writeText = vi.fn().mockRejectedValue(apiFailure);
    const fakeDocument = createFakeDocument({ execCommandResult: false });

    const failure = writeToClipboard(
      { text: 'plain' },
      { navigator: { clipboard: { writeText } }, document: fakeDocument },
    );

    await expect(failure).rejects.toBeInstanceOf(ClipboardWriteError);
    await expect(failure).rejects.toMatchObject({
      message: 'The browser blocked writing to the clipboard',
      cause: apiFailure,
    });
  });

  it('throws ClipboardWriteError when there is no clipboard API and no document', async () => {
    await expect(writeToClipboard({ text: 'plain' }, { navigator: {} })).rejects.toThrow(
      ClipboardWriteError,
    );
  });

  it('uses the global navigator, document, and ClipboardItem by default', async () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { write } });
    vi.stubGlobal('ClipboardItem', FakeClipboardItem);
    vi.stubGlobal('document', createFakeDocument());

    await expect(writeToClipboard({ text: 'plain', html: '<b>rich</b>' })).resolves.toEqual({
      method: 'clipboard-api',
    });
    expect(write).toHaveBeenCalledTimes(1);
  });
});
