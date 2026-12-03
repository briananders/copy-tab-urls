/**
 * Zipping built extensions for store upload.
 *
 * Archives are deterministic: files are added in sorted order with a fixed
 * timestamp, so the same build always produces the same bytes.
 *
 * @module package
 */

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { zipSync } from 'fflate';
import { listFilesRecursively } from './build.js';

/** Timestamp recorded for every file in an archive. */
const FIXED_FILE_TIME = new Date(2000, 0, 1);

/**
 * Name the store upload for a target and version.
 *
 * @param {string} target - Browser name.
 * @param {string} version - Extension version.
 * @returns {string} File name such as `copy-tab-urls-chrome-1.0.0.zip`.
 */
export function artifactFileName(target, version) {
  return `copy-tab-urls-${target}-${version}.zip`;
}

/**
 * Zip a built extension with `manifest.json` at the archive root.
 *
 * @param {string} sourceDir - Unpacked extension folder.
 * @returns {Promise<Uint8Array>} Zip file contents.
 */
export async function createZipArchive(sourceDir) {
  /** @type {Record<string, [Uint8Array, { mtime: Date }]>} */
  const entries = {};
  for (const relativePath of await listFilesRecursively(sourceDir)) {
    const contents = await readFile(path.join(sourceDir, ...relativePath.split('/')));
    entries[relativePath] = [new Uint8Array(contents), { mtime: FIXED_FILE_TIME }];
  }
  return zipSync(entries, { level: 9 });
}

/**
 * Zip a built extension to a file.
 *
 * @param {object} options - Inputs.
 * @param {string} options.sourceDir - Unpacked extension folder.
 * @param {string} options.outputFile - Zip path; parent folders are created.
 * @returns {Promise<{ outputFile: string, fileCount: number }>} Written file and how many files it holds.
 * @throws {Error} When `sourceDir` has no manifest.json.
 */
export async function packageTarget({ sourceDir, outputFile }) {
  const files = await listFilesRecursively(sourceDir);
  if (!files.includes('manifest.json')) {
    throw new Error(`${sourceDir} has no manifest.json. Run the build first.`);
  }
  await mkdir(path.dirname(outputFile), { recursive: true });
  await writeFile(outputFile, await createZipArchive(sourceDir));
  return { outputFile, fileCount: files.length };
}
