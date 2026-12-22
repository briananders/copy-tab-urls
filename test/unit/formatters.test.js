import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FORMAT_ID,
  FORMATS,
  FORMAT_IDS,
  escapeHtml,
  escapeMarkdownText,
  escapeMarkdownUrl,
  formatAsHtmlList,
  formatAsJson,
  formatAsMarkdownList,
  formatAsTitleAndUrl,
  formatAsTsv,
  formatAsUrlList,
  formatLinks,
  getFormat,
  isFormatId,
} from '../../src/lib/formatters.js';

/** Links whose titles and URLs exercise every escaping rule. */
const LINKS = [
  {
    title: 'Batman: The Animated Series',
    url: 'https://en.wikipedia.org/wiki/Batman:_The_Animated_Series',
  },
  {
    title: 'Coheed and Cambria [Official Site]',
    url: 'https://www.coheedandcambria.com/',
  },
  {
    title: 'Raiders of the Lost Ark (1981)',
    url: 'https://en.wikipedia.org/wiki/Raiders_of_the_Lost_Ark_(film)',
  },
  {
    title: '"The Mars Volta" <Live> & Rare',
    url: 'https://www.youtube.com/results?search_query=mars+volta&sp=EgIQAQ%3D%3D',
  },
];

describe('format registry', () => {
  it('exposes stable format ids', () => {
    expect(FORMAT_IDS).toEqual({
      URLS: 'urls',
      TITLE_AND_URL: 'titleAndUrl',
      MARKDOWN: 'markdown',
      RICH_TEXT: 'richText',
      TSV: 'tsv',
      JSON: 'json',
    });
    expect(Object.isFrozen(FORMAT_IDS)).toBe(true);
  });

  it('uses the plain URL list as the default format', () => {
    expect(DEFAULT_FORMAT_ID).toBe('urls');
  });

  it('lists every format once, in display order, with a label and description', () => {
    expect(FORMATS.map((format) => format.id)).toEqual([
      'urls',
      'titleAndUrl',
      'markdown',
      'richText',
      'tsv',
      'json',
    ]);
    for (const format of FORMATS) {
      expect(format.label).toMatch(/\S/);
      expect(format.description).toMatch(/\S/);
      expect(typeof format.format).toBe('function');
      expect(Object.isFrozen(format)).toBe(true);
    }
    expect(Object.isFrozen(FORMATS)).toBe(true);
  });

  it.each(Object.values(FORMAT_IDS))('recognises "%s" as a format id', (formatId) => {
    expect(isFormatId(formatId)).toBe(true);
    expect(getFormat(formatId).id).toBe(formatId);
  });

  it.each(['csv', 'URLS', '', null, undefined, 42])('rejects %j as a format id', (value) => {
    expect(isFormatId(value)).toBe(false);
  });

  it('throws a RangeError when asked for an unknown format', () => {
    expect(() => getFormat('csv')).toThrow(new RangeError('Unknown format: csv'));
  });
});

describe('escapeMarkdownText', () => {
  it('escapes characters that would end or nest a Markdown link label', () => {
    expect(escapeMarkdownText('Coheed [Official] \\ Site')).toBe('Coheed \\[Official\\] \\\\ Site');
  });

  it('replaces line breaks with spaces so the list item stays on one line', () => {
    expect(escapeMarkdownText('Line one\nLine two\r\nLine three')).toBe(
      'Line one Line two Line three',
    );
  });

  it('leaves other punctuation untouched', () => {
    expect(escapeMarkdownText('Raiders of the Lost Ark (1981) — *Remastered*')).toBe(
      'Raiders of the Lost Ark (1981) — *Remastered*',
    );
  });
});

describe('escapeMarkdownUrl', () => {
  it('percent-encodes characters that break a Markdown link destination', () => {
    expect(escapeMarkdownUrl('https://example.com/a (b)/<c>')).toBe(
      'https://example.com/a%20%28b%29/%3Cc%3E',
    );
  });

  it('leaves an already-safe URL unchanged', () => {
    expect(escapeMarkdownUrl('https://example.com/path?q=1&r=2#top')).toBe(
      'https://example.com/path?q=1&r=2#top',
    );
  });
});

