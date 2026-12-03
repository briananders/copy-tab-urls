import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBrowserApi } from '../../src/lib/browser-api.js';

describe('getBrowserApi', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns the promise-based `browser` namespace used by Firefox and Safari', () => {
    const browserNamespace = { runtime: { id: 'firefox-id' } };

    expect(getBrowserApi({ browser: browserNamespace })).toBe(browserNamespace);
  });

  it('falls back to the `chrome` namespace when `browser` is not defined', () => {
    const chromeNamespace = { runtime: { id: 'chrome-id' } };

    expect(getBrowserApi({ chrome: chromeNamespace })).toBe(chromeNamespace);
  });

  it('prefers `browser` over `chrome` when a browser defines both', () => {
    const browserNamespace = { runtime: { id: 'both-browser' } };
    const chromeNamespace = { runtime: { id: 'both-chrome' } };

    expect(getBrowserApi({ browser: browserNamespace, chrome: chromeNamespace })).toBe(
      browserNamespace,
    );
  });

  it('skips a namespace without `runtime`, which is what ordinary web pages see', () => {
    const webPageChrome = { loadTimes: () => ({}) };
    const chromeNamespace = { runtime: { id: 'chrome-id' } };

    expect(getBrowserApi({ browser: webPageChrome, chrome: chromeNamespace })).toBe(
      chromeNamespace,
    );
  });

  it('throws a descriptive error outside an extension context', () => {
    expect(() => getBrowserApi({ chrome: { loadTimes: () => ({}) } })).toThrow(
      /WebExtension API is not available/,
    );
    expect(() => getBrowserApi({})).toThrow(/WebExtension API is not available/);
  });

  it('reads from globalThis by default', () => {
    const chromeNamespace = { runtime: { id: 'global-chrome' } };
    vi.stubGlobal('browser', undefined);
    vi.stubGlobal('chrome', chromeNamespace);

    expect(getBrowserApi()).toBe(chromeNamespace);
  });
});
