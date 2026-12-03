import { describe, expect, it } from 'vitest';
import { prepareCopy } from '../../src/lib/prepare-copy.js';
import { DEFAULT_SETTINGS } from '../../src/lib/settings.js';
import { createFakeTabsApi, createTab } from '../helpers/fake-browser.js';

/** Five selected tabs (one duplicate, one browser page) plus one unselected tab. */
const TABS = [
  createTab({
    index: 0,
    highlighted: true,
    title: 'Coheed and Cambria',
    url: 'https://www.coheedandcambria.com/',
  }),
  createTab({ index: 1, highlighted: true, title: 'Extensions', url: 'chrome://extensions/' }),
  createTab({
    index: 2,
    highlighted: false,
    title: 'Not selected',
    url: 'https://unselected.example/',
  }),
  createTab({
    index: 3,
    highlighted: true,
    title: 'The Mars Volta',
    url: 'https://www.themarsvolta.com/',
  }),
  createTab({
    index: 4,
    highlighted: true,
    title: 'Coheed (again)',
    url: 'https://www.coheedandcambria.com/',
  }),
  createTab({ index: 5, highlighted: true, title: '', url: '', pendingUrl: '' }),
];

describe('prepareCopy', () => {
  it('collects, filters, and formats the selected tabs using the default settings', async () => {
    const tabsApi = createFakeTabsApi(TABS);

    await expect(prepareCopy({ tabsApi, settings: DEFAULT_SETTINGS })).resolves.toEqual({
      payload: {
        text: [
          'https://www.coheedandcambria.com/',
          'chrome://extensions/',
          'https://www.themarsvolta.com/',
        ].join('\n'),
      },
      linkCount: 3,
      tabCount: 4,
      duplicatesRemoved: 1,
      nonWebPagesRemoved: 0,
      settings: DEFAULT_SETTINGS,
    });
    expect(tabsApi.query).toHaveBeenCalledWith({ currentWindow: true, highlighted: true });
  });

  it('honours the format, scope, and filter settings', async () => {
    const settings = {
      format: 'markdown',
      scope: 'window',
      deduplicate: false,
      webPagesOnly: true,
    };

    const prepared = await prepareCopy({ tabsApi: createFakeTabsApi(TABS), settings });

    expect(prepared).toEqual({
      payload: {
        text: [
          '- [Coheed and Cambria](https://www.coheedandcambria.com/)',
          '- [Not selected](https://unselected.example/)',
          '- [The Mars Volta](https://www.themarsvolta.com/)',
          '- [Coheed (again)](https://www.coheedandcambria.com/)',
        ].join('\n'),
      },
      linkCount: 4,
      tabCount: 5,
      duplicatesRemoved: 0,
      nonWebPagesRemoved: 1,
      settings,
    });
  });

  it('includes HTML in the payload for the rich text format', async () => {
    const settings = { ...DEFAULT_SETTINGS, format: 'richText', webPagesOnly: true };

    const prepared = await prepareCopy({ tabsApi: createFakeTabsApi(TABS), settings });

    expect(prepared.payload).toEqual({
      text: [
        'Coheed and Cambria',
        'https://www.coheedandcambria.com/',
        '',
        'The Mars Volta',
        'https://www.themarsvolta.com/',
      ].join('\n'),
      html: [
        '<ul>',
        '  <li><a href="https://www.coheedandcambria.com/">Coheed and Cambria</a></li>',
        '  <li><a href="https://www.themarsvolta.com/">The Mars Volta</a></li>',
        '</ul>',
      ].join('\n'),
    });
  });

  it('reports zero links and an empty payload when every tab is filtered out', async () => {
    const tabsApi = createFakeTabsApi([
      createTab({ index: 0, highlighted: true, url: 'chrome://newtab/' }),
      createTab({ index: 1, highlighted: true, url: 'about:blank' }),
    ]);
    const settings = { ...DEFAULT_SETTINGS, webPagesOnly: true };

    await expect(prepareCopy({ tabsApi, settings })).resolves.toEqual({
      payload: { text: '' },
      linkCount: 0,
      tabCount: 2,
      duplicatesRemoved: 0,
      nonWebPagesRemoved: 2,
      settings,
    });
  });

  it('propagates a failure from the tabs API', async () => {
    const tabsApi = { query: async () => Promise.reject(new Error('No current window')) };

    await expect(prepareCopy({ tabsApi, settings: DEFAULT_SETTINGS })).rejects.toThrow(
      'No current window',
    );
  });
});
