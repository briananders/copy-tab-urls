/**
 * Generate the Xcode project that wraps the Safari build. macOS with Xcode
 * installed is required. Run `npm run safari:xcode`, which builds first.
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { DIST_DIRECTORY, PROJECT_ROOT, SAFARI_PROJECT_DIRECTORY } from './lib/paths.js';
import { SAFARI_APP_DEFAULTS, buildSafariConverterArguments } from './lib/safari.js';

/**
 * Run Apple's converter, or explain why it cannot run here.
 *
 * @returns {number} Process exit code.
 */
function main() {
  if (process.platform !== 'darwin') {
    console.error('The Safari Xcode project can only be generated on macOS with Xcode installed.');
    return 1;
  }
  const converterArguments = buildSafariConverterArguments({
    sourceDir: path.join(DIST_DIRECTORY, 'safari'),
    projectDir: SAFARI_PROJECT_DIRECTORY,
    ...SAFARI_APP_DEFAULTS,
  });
  const result = spawnSync('xcrun', converterArguments, { stdio: 'inherit' });
  if (result.status === 0) {
    console.log(`Xcode project → ${path.relative(PROJECT_ROOT, SAFARI_PROJECT_DIRECTORY)}`);
  }
  return result.status ?? 1;
}

process.exitCode = main();
