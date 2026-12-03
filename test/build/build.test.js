import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  BuildVerificationError,
  buildTarget,
  findBrokenReferences,
  listFilesRecursively,
} from '../../scripts/lib/build.js';
import {
  MANIFESTS_DIRECTORY,
  SOURCE_DIRECTORY,
  readPackageVersion,
} from '../../scripts/lib/paths.js';
import { BUILD_TARGETS } from '../../scripts/lib/targets.js';
import { createTempDirectory, writeFileTree } from '../helpers/temp-dir.js';

/** A minimal but complete extension source tree. */
const FIXTURE_SOURCE = {
  'popup/popup.html':
    '<link rel="stylesheet" href="popup.css"><script type="module" src="popup.js"></script>',
  'popup/popup.css': 'body { background: url("../icons/bg.png"); }',
  'popup/popup.js': "import { helper } from '../lib/helper.js';\nhelper();",
  'lib/helper.js':
    "export { other } from './other.js';\nexport function helper() { return import('./lazy.js'); }",
  'lib/other.js': 'export const other = 1;',
  'lib/lazy.js': "import './side-effect.js';",
  'lib/side-effect.js': '',
  'icons/icon-16.png': 'png',
  'icons/bg.png': 'png',
  '.DS_Store': 'mac junk',
  'lib/.hidden.js': 'should not ship',
};

/** Manifests matching {@link FIXTURE_SOURCE}. */
const FIXTURE_MANIFESTS = {
  'base.json': JSON.stringify({
    manifest_version: 3,
    name: 'Fixture',
    icons: { 16: 'icons/icon-16.png' },
    action: { default_popup: 'popup/popup.html' },
  }),
  'chrome.json': '{}',
  'firefox.json': JSON.stringify({ browser_specific_settings: { gecko: { id: 'fixture@test' } } }),
};

describe('listFilesRecursively', () => {
  let temp;

  beforeEach(async () => {
    temp = await createTempDirectory();
  });

  afterEach(async () => {
    await temp.cleanup();
  });

  it('lists files as sorted POSIX paths and skips dotfiles and dot-directories', async () => {
    await writeFileTree(temp.directory, {
      'b.txt': '',
      'a/z.txt': '',
      'a/y/x.txt': '',
      '.DS_Store': '',
      '.git/config': '',
      'a/._resource-fork': '',
    });

    await expect(listFilesRecursively(temp.directory)).resolves.toEqual([
      'a/y/x.txt',
      'a/z.txt',
      'b.txt',
    ]);
  });
});

describe('findBrokenReferences', () => {
  let temp;

  beforeEach(async () => {
    temp = await createTempDirectory();
  });

  afterEach(async () => {
    await temp.cleanup();
  });

  it('finds nothing wrong in a consistent tree', async () => {
    await writeFileTree(temp.directory, FIXTURE_SOURCE);

    await expect(findBrokenReferences(temp.directory)).resolves.toEqual([]);
  });

  it('reports missing scripts, stylesheets, imports, bare specifiers, and CSS URLs', async () => {
    await writeFileTree(temp.directory, {
      'page.html':
        '<script src="missing.js"></script><link href="/styles/missing.css" rel="stylesheet"><script src="https://cdn.example/x.js"></script>',
      'module.js':
        "import { a } from './gone.js';\nimport data from 'bare-package';\nconst lazy = import('../outside.js');",
      'style.css':
        '@import "missing-import.css"; .a { background: url(missing.png); } .b { background: url(data:image/png;base64,AAAA); }',
    });

    await expect(findBrokenReferences(temp.directory)).resolves.toEqual([
      'module.js → ../outside.js',
      'module.js → ./gone.js',
      'module.js → bare-package',
      'page.html → /styles/missing.css',
      'page.html → missing.js',
      'style.css → missing-import.css',
      'style.css → missing.png',
    ]);
  });
});

