import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test as base, chromium, expect } from '@playwright/test';

/** The unpacked Chrome build produced by `npm run build:chrome`. */
const EXTENSION_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../dist/chrome',
);

/** Origin of the fake websites the tests open as tabs. */
const SITE_ORIGIN = 'https://site.test';

/** Fake pages served for {@link SITE_ORIGIN}, keyed by path. */
const SITE_PAGES = {
  '/batman': 'Batman: The Animated Series',
  '/coheed': 'Coheed and Cambria [Official]',
  '/raiders': 'Raiders of the Lost Ark (1981)',
  '/volta': 'The Mars Volta & Friends',
};

const test = base.extend({
  /**
   * A Chromium profile with the built extension loaded, fake websites routed
   * to {@link SITE_PAGES}, and clipboard access granted to those websites.
   *
   * @param {{ browserName: string }} fixtures - Built-in Playwright fixtures.
   * @param {(context: import('@playwright/test').BrowserContext) => Promise<void>} use - Hands the context to the test.
   * @returns {Promise<void>}
   */
  context: async ({ browserName }, use) => {
    expect(browserName).toBe('chromium');
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      args: [`--disable-extensions-except=${EXTENSION_PATH}`, `--load-extension=${EXTENSION_PATH}`],
    });
    await context.route(`${SITE_ORIGIN}/**`, (route) => {
      const { pathname } = new URL(route.request().url());
      return route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><title>${SITE_PAGES[pathname] ?? 'Unknown'}</title><p>${pathname}</p>`,
      });
    });
    await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: SITE_ORIGIN });
    await use(context);
    await context.close();
  },
  /**
   * The installed extension's id, read from Chromium's extension manager.
   *
   * @param {{ context: import('@playwright/test').BrowserContext }} fixtures - The context fixture.
   * @param {(extensionId: string) => Promise<void>} use - Hands the id to the test.
   * @returns {Promise<void>}
   */
  extensionId: async ({ context }, use) => {
    const page = await context.newPage();
    await page.goto('chrome://extensions/');
    const extensions = await page.evaluate(() => chrome.management.getAll());
    await page.close();
    const extension = extensions.find((candidate) => candidate.name === 'Copy Tab URLs');
    expect(extension, 'the extension should be installed').toBeDefined();
    await use(extension.id);
  },
});

/**
 * Open each fake site in its own tab of the current window.
 *
 * @param {import('@playwright/test').BrowserContext} context - Browser context.
 * @param {string[]} pathnames - Paths from {@link SITE_PAGES}.
 * @returns {Promise<import('@playwright/test').Page[]>} One page per path, in tab order.
 */
async function openSites(context, pathnames) {
  const pages = [];
  for (const pathname of pathnames) {
    const page = await context.newPage();
    await page.goto(`${SITE_ORIGIN}${pathname}`);
    pages.push(page);
  }
  return pages;
}

/**
 * Open the popup page in a tab and collect any errors it throws.
 *
 * @param {import('@playwright/test').BrowserContext} context - Browser context.
 * @param {string} extensionId - Installed extension id.
 * @returns {Promise<{ popup: import('@playwright/test').Page, errors: string[] }>} Popup and error log.
 */
async function openPopupTab(context, extensionId) {
  const popup = await context.newPage();
  const errors = [];
  popup.on('pageerror', (error) => errors.push(error.message));
  popup.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await popup.goto(`chrome-extension://${extensionId}/popup/popup.html`);
  await waitForCopy(popup);
  return { popup, errors };
}

/**
 * Wait until the popup has finished its copy attempt.
 *
 * @param {import('@playwright/test').Page} popup - Popup page.
 * @returns {Promise<void>}
 */
async function waitForCopy(popup) {
  await expect(popup.locator('#status')).not.toHaveAttribute('data-tone', 'pending');
}

/**
 * Save settings through the extension's own storage, as the options page would.
 *
 * @param {import('@playwright/test').Page} extensionPage - Any page of the extension.
 * @param {Record<string, unknown>} settings - Settings to store.
 * @returns {Promise<void>}
 */
async function saveSettings(extensionPage, settings) {
  await extensionPage.evaluate((value) => chrome.storage.sync.set({ settings: value }), settings);
}

/**
 * Multi-select tabs the way a user Shift/Ctrl-clicks them. The popup tab is
 * listed first so it stays the active, focused tab.
 *
 * @param {import('@playwright/test').Page} popup - Popup page (an extension page).
 * @param {string[]} urls - URLs of the other tabs to select.
 * @returns {Promise<void>}
 */
async function selectTabs(popup, urls) {
  await popup.evaluate(async (urlsToSelect) => {
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const popupTab = tabs.find((tab) => tab.url === location.href);
    const selected = tabs.filter((tab) => urlsToSelect.includes(tab.url));
    await chrome.tabs.highlight({
      windowId: popupTab.windowId,
      tabs: [popupTab.index, ...selected.map((tab) => tab.index)],
    });
  }, urls);
}

/**
 * Read the system clipboard from a web page that has clipboard permission.
 *
 * @param {import('@playwright/test').Page} page - A {@link SITE_ORIGIN} page.
 * @returns {Promise<Record<string, string>>} Clipboard contents keyed by MIME type.
 */
async function readClipboard(page) {
  await page.bringToFront();
  return page.evaluate(async () => {
    const contents = {};
    for (const item of await navigator.clipboard.read()) {
      for (const type of item.types) {
        contents[type] = await (await item.getType(type)).text();
      }
    }
    return contents;
  });
}

test('loads without errors and copies the selected tabs when the popup opens', async ({
  context,
  extensionId,
}) => {
  const [batman, , raiders] = await openSites(context, ['/batman', '/coheed', '/raiders']);
  const { popup, errors } = await openPopupTab(context, extensionId);
  await saveSettings(popup, { webPagesOnly: true });
  await selectTabs(popup, [`${SITE_ORIGIN}/batman`, `${SITE_ORIGIN}/raiders`]);

  await popup.reload();
  await waitForCopy(popup);

  await expect(popup.locator('#status')).toHaveText('Copied 2 URLs');
  await expect(popup.locator('#status-detail')).toHaveText('1 non-web page skipped');
  await expect(popup.locator('#preview')).toHaveValue(
    `${SITE_ORIGIN}/batman\n${SITE_ORIGIN}/raiders`,
  );
  expect(await readClipboard(raiders)).toEqual({
    'text/plain': `${SITE_ORIGIN}/batman\n${SITE_ORIGIN}/raiders`,
  });
  expect(errors).toEqual([]);
  expect(batman.url()).toBe(`${SITE_ORIGIN}/batman`);
});

test('includes browser and extension pages unless "web pages only" is on', async ({
  context,
  extensionId,
}) => {
  const [coheed] = await openSites(context, ['/coheed']);
  const { popup } = await openPopupTab(context, extensionId);
  await selectTabs(popup, [`${SITE_ORIGIN}/coheed`]);

  await popup.reload();
  await waitForCopy(popup);

  expect((await readClipboard(coheed))['text/plain']).toBe(
    `${SITE_ORIGIN}/coheed\nchrome-extension://${extensionId}/popup/popup.html`,
  );
});

test('switching to Markdown re-copies with titles and remembers the choice', async ({
  context,
  extensionId,
}) => {
  const [coheed] = await openSites(context, ['/coheed', '/raiders']);
  const { popup } = await openPopupTab(context, extensionId);
  await saveSettings(popup, { webPagesOnly: true });
  await selectTabs(popup, [`${SITE_ORIGIN}/coheed`, `${SITE_ORIGIN}/raiders`]);
  await popup.reload();
  await waitForCopy(popup);

  await popup.locator('#format-select').selectOption('markdown');
  await expect(popup.locator('#preview')).toHaveValue(/^- \[Coheed/);
  await waitForCopy(popup);

  const expectedMarkdown = [
    `- [Coheed and Cambria \\[Official\\]](${SITE_ORIGIN}/coheed)`,
    `- [Raiders of the Lost Ark (1981)](${SITE_ORIGIN}/raiders)`,
  ].join('\n');
  expect((await readClipboard(coheed))['text/plain']).toBe(expectedMarkdown);

  await popup.bringToFront();
  await popup.reload();
  await waitForCopy(popup);
  await expect(popup.locator('#format-select')).toHaveValue('markdown');
});

test('rich text puts clickable HTML links and a plain-text fallback on the clipboard', async ({
  context,
  extensionId,
}) => {
  const [volta] = await openSites(context, ['/volta']);
  const { popup } = await openPopupTab(context, extensionId);
  await saveSettings(popup, { format: 'richText', webPagesOnly: true });
  await selectTabs(popup, [`${SITE_ORIGIN}/volta`]);

  await popup.reload();
  await waitForCopy(popup);

  const clipboard = await readClipboard(volta);
  expect(clipboard['text/plain']).toBe(`The Mars Volta & Friends\n${SITE_ORIGIN}/volta`);
  expect(clipboard['text/html']).toContain(
    `<a href="${SITE_ORIGIN}/volta">The Mars Volta &amp; Friends</a>`,
  );
});

test('"Whole window" copies every tab, deduplicated, in tab order', async ({
  context,
  extensionId,
}) => {
  const [first] = await openSites(context, ['/volta', '/batman', '/volta', '/coheed']);
  const { popup } = await openPopupTab(context, extensionId);
  await saveSettings(popup, { webPagesOnly: true });
  await popup.reload();
  await waitForCopy(popup);

  await popup.locator('#scope-select').selectOption('window');
  await expect(popup.locator('#status')).toHaveText('Copied 3 URLs');

  await expect(popup.locator('#status-detail')).toHaveText(
    '1 duplicate removed · 2 non-web pages skipped',
  );
  expect((await readClipboard(first))['text/plain']).toBe(
    [`${SITE_ORIGIN}/volta`, `${SITE_ORIGIN}/batman`, `${SITE_ORIGIN}/coheed`].join('\n'),
  );
});

test('the options page saves settings that the popup then uses', async ({
  context,
  extensionId,
}) => {
  const [batman] = await openSites(context, ['/batman']);
  const options = await context.newPage();
  await options.goto(`chrome-extension://${extensionId}/options/options.html`);
  const assignedShortcut = await options.evaluate(async () => {
    const commands = await chrome.commands.getAll();
    return commands.find((command) => command.name === '_execute_action')?.shortcut;
  });
  await expect(options.locator('#shortcut')).toHaveText(assignedShortcut || 'Not set');

  await options.getByLabel('Spreadsheet rows').check();
  await expect(options.locator('#save-status')).toHaveText('Saved');
  await options.getByLabel('Web pages only').check();
  await expect(options.getByLabel('Web pages only')).toBeChecked();
  await options.close();

  const { popup } = await openPopupTab(context, extensionId);
  await selectTabs(popup, [`${SITE_ORIGIN}/batman`]);
  await popup.reload();
  await waitForCopy(popup);

  await expect(popup.locator('#format-select')).toHaveValue('tsv');
  expect((await readClipboard(batman))['text/plain']).toBe(
    `Batman: The Animated Series\t${SITE_ORIGIN}/batman`,
  );
});
