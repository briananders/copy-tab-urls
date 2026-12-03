import { describe, expect, it } from 'vitest';
import {
  MESSAGES,
  countLabel,
  describeCopyOutcome,
  describeRemovals,
} from '../../src/lib/messages.js';
import { DEFAULT_SETTINGS } from '../../src/lib/settings.js';

/**
 * Build a prepared-copy result with sensible defaults for message tests.
 *
 * @param {Partial<import('../../src/lib/prepare-copy.js').PreparedCopy>} overrides - Fields to change.
 * @returns {import('../../src/lib/prepare-copy.js').PreparedCopy} Prepared copy.
 */
function preparedCopy(overrides = {}) {
  return {
    payload: { text: 'https://example.com/' },
    linkCount: 30,
    tabCount: 30,
    duplicatesRemoved: 0,
    nonWebPagesRemoved: 0,
    settings: DEFAULT_SETTINGS,
    ...overrides,
  };
}

describe('countLabel', () => {
  it.each([
    [0, 'URLs'],
    [1, 'URL'],
    [2, 'URLs'],
    [30, 'URLs'],
  ])('labels %i with the right plural', (count, noun) => {
    expect(countLabel(count, 'URL')).toBe(`${count} ${noun}`);
  });

  it('accepts an irregular plural', () => {
    expect(countLabel(1, 'match', 'matches')).toBe('1 match');
    expect(countLabel(3, 'match', 'matches')).toBe('3 matches');
  });
});

describe('describeRemovals', () => {
  it('is empty when nothing was removed', () => {
    expect(describeRemovals(preparedCopy())).toBe('');
  });

  it('lists duplicates and skipped non-web pages, separated by a dot', () => {
    expect(describeRemovals(preparedCopy({ duplicatesRemoved: 2, nonWebPagesRemoved: 1 }))).toBe(
      '2 duplicates removed · 1 non-web page skipped',
    );
    expect(describeRemovals(preparedCopy({ duplicatesRemoved: 1 }))).toBe('1 duplicate removed');
    expect(describeRemovals(preparedCopy({ nonWebPagesRemoved: 4 }))).toBe(
      '4 non-web pages skipped',
    );
  });
});

describe('describeCopyOutcome', () => {
  it('reports a successful copy with the number of URLs', () => {
    expect(describeCopyOutcome(preparedCopy(), { copied: true })).toEqual({
      tone: 'success',
      status: 'Copied 30 URLs',
      detail: '',
    });
  });

  it('mentions removed tabs after a successful copy', () => {
    expect(
      describeCopyOutcome(preparedCopy({ linkCount: 27, duplicatesRemoved: 3 }), { copied: true }),
    ).toEqual({ tone: 'success', status: 'Copied 27 URLs', detail: '3 duplicates removed' });
  });

  it('teaches multi-select when only one tab was selected', () => {
    expect(
      describeCopyOutcome(preparedCopy({ linkCount: 1, tabCount: 1 }), { copied: true }),
    ).toEqual({ tone: 'success', status: 'Copied 1 URL', detail: MESSAGES.multiSelectTip });
  });

  it('does not show the multi-select tip when copying a whole window', () => {
    const prepared = preparedCopy({
      linkCount: 1,
      tabCount: 1,
      settings: { ...DEFAULT_SETTINGS, scope: 'window' },
    });

    expect(describeCopyOutcome(prepared, { copied: true }).detail).toBe('');
  });

  it('warns when every tab was filtered out and explains why', () => {
    expect(
      describeCopyOutcome(preparedCopy({ linkCount: 0, tabCount: 2, nonWebPagesRemoved: 2 }), {
        copied: false,
      }),
    ).toEqual({ tone: 'warning', status: 'Nothing to copy', detail: '2 non-web pages skipped' });
  });

  it('warns when no tab had a URL', () => {
    expect(
      describeCopyOutcome(preparedCopy({ linkCount: 0, tabCount: 0 }), { copied: false }),
    ).toEqual({ tone: 'warning', status: 'Nothing to copy', detail: MESSAGES.noTabsFound });
  });

  it('reports a clipboard failure with a recovery hint', () => {
    expect(describeCopyOutcome(preparedCopy(), { copied: false })).toEqual({
      tone: 'error',
      status: MESSAGES.clipboardFailed,
      detail: MESSAGES.clipboardFailedHint,
    });
  });
});

describe('MESSAGES', () => {
  it('keeps every user-facing string in one frozen table', () => {
    expect(Object.isFrozen(MESSAGES)).toBe(true);
    expect(MESSAGES).toEqual({
      copying: 'Copying…',
      nothingToCopy: 'Nothing to copy',
      noTabsFound: 'None of the tabs have a URL yet.',
      clipboardFailed: 'Couldn’t write to the clipboard',
      clipboardFailedHint: 'Press Copy to try again, or select the preview and copy it yourself.',
      tabsFailed: 'Couldn’t read your tabs',
      tabsFailedHint: 'Close this panel and try again.',
      multiSelectTip:
        'Tip: Shift-click or Ctrl-click (⌘-click on Mac) tabs to copy several at once.',
      settingsSaved: 'Saved',
      settingsSaveFailed: 'Couldn’t save your settings',
      shortcutNotSet: 'Not set',
      shortcutUnavailable: 'This browser does not support keyboard shortcuts for extensions.',
    });
  });
});