describe('buildTarget with a fixture project', () => {
  let temp;
  let sourceDir;
  let manifestsDir;
  let outputRoot;

  beforeEach(async () => {
    temp = await createTempDirectory();
    sourceDir = path.join(temp.directory, 'src');
    manifestsDir = path.join(temp.directory, 'manifests');
    outputRoot = path.join(temp.directory, 'dist');
    await writeFileTree(sourceDir, FIXTURE_SOURCE);
    await writeFileTree(manifestsDir, FIXTURE_MANIFESTS);
  });

  afterEach(async () => {
    await temp.cleanup();
  });

  it('copies the source, writes the merged manifest, and reports what it built', async () => {
    const result = await buildTarget({
      target: 'firefox',
      sourceDir,
      manifestsDir,
      outputRoot,
      version: '3.1.4',
    });

    expect(result.target).toBe('firefox');
    expect(result.outputDir).toBe(path.join(outputRoot, 'firefox'));
    expect(result.manifest).toEqual({
      manifest_version: 3,
      name: 'Fixture',
      icons: { 16: 'icons/icon-16.png' },
      action: { default_popup: 'popup/popup.html' },
      version: '3.1.4',
      browser_specific_settings: { gecko: { id: 'fixture@test' } },
    });
    const written = JSON.parse(
      await readFile(path.join(result.outputDir, 'manifest.json'), 'utf8'),
    );
    expect(written).toEqual(result.manifest);
    await expect(listFilesRecursively(result.outputDir)).resolves.toEqual([
      'icons/bg.png',
      'icons/icon-16.png',
      'lib/helper.js',
      'lib/lazy.js',
      'lib/other.js',
      'lib/side-effect.js',
      'manifest.json',
      'popup/popup.css',
      'popup/popup.html',
      'popup/popup.js',
    ]);
  });

  it('writes the manifest as two-space JSON with a trailing newline', async () => {
    const { outputDir } = await buildTarget({
      target: 'chrome',
      sourceDir,
      manifestsDir,
      outputRoot,
      version: '1.0.0',
    });

    const text = await readFile(path.join(outputDir, 'manifest.json'), 'utf8');
    expect(text).toMatch(/^\{\n {2}"manifest_version": 3,/);
    expect(text.endsWith('}\n')).toBe(true);
  });

  it('removes files left over from a previous build', async () => {
    await writeFileTree(path.join(outputRoot, 'chrome'), { 'stale.js': 'old' });

    const { outputDir } = await buildTarget({
      target: 'chrome',
      sourceDir,
      manifestsDir,
      outputRoot,
      version: '1.0.0',
    });

    expect(await listFilesRecursively(outputDir)).not.toContain('stale.js');
  });

  it('fails when the manifest points at a file that does not exist', async () => {
    await writeFileTree(manifestsDir, {
      'chrome.json': JSON.stringify({ options_ui: { page: 'options/missing.html' } }),
    });

    const build = buildTarget({
      target: 'chrome',
      sourceDir,
      manifestsDir,
      outputRoot,
      version: '1.0.0',
    });

    await expect(build).rejects.toBeInstanceOf(BuildVerificationError);
    await expect(build).rejects.toMatchObject({
      message: 'The chrome build is incomplete:\n  manifest.json → options/missing.html',
      problems: ['manifest.json → options/missing.html'],
    });
  });

  it('fails when a page or module refers to a file that does not exist', async () => {
    await writeFileTree(sourceDir, { 'popup/popup.js': "import '../lib/deleted.js';" });

    await expect(
      buildTarget({ target: 'chrome', sourceDir, manifestsDir, outputRoot, version: '1.0.0' }),
    ).rejects.toThrow('popup/popup.js → ../lib/deleted.js');
  });
});

describe('buildTarget with the real extension source', () => {
  let temp;
  const builds = {};

  beforeEach(async () => {
    temp = await createTempDirectory();
    const version = await readPackageVersion();
    for (const target of BUILD_TARGETS) {
      builds[target] = await buildTarget({
        target,
        sourceDir: SOURCE_DIRECTORY,
        manifestsDir: MANIFESTS_DIRECTORY,
        outputRoot: temp.directory,
        version,
      });
    }
  });

  afterEach(async () => {
    await temp.cleanup();
  });

  it('stamps every build with the package.json version', async () => {
    const { version } = JSON.parse(
      await readFile(path.resolve(SOURCE_DIRECTORY, '../package.json'), 'utf8'),
    );

    for (const target of BUILD_TARGETS) {
      expect(builds[target].manifest.version).toBe(version);
    }
  });

  it('ships the same files to every browser', async () => {
    const fileLists = await Promise.all(
      BUILD_TARGETS.map((target) => listFilesRecursively(builds[target].outputDir)),
    );

    for (const files of fileLists) {
      expect(files).toEqual(fileLists[0]);
    }
    expect(fileLists[0]).toEqual(
      expect.arrayContaining([
        'manifest.json',
        'popup/popup.html',
        'popup/popup.js',
        'options/options.html',
        'options/options.js',
        'lib/formatters.js',
        'icons/icon-128.png',
      ]),
    );
  });

  it('gives Firefox its add-on id and leaves Chromium and Safari manifests free of Gecko settings', () => {
    expect(builds.firefox.manifest.browser_specific_settings).toEqual({
      gecko: {
        id: 'copy-tab-urls@briananders',
        strict_min_version: '140.0',
        data_collection_permissions: { required: ['none'] },
      },
      gecko_android: { strict_min_version: '142.0' },
    });
    for (const target of ['chrome', 'edge', 'safari']) {
      expect(builds[target].manifest).not.toHaveProperty('browser_specific_settings');
    }
  });

  it('requests only the permissions the extension needs', () => {
    for (const target of BUILD_TARGETS) {
      expect(builds[target].manifest.permissions).toEqual(['tabs', 'storage', 'clipboardWrite']);
      expect(builds[target].manifest).not.toHaveProperty('host_permissions');
    }
  });

  it('meets the Chrome Web Store limits on name and description length', () => {
    expect(builds.chrome.manifest.name.length).toBeLessThanOrEqual(75);
    expect(builds.chrome.manifest.description.length).toBeLessThanOrEqual(132);
  });

  it('opens the popup from a keyboard shortcut', () => {
    expect(builds.chrome.manifest.commands._execute_action.suggested_key.default).toBe(
      'Alt+Shift+C',
    );
  });
});
