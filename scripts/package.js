/**
 * Zip the Chrome, Edge, and Firefox builds into `artifacts/` for store
 * upload. Run `npm run package`, which builds first.
 */

import path from 'node:path';
import { packageTarget, artifactFileName } from './lib/package.js';
import {
  ARTIFACTS_DIRECTORY,
  DIST_DIRECTORY,
  PROJECT_ROOT,
  readPackageVersion,
} from './lib/paths.js';
import { STORE_PACKAGE_TARGETS } from './lib/targets.js';

/**
 * Package every store target and print the resulting files.
 *
 * @returns {Promise<void>}
 */
async function main() {
  const version = await readPackageVersion();
  for (const target of STORE_PACKAGE_TARGETS) {
    const { outputFile, fileCount } = await packageTarget({
      sourceDir: path.join(DIST_DIRECTORY, target),
      outputFile: path.join(ARTIFACTS_DIRECTORY, artifactFileName(target, version)),
    });
    console.log(
      `Packaged ${target} (${fileCount} files) → ${path.relative(PROJECT_ROOT, outputFile)}`,
    );
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