describe('escapeHtml', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml(`"Mars" <Volta> & 'Coheed'`)).toBe(
      '&quot;Mars&quot; &lt;Volta&gt; &amp; &#39;Coheed&#39;',
    );
  });

  it('escapes an ampersand only once', () => {
    expect(escapeHtml('&amp;')).toBe('&amp;amp;');
  });
});

describe('formatAsUrlList', () => {
  it('puts one URL per line with no trailing newline', () => {
    expect(formatAsUrlList(LINKS)).toBe(
      [
        'https://en.wikipedia.org/wiki/Batman:_The_Animated_Series',
        'https://www.coheedandcambria.com/',
        'https://en.wikipedia.org/wiki/Raiders_of_the_Lost_Ark_(film)',
        'https://www.youtube.com/results?search_query=mars+volta&sp=EgIQAQ%3D%3D',
      ].join('\n'),
    );
  });

  it('returns an empty string for no links', () => {
    expect(formatAsUrlList([])).toBe('');
  });
});

describe('formatAsTitleAndUrl', () => {
  it('writes the title above the URL with a blank line between tabs', () => {
    expect(formatAsTitleAndUrl(LINKS.slice(0, 2))).toBe(
      [
        'Batman: The Animated Series',
        'https://en.wikipedia.org/wiki/Batman:_The_Animated_Series',
        '',
        'Coheed and Cambria [Official Site]',
        'https://www.coheedandcambria.com/',
      ].join('\n'),
    );
  });

  it('writes the URL once when the title is just the URL', () => {
    const links = [
      { title: 'https://www.nin.com/', url: 'https://www.nin.com/' },
      { title: 'Underoath', url: 'https://theunderoath.com/' },
    ];

    expect(formatAsTitleAndUrl(links)).toBe(
      ['https://www.nin.com/', '', 'Underoath', 'https://theunderoath.com/'].join('\n'),
    );
  });

  it('returns an empty string for no links', () => {
    expect(formatAsTitleAndUrl([])).toBe('');
  });
});

describe('formatAsMarkdownList', () => {
  it('writes a bulleted list of escaped Markdown links', () => {
    expect(formatAsMarkdownList(LINKS)).toBe(
      [
        '- [Batman: The Animated Series](https://en.wikipedia.org/wiki/Batman:_The_Animated_Series)',
        '- [Coheed and Cambria \\[Official Site\\]](https://www.coheedandcambria.com/)',
        '- [Raiders of the Lost Ark (1981)](https://en.wikipedia.org/wiki/Raiders_of_the_Lost_Ark_%28film%29)',
        '- ["The Mars Volta" \\<Live\\> & Rare](https://www.youtube.com/results?search_query=mars+volta&sp=EgIQAQ%3D%3D)',
      ].join('\n'),
    );
  });

  it('returns an empty string for no links', () => {
    expect(formatAsMarkdownList([])).toBe('');
  });
});

describe('formatAsHtmlList', () => {
  it('writes an unordered list of escaped anchors', () => {
    expect(formatAsHtmlList(LINKS.slice(2))).toBe(
      [
        '<ul>',
        '  <li><a href="https://en.wikipedia.org/wiki/Raiders_of_the_Lost_Ark_(film)">Raiders of the Lost Ark (1981)</a></li>',
        '  <li><a href="https://www.youtube.com/results?search_query=mars+volta&amp;sp=EgIQAQ%3D%3D">&quot;The Mars Volta&quot; &lt;Live&gt; &amp; Rare</a></li>',
        '</ul>',
      ].join('\n'),
    );
  });

  it('returns an empty string for no links', () => {
    expect(formatAsHtmlList([])).toBe('');
  });
});

describe('formatAsTsv', () => {
  it('writes one "title<TAB>url" row per tab, ready to paste into a spreadsheet', () => {
    expect(formatAsTsv(LINKS.slice(0, 2))).toBe(
      [
        'Batman: The Animated Series\thttps://en.wikipedia.org/wiki/Batman:_The_Animated_Series',
        'Coheed and Cambria [Official Site]\thttps://www.coheedandcambria.com/',
      ].join('\n'),
    );
  });

  it('replaces tabs and line breaks inside a title so columns never shift', () => {
    const links = [{ title: 'Tab\there\nand\r\nthere', url: 'https://example.com/' }];

    expect(formatAsTsv(links)).toBe('Tab here and there\thttps://example.com/');
  });

  it('returns an empty string for no links', () => {
    expect(formatAsTsv([])).toBe('');
  });
});

