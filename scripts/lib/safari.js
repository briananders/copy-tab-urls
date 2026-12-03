/**
 * Wrapping the Safari build in an Xcode project. Safari only installs web
 * extensions that ship inside a macOS or iOS app; Apple's
 * `safari-web-extension-converter` generates that app.
 *
 * @module safari
 */

/** Default name and bundle identifier of the wrapper app. */
export const SAFARI_APP_DEFAULTS = Object.freeze({
  appName: 'Copy Tab URLs',
  bundleIdentifier: 'com.briananders.copy-tab-urls',
});

/**
 * Build the `xcrun` arguments that generate the Xcode project.
 *
 * @param {object} options - Converter inputs.
 * @param {string} options.sourceDir - Built Safari extension (`dist/safari`).
 * @param {string} options.projectDir - Where to write the Xcode project.
 * @param {string} options.appName - Wrapper app name.
 * @param {string} options.bundleIdentifier - Wrapper app bundle identifier.
 * @returns {string[]} Arguments for `xcrun`.
 */
export function buildSafariConverterArguments({
  sourceDir,
  projectDir,
  appName,
  bundleIdentifier,
}) {
  return [
    'safari-web-extension-converter',
    sourceDir,
    '--project-location',
    projectDir,
    '--app-name',
    appName,
    '--bundle-identifier',
    bundleIdentifier,
    '--swift',
    '--no-open',
    '--no-prompt',
    '--force',
  ];
}
