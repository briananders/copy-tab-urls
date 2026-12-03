/**
 * Generating each browser's manifest.json from `manifests/base.json` plus
 * `manifests/<target>.json`.
 *
 * @module manifest
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * A manifest or manifest fragment.
 *
 * @typedef {Record<string, any>} Manifest
 */

/**
 * Check whether a value is a plain object (not null and not an array).
 *
 * @param {unknown} value - Value to check.
 * @returns {value is Record<string, any>} True for plain objects.
 */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Deep-merge an override into a base manifest. Objects merge key by key,
 * arrays and other values are replaced, and `null` deletes a key. Neither
 * input is modified.
 *
 * @param {Manifest} base - Shared manifest.
 * @param {Manifest} override - Browser-specific changes.
 * @returns {Manifest} New merged manifest.
 */
export function mergeManifest(base, override) {
  /** @type {Manifest} */
  const merged = structuredClone(base);
  for (const [key, value] of Object.entries(override)) {
    if (value === null) {
      delete merged[key];
    } else if (isPlainObject(value) && isPlainObject(merged[key])) {
      merged[key] = mergeManifest(merged[key], value);
    } else {
      merged[key] = structuredClone(value);
    }
  }
  return merged;
}

/** One to four dot-separated integers without leading zeros. */
const MANIFEST_VERSION_PATTERN = /^(0|[1-9]\d*)(\.(0|[1-9]\d*)){0,3}$/;

/** Largest number browsers allow in one part of an extension version. */
const MAX_VERSION_PART = 65535;

/**
 * Check that a package version is also a valid extension version. Browsers
 * accept only one to four integers from 0 to 65535, so pre-release suffixes
 * such as `-beta.1` are rejected.
 *
 * @param {string} version - Version from package.json.
 * @returns {string} The same version.
 * @throws {Error} When browsers would refuse the version.
 */
export function toManifestVersion(version) {
  const valid =
    MANIFEST_VERSION_PATTERN.test(version) &&
    version.split('.').every((part) => Number(part) <= MAX_VERSION_PART);
  if (!valid) {
    throw new Error(
      `"${version}" is not a valid extension version. Use one to four dot-separated integers from 0 to ${MAX_VERSION_PART}.`,
    );
  }
  return version;
}

/**
 * Build the final manifest for one browser.
 *
 * @param {object} options - Inputs.
 * @param {Manifest} options.base - Shared manifest.
 * @param {Manifest} options.override - Browser-specific changes.
 * @param {string} options.version - Version to stamp into the manifest.
 * @returns {Manifest} Complete manifest.
 */
export function createManifest({ base, override, version }) {
  return mergeManifest({ ...base, version: toManifestVersion(version) }, override);
}

/**
 * Read a JSON file.
 *
 * @param {string} filePath - File to read.
 * @returns {Promise<Manifest>} Parsed JSON.
 */
async function readJson(filePath) {
  return JSON.parse(await readFile(filePath, 'utf8'));
}

/**
 * Read the shared base manifest and one browser's override.
 *
 * @param {string} manifestsDir - Folder containing `base.json` and `<target>.json`.
 * @param {string} target - Browser name.
 * @returns {Promise<{ base: Manifest, override: Manifest }>} Both fragments.
 */
export async function readManifestSources(manifestsDir, target) {
  const [base, override] = await Promise.all([
    readJson(path.join(manifestsDir, 'base.json')),
    readJson(path.join(manifestsDir, `${target}.json`)),
  ]);
  return { base, override };
}

/**
 * Collect the values of an icon map or a single icon path.
 *
 * @param {string | Record<string, string> | undefined} icons - Icon field from the manifest.
 * @returns {string[]} Icon paths.
 */
function iconPaths(icons) {
  if (typeof icons === 'string') {
    return [icons];
  }
  return Object.values(icons ?? {});
}

/**
 * List every packaged file a manifest refers to, so the build can verify
 * they exist.
 *
 * @param {Manifest} manifest - Complete manifest.
 * @returns {string[]} Sorted, unique paths relative to the extension root.
 */
export function listManifestFiles(manifest) {
  const files = [
    ...iconPaths(manifest.icons),
    ...iconPaths(manifest.action?.default_icon),
    manifest.action?.default_popup,
    manifest.options_ui?.page,
    manifest.options_page,
    manifest.background?.service_worker,
    manifest.background?.page,
    ...(manifest.background?.scripts ?? []),
    ...(manifest.content_scripts ?? []).flatMap(
      (/** @type {{ js?: string[], css?: string[] }} */ script) => [
        ...(script.js ?? []),
        ...(script.css ?? []),
      ],
    ),
  ];
  return [...new Set(files.filter((file) => typeof file === 'string'))].sort();
}
