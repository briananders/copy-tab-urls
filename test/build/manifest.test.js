import { describe, expect, it } from 'vitest';
import {
  createManifest,
  listManifestFiles,
  mergeManifest,
  readManifestSources,
  toManifestVersion,
} from '../../scripts/lib/manifest.js';
import { MANIFESTS_DIRECTORY } from '../../scripts/lib/paths.js';

describe('mergeManifest', () => {
  it('deep-merges nested objects, letting the override win', () => {
    const base = {
      name: 'Copy Tab URLs',
      action: { default_title: 'Copy', default_popup: 'popup.html' },
    };
    const override = { action: { default_title: 'Copy tabs' }, minimum_chrome_version: '120' };

    expect(mergeManifest(base, override)).toEqual({
      name: 'Copy Tab URLs',
      action: { default_title: 'Copy tabs', default_popup: 'popup.html' },
      minimum_chrome_version: '120',
    });
  });

  it('replaces arrays instead of concatenating them', () => {
    expect(mergeManifest({ permissions: ['tabs', 'storage'] }, { permissions: ['tabs'] })).toEqual({
      permissions: ['tabs'],
    });
  });

  it('removes a key when the override sets it to null', () => {
    expect(
      mergeManifest({ commands: { _execute_action: {} }, name: 'X' }, { commands: null }),
    ).toEqual({ name: 'X' });
  });

  it('removes a nested key when the override sets it to null', () => {
    expect(
      mergeManifest(
        { options_ui: { page: 'o.html', open_in_tab: false } },
        { options_ui: { open_in_tab: null } },
      ),
    ).toEqual({ options_ui: { page: 'o.html' } });
  });

  it('does not mutate either input', () => {
    const base = { action: { default_title: 'A' }, permissions: ['tabs'] };
    const override = { action: { default_popup: 'p.html' } };
    const baseSnapshot = structuredClone(base);
    const overrideSnapshot = structuredClone(override);

    const merged = mergeManifest(base, override);
    merged.action.default_title = 'changed';
    merged.permissions.push('storage');

    expect(base).toEqual(baseSnapshot);
    expect(override).toEqual(overrideSnapshot);
  });
});

describe('toManifestVersion', () => {
  it.each(['1', '1.0', '1.2.3', '1.2.3.4', '65535.0.0'])('accepts %s', (version) => {
    expect(toManifestVersion(version)).toBe(version);
  });

  it.each(['1.2.3-beta.1', 'v1.2.3', '1.2.3.4.5', '01.2.3', '65536.0.0', '', '1..2'])(
    'rejects %j, which browsers would refuse to load',
    (version) => {
      expect(() => toManifestVersion(version)).toThrow(/is not a valid extension version/);
    },
  );
});

describe('createManifest', () => {
  it('merges the override and stamps the version', () => {
    expect(
      createManifest({
        base: { manifest_version: 3, name: 'Copy Tab URLs', version: '0.0.0' },
        override: { browser_specific_settings: { gecko: { id: 'x@y' } } },
        version: '2.4.1',
      }),
    ).toEqual({
      manifest_version: 3,
      name: 'Copy Tab URLs',
      version: '2.4.1',
      browser_specific_settings: { gecko: { id: 'x@y' } },
    });
  });

  it('rejects an invalid version', () => {
    expect(() => createManifest({ base: {}, override: {}, version: '1.0.0-rc.1' })).toThrow(
      /not a valid extension version/,
    );
  });
});

describe('listManifestFiles', () => {
  it('lists every file a manifest refers to, without duplicates, sorted', () => {
    const manifest = {
      icons: { 16: 'icons/16.png', 128: 'icons/128.png' },
      action: { default_popup: 'popup/popup.html', default_icon: { 16: 'icons/16.png' } },
      options_ui: { page: 'options/options.html' },
      options_page: 'legacy-options.html',
      background: {
        service_worker: 'background.js',
        scripts: ['bg-a.js', 'bg-b.js'],
        page: 'bg.html',
      },
      content_scripts: [{ matches: ['<all_urls>'], js: ['content.js'], css: ['content.css'] }],
    };

    expect(listManifestFiles(manifest)).toEqual([
      'background.js',
      'bg-a.js',
      'bg-b.js',
      'bg.html',
      'content.css',
      'content.js',
      'icons/128.png',
      'icons/16.png',
      'legacy-options.html',
      'options/options.html',
      'popup/popup.html',
    ]);
  });

  it('handles content scripts that declare only JavaScript or only CSS', () => {
    const manifest = {
      content_scripts: [
        { matches: ['https://*/*'], js: ['only-script.js'] },
        { matches: ['https://*/*'], css: ['only-style.css'] },
      ],
    };

    expect(listManifestFiles(manifest)).toEqual(['only-script.js', 'only-style.css']);
  });

  it('accepts a single-string default_icon and an empty manifest', () => {
    expect(listManifestFiles({ action: { default_icon: 'icon.png' } })).toEqual(['icon.png']);
    expect(listManifestFiles({})).toEqual([]);
  });
});

describe('readManifestSources', () => {
  it('reads the shared base and the per-browser override', async () => {
    const { base, override } = await readManifestSources(MANIFESTS_DIRECTORY, 'firefox');

    expect(base.manifest_version).toBe(3);
    expect(override.browser_specific_settings.gecko.id).toBe('copy-tab-urls@briananders');
  });

  it('rejects a target without an override file', async () => {
    await expect(readManifestSources(MANIFESTS_DIRECTORY, 'netscape')).rejects.toThrow(/ENOENT/);
  });
});