describe('formatAsJson', () => {
  it('writes pretty-printed JSON containing only title and url', () => {
    const linksWithExtraFields = [
      { title: 'Star Wars', url: 'https://www.starwars.com/', favIconUrl: 'ignored.png' },
    ];

    expect(formatAsJson(linksWithExtraFields)).toBe(
      [
        '[',
        '  {',
        '    "title": "Star Wars",',
        '    "url": "https://www.starwars.com/"',
        '  }',
        ']',
      ].join('\n'),
    );
  });

  it('round-trips titles containing quotes and angle brackets', () => {
    expect(JSON.parse(formatAsJson(LINKS))).toEqual(LINKS);
  });

  it('writes an empty array for no links', () => {
    expect(formatAsJson([])).toBe('[]');
  });
});

describe('formatLinks', () => {
  it.each([
    ['urls', formatAsUrlList],
    ['titleAndUrl', formatAsTitleAndUrl],
    ['markdown', formatAsMarkdownList],
    ['tsv', formatAsTsv],
    ['json', formatAsJson],
  ])('produces a plain-text-only payload for "%s"', (formatId, formatter) => {
    const payload = formatLinks(LINKS, formatId);

    expect(payload).toEqual({ text: formatter(LINKS) });
    expect(payload).not.toHaveProperty('html');
  });

  it('produces HTML links plus a readable plain-text fallback for "richText"', () => {
    expect(formatLinks(LINKS, 'richText')).toEqual({
      text: formatAsTitleAndUrl(LINKS),
      html: formatAsHtmlList(LINKS),
    });
  });

  it('throws for an unknown format', () => {
    expect(() => formatLinks(LINKS, 'yaml')).toThrow(RangeError);
  });
});

describe('untrusted clipboard fields', () => {
  it.each(['=1+1', '+1', '-2', '@sum', '  ＝2', '＋3', '－4', '＠x'])(
    'keeps %j as spreadsheet text in either column',
    (value) => {
      const links = [{ title: value, url: value }];
      expect(formatAsTsv(links)).toBe(`'${value}\t'${value}`);
      expect(JSON.parse(formatAsJson(links))).toEqual(links);
    },
  );

  it('flattens whitespace before guarding a spreadsheet cell', () => {
    expect(formatAsTsv([{ title: '\t\n=2', url: 'https://example.org/?q=+2' }])).toBe(
      "'  =2\thttps://example.org/?q=+2",
    );
  });

  it.each([
    'about:blank',
    'file:///tmp/local',
    'data:text/plain,hello',
    'javascript:void(0)',
    'bad url',
  ])('preserves %s without constructing a clickable rich link', (url) => {
    const links = [{ title: 'Local <note>', url }];
    expect(formatLinks(links, 'richText')).toEqual({
      text: `Local <note>\n${url}`,
      html: `<ul>\n  <li>Local &lt;note&gt; — ${url}</li>\n</ul>`,
    });
    expect(formatAsMarkdownList(links)).toBe(`- \` Local <note> — ${url} \``);
  });

  it('keeps backticks and markup inside an inert Markdown code span', () => {
    const links = [{ title: 'two `` marks', url: 'data:text/plain,<b>hello</b>' }];
    expect(formatAsMarkdownList(links)).toBe(
      '- ``` two `` marks — data:text/plain,<b>hello</b> ```',
    );
    expect(formatAsHtmlList(links)).toContain('data:text/plain,&lt;b&gt;hello&lt;/b&gt;');
  });

  it('escapes raw HTML in web page titles before creating Markdown', () => {
    expect(formatAsMarkdownList([{ title: '<b>notes</b>', url: 'https://example.org' }])).toBe(
      '- [\\<b\\>notes\\</b\\>](https://example.org)',
    );
  });
});
