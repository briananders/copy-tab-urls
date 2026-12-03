import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { artifactFileName, createZipArchive, packageTarget } from '../../scripts/lib/package.js';
import { createTempDirectory, writeFileTree } from '../helpers/temp-dir.js';

/** A small built extension. */
const BUILT_EXTENSION = {
  'manifest.json': '{"manifest_version":3}',
  'popup/popup.html': '<p>popup</p>',
  'icons/icon-16.png': '\u0089PNG',
  '.DS_Store': 'junk',
};

describe('artifactFileName', () => {
  it('names the zip after the extension, target, and version', () => {
    expect(artifactFileName('firefox', '1.4.0')).toBe('copy-tab-urls-firefox-1.4.0.zip');
  });
});

describe('createZipArchive', () => {
  let temp;

  beforeEach(async () => {
    temp = await createTempDirectory();
    await writeFileTree(temp.directory, BUILT_EXTENSION);
  });

  afterEach(async () => {
    await temp.cleanup();
  });

  it('zips every file with manifest.json at the root, as the stores require', async () => {
    const archive = unzipSync(await createZipArchive(temp.directory));

    expect(Object.keys(archive).sort()).toEqual([
      'icons/icon-16.png',
      'manifest.json',
      'popup/popup.html',
    ]);
    expect(strFromU8(archive['manifest.json'])).toBe('{"manifest_version":3}');
    expect(strFromU8(archive['popup/popup.html'])).toBe('<p>popup</p>');
  });

  it('produces byte-identical archives from identical input', async () => {
    const first = await createZipArchive(temp.directory);
    await new Promise((resolve) => setTimeout(resolve, 1100));
    await writeFileTree(temp.directory, { 'popup/popup.html': '<p>popup</p>' });
    const second = await createZipArchive(temp.directory);

    expect(Buffer.from(second).equals(Buffer.from(first))).toBe(true);
  });
});

describe('packageTarget', () => {
  let temp;

  beforeEach(async () => {
    temp = await createTempDirectory();
    await writeFileTree(path.join(temp.directory, 'dist/chrome'), BUILT_EXTENSION);
  });

  afterEach(async () => {
    await temp.cleanup();
  });

  it('writes the zip, creating the output folder, and reports the file count', async () => {
    const outputFile = path.join(temp.directory, 'artifacts/nested/copy-tab-urls-chrome-1.0.0.zip');

    const result = await packageTarget({
      sourceDir: path.join(temp.directory, 'dist/chrome'),
      outputFile,
    });

    expect(result).toEqual({ outputFile, fileCount: 3 });
    expect((await stat(outputFile)).size).toBeGreaterThan(0);
    const archive = unzipSync(new Uint8Array(await readFile(outputFile)));
    expect(Object.keys(archive)).toHaveLength(3);
  });

  it('refuses to package a folder without a manifest', async () => {
    await writeFileTree(path.join(temp.directory, 'empty'), { 'readme.txt': '' });

    await expect(
      packageTarget({
        sourceDir: path.join(temp.directory, 'empty'),
        outputFile: path.join(temp.directory, 'x.zip'),
      }),
    ).rejects.toThrow(/has no manifest.json\. Run the build first/);
  });
});
