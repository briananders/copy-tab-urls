import { describe, expect, it } from 'vitest';
import { filterLinks, isWebUrl, removeDuplicateLinks } from '../../src/lib/link-filters.js';

describe('isWebUrl', () => {
  it.each([
    'https://developer.chrome.com/docs/extensions',
    'http://localhost:8080/',
    'HTTPS://EXAMPLE.COM/UPPERCASE-SCHEME',
  ])('accepts the shareable web address %s', (url) => {
    expect(isWebUrl(url)).toBe(true);
  });

  it.each([
    'chrome://extensions/',
    'edge://settings/',
    'about:blank',
    'about:addons',
    'file:///Users/batman/cave-blueprints.pdf',
    'chrome-extension://abcdefghijklmnop/popup/popup.html',
    'moz-extension://8c1b6a2f/options.html',
    'safari-web-extension://1234/popup.html',
    'view-source:https://example.com/',
    'data:text/html,<h1>hi</h1>',
    'javascript:void(0)',
    'ftp://ftp.example.com/file.txt',
    'not a url',
    'https://',
    'http://:80/',
    '',
  ])('rejects the non-web address %j', (url) => {
    expect(isWebUrl(url)).toBe(false);
  });
});

describe('removeDuplicateLinks', () => {
  it('keeps the first occurrence of each URL and preserves order', () => {
    const links = [
      { title: 'Star Wars', url: 'https://www.starwars.com/' },
      { title: 'Indiana Jones', url: 'https://www.indianajones.com/' },
      { title: 'Star Wars (second tab)', url: 'https://www.starwars.com/' },
      { title: 'Indiana Jones', url: 'https://www.indianajones.com/' },
    ];

    expect(removeDuplicateLinks(links)).toEqual([
      { title: 'Star Wars', url: 'https://www.starwars.com/' },
      { title: 'Indiana Jones', url: 'https://www.indianajones.com/' },
    ]);
  });

  it('treats URLs that differ only by fragment or trailing slash as distinct', () => {
    const links = [
      { title: 'A', url: 'https://example.com/page' },
      { title: 'B', url: 'https://example.com/page/' },
      { title: 'C', url: 'https://example.com/page#section' },
    ];

    expect(removeDuplicateLinks(links)).toEqual(links);
  });

  it('does not mutate the input array', () => {
    const links = [
      { title: 'A', url: 'https://example.com/' },
      { title: 'A again', url: 'https://example.com/' },
    ];
    const snapshot = structuredClone(links);

    removeDuplicateLinks(links);

    expect(links).toEqual(snapshot);
  });
});

describe('filterLinks', () => {
  const links = [
    { title: 'Coheed and Cambria', url: 'https://www.coheedandcambria.com/' },
    { title: 'New Tab', url: 'chrome://newtab/' },
    { title: 'The Mars Volta', url: 'https://www.themarsvolta.com/' },
    { title: 'Coheed again', url: 'https://www.coheedandcambria.com/' },
    { title: 'Extensions', url: 'chrome://extensions/' },
    { title: 'New Tab', url: 'chrome://newtab/' },
  ];

  it('returns a copy of every link with zero counts when both filters are off', () => {
    const result = filterLinks(links, { deduplicate: false, webPagesOnly: false });

    expect(result).toEqual({ links, duplicatesRemoved: 0, nonWebPagesRemoved: 0 });
    expect(result.links).not.toBe(links);
  });

  it('removes duplicates and counts them', () => {
    expect(filterLinks(links, { deduplicate: true, webPagesOnly: false })).toEqual({
      links: [
        { title: 'Coheed and Cambria', url: 'https://www.coheedandcambria.com/' },
        { title: 'New Tab', url: 'chrome://newtab/' },
        { title: 'The Mars Volta', url: 'https://www.themarsvolta.com/' },
        { title: 'Extensions', url: 'chrome://extensions/' },
      ],
      duplicatesRemoved: 2,
      nonWebPagesRemoved: 0,
    });
  });

  it('removes non-web pages and counts them', () => {
    expect(filterLinks(links, { deduplicate: false, webPagesOnly: true })).toEqual({
      links: [
        { title: 'Coheed and Cambria', url: 'https://www.coheedandcambria.com/' },
        { title: 'The Mars Volta', url: 'https://www.themarsvolta.com/' },
        { title: 'Coheed again', url: 'https://www.coheedandcambria.com/' },
      ],
      duplicatesRemoved: 0,
      nonWebPagesRemoved: 3,
    });
  });

  it('drops non-web pages before counting duplicates so each tab is counted once', () => {
    expect(filterLinks(links, { deduplicate: true, webPagesOnly: true })).toEqual({
      links: [
        { title: 'Coheed and Cambria', url: 'https://www.coheedandcambria.com/' },
        { title: 'The Mars Volta', url: 'https://www.themarsvolta.com/' },
      ],
      duplicatesRemoved: 1,
      nonWebPagesRemoved: 3,
    });
  });

  it('handles an empty list', () => {
    expect(filterLinks([], { deduplicate: true, webPagesOnly: true })).toEqual({
      links: [],
      duplicatesRemoved: 0,
      nonWebPagesRemoved: 0,
    });
  });
});
