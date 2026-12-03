/**
 * Well-known project paths, resolved from this file so scripts work from any
 * working directory.
 *
 * @module paths
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root. */
export const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

/** Extension source: everything in here ships to every browser. */
export const SOURCE_DIRECTORY = path.join(PROJECT_ROOT, 'src');

/** Base manifest and per-browser overrides. */
export const MANIFESTS_DIRECTORY = path.join(PROJECT_ROOT, 'manifests');

/** Unpacked builds, one folder per browser. */
export const DIST_DIRECTORY = path.join(PROJECT_ROOT, 'dist');

/** Store-ready zip files. */
export const ARTIFACTS_DIRECTORY = path.join(PROJECT_ROOT, 'artifacts');

/** Generated Safari Xcode project. */
export const SAFARI_PROJECT_DIRECTORY = path.join(PROJECT_ROOT, 'safari-xcode');

/**
 * Read the version from package.json, the single source of truth for the
 * extension version.
 *
 * @returns {Promise<string>} Version string, such as `1.2.0`.
 */
export async function readPackageVersion() {
  const packageJson = JSON.parse(await readFile(path.join(PROJECT_ROOT, 'package.json'), 'utf8'));
  return packageJson.version;
}
