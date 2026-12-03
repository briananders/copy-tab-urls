/**
 * Building one browser's unpacked extension: copy `src/`, write the merged
 * manifest, and verify that every referenced file exists.
 *
 * The extension ships its source as-is (native ES modules, no bundler), so
 * what you debug in the browser is exactly what is in `src/`.
 *
 * @module build
 */

import { access, copyFile, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createManifest, listManifestFiles, readManifestSources } from './manifest.js';

/**
 * Result of building one target.
 *
 * @typedef {object} BuildResult
 * @property {string} target - Browser name.
 * @property {string} outputDir - Folder containing the unpacked extension.
 * @property {import('./manifest.js').Manifest} manifest - The manifest that was written.
 */

/**
 * Thrown when a build refers to files that are not in the output.
 */
export class BuildVerificationError extends Error {
  /**
   * Create the error.
   *
   * @param {string} target - Browser whose build failed.
   * @param {string[]} problems - One `file → missing reference` entry per problem.
   */
  constructor(target, problems) {
    super(
      `The ${target} build is incomplete:\n${problems.map((problem) => `  ${problem}`).join('\n')}`,
    );
    this.name = 'BuildVerificationError';
    this.problems = problems;
  }
}

/**
 * List the files below a directory, skipping anything whose name starts with
 * a dot (`.DS_Store`, `._*` resource forks, `.git`, editor files).
 *
 * @param {string} root - Directory to list.
 * @returns {Promise<string[]>} Sorted POSIX paths relative to `root`.
 */
export async function listFilesRecursively(root) {
  const entries = await readdir(root, { recursive: true, withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.relative(root, path.join(entry.parentPath, entry.name)).split(path.sep))
    .filter((segments) => segments.every((segment) => !segment.startsWith('.')))
    .map((segments) => segments.join('/'))
    .sort();
}

/**
 * Copy every non-hidden file from one directory to another.
 *
 * @param {string} sourceDir - Directory to copy from.
 * @param {string} outputDir - Directory to copy into.
 * @returns {Promise<void>}
 */
async function copySourceTree(sourceDir, outputDir) {
  for (const relativePath of await listFilesRecursively(sourceDir)) {
    const destination = path.join(outputDir, relativePath);
    await mkdir(path.dirname(destination), { recursive: true });
    await copyFile(path.join(sourceDir, relativePath), destination);
  }
}

/**
 * Check whether a file exists.
 *
 * @param {string} filePath - Path to check.
 * @returns {Promise<boolean>} True when the file can be accessed.
 */
async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** `src="…"` and `href="…"` attributes in HTML. */
const HTML_REFERENCE_PATTERN = /\b(?:src|href)\s*=\s*(["'])([^"']+)\1/g;

/** Static imports, re-exports, side-effect imports, and dynamic imports in JavaScript. */
const JS_REFERENCE_PATTERNS = [
  /\b(?:import|export)\b[^'"`;]*?\bfrom\s*(['"])([^'"]+)\1/g,
  /\bimport\s*(['"])([^'"]+)\1/g,
  /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
];

/** `url(…)` values and `@import` rules in CSS. */
const CSS_REFERENCE_PATTERNS = [
  /\burl\(\s*(['"]?)([^'")]+)\1\s*\)/g,
  /@import\s+(['"])([^'"]+)\1/g,
];

/**
 * Extract the file references from a page, module, or stylesheet. Block
 * comments are removed from JavaScript first so JSDoc type imports are not
 * mistaken for runtime imports.
 *
 * @param {string} relativePath - File path, used to pick the language.
 * @param {string} contents - File contents.
 * @returns {string[]} Referenced paths exactly as written.
 */
function extractReferences(relativePath, contents) {
  /** @type {RegExp[]} */
  let patterns = [];
  let searchable = contents;
  if (relativePath.endsWith('.html')) {
    patterns = [HTML_REFERENCE_PATTERN];
  } else if (relativePath.endsWith('.js')) {
    patterns = JS_REFERENCE_PATTERNS;
    searchable = contents.replace(/\/\*[\s\S]*?\*\//g, '');
  } else if (relativePath.endsWith('.css')) {
    patterns = CSS_REFERENCE_PATTERNS;
  }
  return patterns.flatMap((pattern) => [...searchable.matchAll(pattern)].map((match) => match[2]));
}

/**
 * Decide whether a reference points at a file inside the extension. External
 * URLs (`https:`, `data:`, `//cdn…`) and same-page anchors (`#top`) do not.
 * Bare JavaScript specifiers such as `lodash` do count: without a bundler
 * they cannot load, so they are always reported as broken.
 *
 * @param {string} reference - Reference as written.
 * @returns {boolean} True when the reference must resolve to a packaged file.
 */
function isPackagedFileReference(reference) {
  return !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(reference);
}

/**
 * Find references in HTML, JavaScript, and CSS files that point at files
 * missing from the output.
 *
 * @param {string} root - Unpacked extension folder.
 * @returns {Promise<string[]>} Sorted `file → reference` entries; empty when consistent.
 */
export async function findBrokenReferences(root) {
  const problems = [];
  for (const relativePath of await listFilesRecursively(root)) {
    const contents = await readFile(path.join(root, relativePath), 'utf8');
    for (const reference of extractReferences(relativePath, contents)) {
      if (!isPackagedFileReference(reference)) {
        continue;
      }
      const cleanReference = reference.replace(/[?#].*$/, '');
      const resolved = cleanReference.startsWith('/')
        ? path.join(root, cleanReference)
        : path.resolve(root, path.dirname(relativePath), cleanReference);
      if (!(await fileExists(resolved))) {
        problems.push(`${relativePath} → ${reference}`);
      }
    }
  }
  return problems.sort();
}

/**
 * Build the unpacked extension for one browser.
 *
 * @param {object} options - Build inputs.
 * @param {string} options.target - Browser name; must have `manifests/<target>.json`.
 * @param {string} options.sourceDir - Extension source folder.
 * @param {string} options.manifestsDir - Folder of manifest fragments.
 * @param {string} options.outputRoot - Folder that receives `<target>/`.
 * @param {string} options.version - Version stamped into the manifest.
 * @returns {Promise<BuildResult>} What was built.
 * @throws {BuildVerificationError} When a referenced file is missing from the output.
 */
export async function buildTarget({ target, sourceDir, manifestsDir, outputRoot, version }) {
  const outputDir = path.join(outputRoot, target);
  await rm(outputDir, { recursive: true, force: true });
  await copySourceTree(sourceDir, outputDir);

  const { base, override } = await readManifestSources(manifestsDir, target);
  const manifest = createManifest({ base, override, version });
  await writeFile(path.join(outputDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

  const missingManifestFiles = [];
  for (const file of listManifestFiles(manifest)) {
    if (!(await fileExists(path.join(outputDir, file)))) {
      missingManifestFiles.push(`manifest.json → ${file}`);
    }
  }
  const problems = [...missingManifestFiles, ...(await findBrokenReferences(outputDir))];
  if (problems.length > 0) {
    throw new BuildVerificationError(target, problems);
  }
  return { target, outputDir, manifest };
}
