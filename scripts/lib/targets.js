/**
 * Browser build targets and command-line parsing for choosing them.
 *
 * To add a browser: add its name here and create `manifests/<name>.json`
 * (use `{}` if it needs no overrides).
 *
 * @module targets
 */

/** Every browser the build produces a folder for. */
export const BUILD_TARGETS = Object.freeze(['chrome', 'edge', 'firefox', 'safari']);

/**
 * Targets that get a store-ready zip. Safari is published through an Xcode
 * app instead; see `npm run safari:xcode`.
 */
export const STORE_PACKAGE_TARGETS = Object.freeze(['chrome', 'edge', 'firefox']);

/** Keyword selecting every target. */
const ALL_TARGETS = 'all';

/**
 * Turn a `--target` value into a list of targets.
 *
 * @param {string} value - `all`, a target name, or a comma-separated list of names.
 * @returns {string[]} Targets in the order given, without repeats.
 * @throws {Error} For an unknown or empty target name.
 */
export function resolveTargets(value) {
  if (value === ALL_TARGETS) {
    return [...BUILD_TARGETS];
  }
  const requested = value.split(',').map((name) => name.trim());
  for (const name of requested) {
    if (!BUILD_TARGETS.includes(name)) {
      const validNames = [ALL_TARGETS, ...BUILD_TARGETS].join(', ');
      throw new Error(`Unknown build target "${name}". Use one of: ${validNames}`);
    }
  }
  return [...new Set(requested)];
}

/**
 * Read the targets from command-line arguments.
 *
 * @param {string[]} argv - Arguments after the script name.
 * @returns {string[]} Targets to build; every target when none is given.
 * @throws {Error} For unknown arguments or a missing `--target` value.
 */
export function parseTargetArguments(argv) {
  let targetValue = ALL_TARGETS;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--target') {
      const next = argv[index + 1];
      if (next === undefined) {
        throw new Error('Missing value for --target');
      }
      targetValue = next;
      index += 1;
    } else if (argument.startsWith('--target=')) {
      targetValue = argument.slice('--target='.length);
    } else {
      throw new Error(`Unknown argument: ${argument}`);
    }
  }
  return resolveTargets(targetValue);
}
