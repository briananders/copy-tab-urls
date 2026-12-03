/**
 * Build unpacked extensions into `dist/<browser>/`.
 *
 * Usage: node scripts/build.js [--target all|chrome|edge|firefox|safari[,…]]
 */

import path from 'node:path';
import { buildTarget } from './lib/build.js';
import {
  DIST_DIRECTORY,
  MANIFESTS_DIRECTORY,
  PROJECT_ROOT,
  SOURCE_DIRECTORY,
  readPackageVersion,
} from './lib/paths.js';
import { parseTargetArguments } from './lib/targets.js';

/**
 * Build every requested target and print where each one went.
 *
 * @param {string[]} argv - Command-line arguments after the script name.
 * @returns {Promise<void>}
 */
async function main(argv) {
  const targets = parseTargetArguments(argv);
  const version = await readPackageVersion();
  for (const target of targets) {
    const { outputDir } = await buildTarget({
      target,
      sourceDir: SOURCE_DIRECTORY,
      manifestsDir: MANIFESTS_DIRECTORY,
      outputRoot: DIST_DIRECTORY,
      version,
    });
    console.log(`Built ${target} ${version} → ${path.relative(PROJECT_ROOT, outputDir)}`);
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
