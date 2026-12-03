import { describe, expect, it } from 'vitest';
import {
  TAB_SCOPES,
  TAB_SCOPE_OPTIONS,
  buildTabQuery,
  collectTabLinks,
  isTabScope,
  queryTabs,
  toTabLink,
} from '../../src/lib/tabs.js';
import { OTHER_WINDOW_ID, createFakeTabsApi, createTab } from '../helpers/fake-browser.js';

describe('TAB_SCOPES and TAB_SCOPE_OPTIONS', () => {
  it('defines the two supported scopes', () => {
    expect(TAB_SCOPES).toEqual({ SELECTED: 'selected', WINDOW: 'window' });
    expect(Object.isFrozen(TAB_SCOPES)).toBe(true);
  });

  it('labels every scope for display in the popup and options page', () => {
    expect(TAB_SCOPE_OPTIONS).toEqual([
      { id: 'selected', label: 'Selected tabs' },
      { id: 'window', label: 'Whole window' },
    ]);
    expect(Object.isFrozen(TAB_SCOPE_OPTIONS)).toBe(true);
  });
});

describe('isTabScope', () => {
  it.each(['selected', 'window'])('accepts "%s"', (scope) => {
    expect(isTabScope(scope)).toBe(true);
  });

  it.each(['all', 'SELECTED', '', null, undefined, 1])('rejects %j', (value) => {
    expect(isTabScope(value)).toBe(false);
  });
});

describe('buildTabQuery', () => {
  it('asks for highlighted tabs in the current window for the "selected" scope', () => {
    expect(buildTabQuery('selected')).toEqual({ currentWindow: true, highlighted: true });
  });

  it('asks for every tab in the current window for the "window" scope', () => {
    expect(buildTabQuery('window')).toEqual({ currentWindow: true });
  });

  it('rejects an unknown scope', () => {
    expect(() => buildTabQuery('everything')).toThrow(
      new RangeError('Unknown tab scope: everything'),
    );
  });
});

describe('toTabLink', () => {
  it('keeps the title and URL of an ordinary tab', () => {
    const tab = createTab({
      title: 'Batman: The Animated Series',
      url: 'https://en.wikipedia.org/wiki/Batman:_The_Animated_Series',
    });

    expect(toTabLink(tab)).toEqual({
      title: 'Batman: The Animated Series',
      url: 'https://en.wikipedia.org/wiki/Batman:_The_Animated_Series',
    });
  });

  it('collapses runs of whitespace and line breaks in the title', () => {
    const tab = createTab({ title: '  In Keeping\n Secrets\tof Silent   Earth: 3  ' });

    expect(toTabLink(tab)?.title).toBe('In Keeping Secrets of Silent Earth: 3');
  });

  it.each([
    ['missing', undefined],
    ['empty', ''],
    ['whitespace-only', ' \n\t '],
  ])('uses the URL as the title when the title is %s', (_label, title) => {
    const tab = createTab({ title, url: 'https://www.nin.com/' });

    expect(toTabLink(tab)).toEqual({ title: 'https://www.nin.com/', url: 'https://www.nin.com/' });
  });

  it('uses pendingUrl when a tab is still loading and has no committed URL', () => {
    const tab = createTab({ title: '', url: '', pendingUrl: 'https://theunderoath.com/' });

    expect(toTabLink(tab)).toEqual({
      title: 'https://theunderoath.com/',
      url: 'https://theunderoath.com/',
    });
  });

  it('returns null when the tab exposes no URL at all', () => {
    expect(toTabLink(createTab({ url: undefined }))).toBeNull();
    expect(toTabLink(createTab({ url: '', pendingUrl: '' }))).toBeNull();
  });
});

describe('queryTabs', () => {
  it('queries highlighted tabs and returns them in tab-strip order', async () => {
    const tabsApi = createFakeTabsApi([
      createTab({ id: 3, index: 7, highlighted: true, url: 'https://c.example/' }),
      createTab({ id: 1, index: 2, highlighted: true, url: 'https://a.example/' }),
      createTab({ id: 9, index: 4, highlighted: false, url: 'https://not-selected.example/' }),
      createTab({ id: 2, index: 5, highlighted: true, url: 'https://b.example/' }),
    ]);

    const tabs = await queryTabs(tabsApi, 'selected');

    expect(tabsApi.query).toHaveBeenCalledWith({ currentWindow: true, highlighted: true });
    expect(tabs.map((tab) => tab.id)).toEqual([1, 2, 3]);
  });

  it('returns every tab in the current window for the "window" scope', async () => {
    const tabsApi = createFakeTabsApi([
      createTab({ id: 1, index: 1 }),
      createTab({ id: 2, index: 0, highlighted: true }),
      createTab({ id: 3, index: 0, windowId: OTHER_WINDOW_ID }),
    ]);

    const tabs = await queryTabs(tabsApi, 'window');

    expect(tabsApi.query).toHaveBeenCalledWith({ currentWindow: true });
    expect(tabs.map((tab) => tab.id)).toEqual([2, 1]);
  });

  it('leaves out tabs that Firefox has hidden from the tab strip', async () => {
    const tabsApi = createFakeTabsApi([
      createTab({ id: 1, index: 0 }),
      createTab({ id: 2, index: 1, hidden: true }),
      createTab({ id: 3, index: 2, hidden: undefined }),
    ]);

    const tabs = await queryTabs(tabsApi, 'window');

    expect(tabs.map((tab) => tab.id)).toEqual([1, 3]);
  });

  it('does not mutate the array returned by the browser', async () => {
    const browserResult = [createTab({ id: 2, index: 1 }), createTab({ id: 1, index: 0 })];
    const tabsApi = { query: async () => browserResult };

    await queryTabs(tabsApi, 'window');

    expect(browserResult.map((tab) => tab.id)).toEqual([2, 1]);
  });
});

describe('collectTabLinks', () => {
  it('converts the queried tabs into links and drops tabs without a URL', async () => {
    const tabsApi = createFakeTabsApi([
      createTab({
        index: 2,
        highlighted: true,
        title: 'Paul Simon',
        url: 'https://www.paulsimon.com/',
      }),
      createTab({ index: 0, highlighted: true, title: 'Loading…', url: '', pendingUrl: '' }),
      createTab({
        index: 1,
        highlighted: true,
        title: 'The Beatles',
        url: 'https://www.thebeatles.com/',
      }),
    ]);

    await expect(collectTabLinks(tabsApi, 'selected')).resolves.toEqual([
      { title: 'The Beatles', url: 'https://www.thebeatles.com/' },
      { title: 'Paul Simon', url: 'https://www.paulsimon.com/' },
    ]);
  });
});
