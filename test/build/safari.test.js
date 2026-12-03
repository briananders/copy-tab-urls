import { describe, expect, it } from 'vitest';
import { SAFARI_APP_DEFAULTS, buildSafariConverterArguments } from '../../scripts/lib/safari.js';

describe('SAFARI_APP_DEFAULTS', () => {
  it('names the wrapper app and its bundle identifier', () => {
    expect(SAFARI_APP_DEFAULTS).toEqual({
      appName: 'Copy Tab URLs',
      bundleIdentifier: 'com.briananders.copy-tab-urls',
    });
  });
});

describe('buildSafariConverterArguments', () => {
  it('builds the xcrun safari-web-extension-converter command line', () => {
    expect(
      buildSafariConverterArguments({
        sourceDir: '/repo/dist/safari',
        projectDir: '/repo/safari-xcode',
        appName: 'Copy Tab URLs',
        bundleIdentifier: 'com.example.copy-tab-urls',
      }),
    ).toEqual([
      'safari-web-extension-converter',
      '/repo/dist/safari',
      '--project-location',
      '/repo/safari-xcode',
      '--app-name',
      'Copy Tab URLs',
      '--bundle-identifier',
      'com.example.copy-tab-urls',
      '--swift',
      '--no-open',
      '--no-prompt',
      '--force',
    ]);
  });
});
