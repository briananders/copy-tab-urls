/**
 * Render `assets/icon.svg` to the PNG sizes the manifest uses. Run with
 * `npm run icons` after editing the SVG, then commit the PNGs; the build
 * itself does not need a browser.
 */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from '@playwright/test';
import { PROJECT_ROOT, SOURCE_DIRECTORY } from './lib/paths.js';

/** Icon sizes, in pixels, referenced by `manifests/base.json`. */
const ICON_SIZES = [16, 32, 48, 128];

/**
 * Render the SVG at every size and write `src/icons/icon-<size>.png`.
 *
 * @returns {Promise<void>}
 */
async function renderIcons() {
  const svg = await readFile(path.join(PROJECT_ROOT, 'assets/icon.svg'), 'utf8');
  const browser = await chromium.launch();
  try {
    for (const size of ICON_SIZES) {
      const page = await browser.newPage({
        viewport: { width: size, height: size },
        deviceScaleFactor: 1,
      });
      const sizedSvg = svg.replace(/width="\d+" height="\d+"/, `width="${size}" height="${size}"`);
      await page.setContent(
        `<style>html,body{margin:0;background:transparent}svg{display:block}</style>${sizedSvg}`,
      );
      const outputFile = path.join(SOURCE_DIRECTORY, 'icons', `icon-${size}.png`);
      await page.screenshot({ path: outputFile, omitBackground: true });
      await page.close();
      console.log(`Wrote ${path.relative(PROJECT_ROOT, outputFile)}`);
    }
  } finally {
    await browser.close();
  }
}

await renderIcons();
