# Copy Tab URLs

A browser extension that copies the URLs of your selected tabs to the clipboard in a format that pastes cleanly into chat, email, docs, spreadsheets, and code.

Select 30 tabs, click the toolbar button (or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd>), and the links are on your clipboard.

## Contents

- [Features](#features)
- [Supported browsers](#supported-browsers)
- [Quick start](#quick-start)
- [Project layout](#project-layout)
- [npm scripts](#npm-scripts)
- [Building](#building)
- [Testing](#testing)
- [Trying it in a browser](#trying-it-in-a-browser)
- [Releasing and publishing](#releasing-and-publishing)
- [Permissions](#permissions)
- [Architecture](#architecture)
- [API reference](#api-reference)
- [Extending the extension](#extending-the-extension)
- [Troubleshooting](#troubleshooting)
- [License](#license)

## Features

- **Copies on open.** Opening the popup copies immediately; the popup shows what was copied and lets you change it.
- **Selected tabs or whole window.** Copy the tabs you Shift-clicked or Ctrl/⌘-clicked, or every tab in the window.
- **Six formats.** Your last choice is remembered.

  | Format              | Example output                                                                  | Best for                          |
  | ------------------- | ------------------------------------------------------------------------------- | --------------------------------- |
  | URLs only (default) | `https://www.nin.com/`                                                          | Anywhere: Slack, email, terminals |
  | Titles and URLs     | `Nine Inch Nails`<br>`https://www.nin.com/`                                     | Messages people will skim         |
  | Markdown links      | `- [Nine Inch Nails](https://www.nin.com/)`                                     | GitHub, Notion, Obsidian          |
  | Rich text links     | <a href="https://www.nin.com/">Nine Inch Nails</a> (HTML + plain-text fallback) | Google Docs, Gmail, Outlook, Word |
  | Spreadsheet rows    | `Nine Inch Nails⇥https://www.nin.com/`                                          | Google Sheets, Excel, Numbers     |
  | JSON                | `[{ "title": "Nine Inch Nails", "url": "https://www.nin.com/" }]`               | Scripts and developer tools       |

- **Clean-up.** Removes duplicate URLs (on by default) and can skip non-web pages such as `chrome://`, `about:`, extension pages, and local files.
- **Privacy.** The extension writes to the system clipboard. It sends no tab data to a server. See [PRIVACY.md](PRIVACY.md).

Review the preview before sharing links. Addresses can include private filenames, search terms and signed query strings. Enable Web pages only to omit local files and internal browser pages.

Markdown and rich text create clickable links only for HTTP and HTTPS. Other addresses remain readable as literal text. Markdown escapes angle brackets in titles so a title such as `<draft>` survives rendering. Spreadsheet rows flatten tabs and line breaks and prefix formula-like cells with an apostrophe, including full-width prefixes. Spreadsheet importers differ, so use JSON for exact data exchange.

## Supported browsers

| Browser                                 | Build target | Minimum version   | How it is verified                                    |
| --------------------------------------- | ------------ | ----------------- | ----------------------------------------------------- |
| Chrome (and Brave, Opera, Vivaldi, Arc) | `chrome`     | Current stable    | End-to-end tests drive the real extension in Chromium |
| Microsoft Edge                          | `edge`       | Current stable    | Same Chromium code path as Chrome                     |
| Firefox (desktop and Android)           | `firefox`    | 140 (Android 142) | Mozilla's `web-ext lint` with warnings as errors      |
| Safari (macOS)                          | `safari`     | Not yet pinned    | Manual: requires macOS and Xcode                      |

Every target ships the same code; only `manifest.json` differs. Firefox's minimum is 140 because that is the first version that understands the `data_collection_permissions` key Mozilla now requires.

## Quick start

Requirements: [Node.js](https://nodejs.org/) 26.13.1 or newer (see `.nvmrc`) and npm.

```sh
git clone https://github.com/briananders/copy-tab-urls.git
cd copy-tab-urls
nvm use                                  # optional: switch to the Node version in .nvmrc
npm install
npx playwright install chromium          # once, for the end-to-end tests
npm run build                            # writes dist/chrome, dist/edge, dist/firefox, dist/safari
npm test                                 # unit, DOM, and build tests
```

Then [load `dist/chrome` in Chrome](#chrome-edge-brave-opera-vivaldi).

## Project layout

```
.
├── src/                      Extension source. Ships to every browser as-is (no bundler).
│   ├── lib/                  Browser-independent logic, fully unit tested.
│   │   ├── browser-api.js    Finds the `browser` or `chrome` namespace.
│   │   ├── tabs.js           Queries tabs and converts them to { title, url } links.
│   │   ├── link-filters.js   De-duplication and the web-pages-only filter.
│   │   ├── formatters.js     The six clipboard formats and the format registry.
│   │   ├── settings.js       Defaults, validation, and storage of user settings.
│   │   ├── prepare-copy.js   Tabs → filtered links → clipboard payload.
│   │   ├── clipboard.js      Writes text/HTML with the Clipboard API or execCommand fallback.
│   │   ├── messages.js       Every user-facing string and status message.
│   │   └── dom.js            Small DOM helpers.
│   ├── popup/                Toolbar popup: HTML, CSS, entry point, and view logic.
│   ├── options/              Settings page: HTML, CSS, entry point, and view logic.
│   ├── styles/theme.css      Shared design tokens (light and dark).
│   └── icons/                PNG icons rendered from assets/icon.svg.
├── manifests/                base.json plus one override per browser.
├── scripts/                  Build, package, icon, and Safari tooling.
│   └── lib/                  Tested build logic used by the scripts.
├── test/
│   ├── unit/                 Pure logic (Node environment).
│   ├── dom/                  Popup and options pages against the real HTML (jsdom).
│   ├── build/                Build, manifest, and packaging pipeline.
│   ├── e2e/                  Playwright: loads dist/chrome into Chromium.
│   └── helpers/              Fake browser APIs and test utilities.
├── assets/icon.svg           Icon source.
├── .github/                  CI, release workflow, and Dependabot.
├── dist/                     Build output (git-ignored).
└── artifacts/                Store zips (git-ignored).
```

## npm scripts

| Script                  | What it does                                                                                        |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| `npm run build`         | Builds every target into `dist/<browser>/` and zips Chrome, Edge, and Firefox into `artifacts/`.    |
| `npm run build:chrome`  | Builds one target. Also `build:edge`, `build:firefox`, `build:safari`.                              |
| `npm run dev`           | Rebuilds every target whenever `src/` or `manifests/` changes.                                      |
| `npm run start:chrome`  | Builds, then launches Chrome with the extension loaded (via `web-ext`).                             |
| `npm run start:firefox` | Builds, then launches Firefox with the extension loaded and live reload.                            |
| `npm test`              | Runs unit, DOM, and build tests once.                                                               |
| `npm run test:watch`    | Re-runs tests on save.                                                                              |
| `npm run test:coverage` | Runs tests and fails below 100% line, branch, function, or statement coverage.                      |
| `npm run test:e2e`      | Builds Chrome, then runs the Playwright suite against the real extension.                           |
| `npm run lint`          | ESLint, including the rule that every named function has a JSDoc comment.                           |
| `npm run lint:firefox`  | Builds Firefox, then runs Mozilla's add-on linter with warnings treated as errors.                  |
| `npm run typecheck`     | Type-checks `src/` and `scripts/` from their JSDoc annotations with TypeScript.                     |
| `npm run format`        | Formats everything with Prettier. `format:check` only reports.                                      |
| `npm run check`         | Everything CI runs: lint, format check, type-check, coverage, Firefox lint, e2e.                    |
| `npm run package`       | Alias for `npm run build`.                                                                          |
| `npm run prepare`       | Configures git to use the project's hooks in `scripts/hooks/`. Runs automatically on `npm install`. |
| `npm run safari:xcode`  | macOS only: builds Safari, then generates the Xcode wrapper project in `safari-xcode/`.             |
| `npm run icons`         | Re-renders `src/icons/*.png` from `assets/icon.svg`.                                                |

## Building

```sh
npm run build                                  # all targets + artifacts/*.zip for store uploads
node scripts/build.js --target firefox         # one target, no zip
node scripts/build.js --target chrome,firefox  # several, no zips
```

Each build:

1. Deletes `dist/<target>/`.
2. Copies `src/`, skipping dotfiles such as `.DS_Store`.
3. Writes `manifest.json`: `manifests/base.json` deep-merged with `manifests/<target>.json`, stamped with the version from `package.json`.
4. Verifies the output. Every file the manifest names, and every `src`, `href`, `import`, and CSS `url()` reference, must exist. A missing file fails the build with a list of what is broken.

There is no bundler. Pages load native ES modules, so the code you debug in the browser is the code in `src/`, and Firefox reviewers do not need a separate source upload.

## Testing

The project was built test-first. Every behaviour has a test that was written, seen to fail, and then made to pass.

| Layer        | Location       | Runs in                    | Covers                                                                 |
| ------------ | -------------- | -------------------------- | ---------------------------------------------------------------------- |
| Unit         | `test/unit/`   | Node                       | Formatting and escaping, filters, settings, clipboard fallbacks, tabs  |
| DOM          | `test/dom/`    | jsdom, against real HTML   | Popup and options behaviour, error states, race conditions             |
| Build        | `test/build/`  | Node, in temporary folders | Manifest merging, build verification, deterministic zips, store limits |
| End-to-end   | `test/e2e/`    | Chromium via Playwright    | The built extension in a real browser, reading the real clipboard      |
| Firefox lint | `web-ext lint` | Mozilla's add-on linter    | The Firefox manifest and code against AMO's rules                      |

```sh
npm test                 # fast suite, about 2 seconds
npm run test:coverage    # same, enforcing 100% coverage; HTML report in coverage/
npm run test:e2e         # real browser
npm run check            # everything, as CI runs it
```

Coverage is measured on `src/` and `scripts/lib/`. The two entry files (`src/popup/popup.js` and `src/options/options.js`) are excluded because they only pass real browser globals to tested code; the end-to-end suite runs them.

Test conventions:

- Inputs and expected outputs are written out literally, not computed with the code under test.
- Browser APIs are faked in `test/helpers/fake-browser.js`. The fake `tabs.query()` returns tabs unsorted and throws on filters it does not understand, so code cannot rely on behaviour real browsers do not promise.
- DOM tests load the shipping HTML files, so a renamed element id fails a test.

## Trying it in a browser

Run `npm run build` (or `npm run dev` to rebuild on save) first. After a rebuild, reload the extension in the browser.

### Chrome, Edge, Brave, Opera, Vivaldi

1. Open `chrome://extensions` (Edge: `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose `dist/chrome` (or `dist/edge`).
4. Pin **Copy Tab URLs** from the puzzle-piece menu.
5. Shift-click a few tabs and click the icon.

Or run `npm run start:chrome` to launch a fresh profile with the extension loaded.

To change the keyboard shortcut, open `chrome://extensions/shortcuts`.

### Firefox

`npm run start:firefox` launches Firefox with the extension and reloads it when `dist/firefox` changes. Run `npm run dev` alongside it for a live-edit loop.

Manually: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and choose `dist/firefox/manifest.json`. Temporary add-ons are removed when Firefox quits. Change the shortcut from `about:addons` → gear menu → **Manage Extension Shortcuts**.

### Safari

Safari only runs web extensions packaged inside a Mac app, so this needs macOS and Xcode.

1. `npm run safari:xcode` builds `dist/safari` and runs Apple's `safari-web-extension-converter`, which writes an Xcode project to `safari-xcode/`. The project points at `dist/safari`, so later rebuilds are picked up without regenerating it.
2. Open the project in Xcode and run the macOS app scheme.
3. In Safari, enable the developer features (Settings → Advanced → **Show features for web developers**), then allow unsigned extensions (Settings → Developer → **Allow unsigned extensions**).
4. Enable **Copy Tab URLs** in Settings → Extensions.

The converter flags in `scripts/lib/safari.js` and the Safari menu names above have not been tested from this repository's CI. Check them against Apple's current documentation if a step fails. Safari's support for multi-selecting tabs is also more limited than Chrome's and Firefox's; if only one tab is copied, switch **Tabs** to **Whole window**.

## Releasing and publishing

### Versioning

`package.json` is the single source of truth. The build stamps its version into every manifest. Browsers accept only one to four dot-separated integers, so pre-release versions such as `1.2.0-beta.1` fail the build on purpose.

A pre-commit hook in `scripts/hooks/pre-commit` bumps the patch version automatically on every commit, so each commit carries a unique version number. The hook is activated by `npm install` (via the `prepare` script) and skips the bump when `npm version` is already driving the commit.

For a minor or major release, use `npm version` directly — the hook detects it and stands aside:

```sh
npm version minor          # bumps package.json, commits, and tags v1.2.0
git push --follow-tags     # the Release workflow takes it from here
```

Update `CHANGELOG.md` before bumping.

### Automated GitHub release

Pushing a `v*` tag runs `.github/workflows/release.yml`, which checks that the tag matches `package.json`, runs `npm run check`, packages the zips, and attaches them to a GitHub release. Store submission is still manual, because each store needs its own account and review.

To package by hand: `npm run package` writes `artifacts/copy-tab-urls-<target>-<version>.zip`. Zips are deterministic (sorted entries, fixed timestamps), so the same source gives byte-identical files.

### Chrome Web Store

1. Register at the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole) (one-time fee).
2. **New item** → upload `artifacts/copy-tab-urls-chrome-<version>.zip`.
3. Fill in the listing with at least one 1280×800 screenshot and the 128×128 icon from `src/icons/icon-128.png`.
4. Under **Privacy practices**, give the single purpose ("Copy the URLs of the user's selected tabs to the clipboard"), paste the justifications from [Permissions](#permissions), certify that no user data is collected, and link to `PRIVACY.md`.
5. Submit for review. For updates, upload the new zip to the same item.

### Microsoft Edge Add-ons

1. Register at [Microsoft Partner Center](https://partner.microsoft.com/dashboard/microsoftedge) (free).
2. Create a new extension, upload `artifacts/copy-tab-urls-edge-<version>.zip`, and reuse the Chrome listing text and permission justifications.

### Firefox Add-ons (AMO)

1. Sign in at the [Add-on Developer Hub](https://addons.mozilla.org/developers/).
2. **Submit a New Add-on** → upload `artifacts/copy-tab-urls-firefox-<version>.zip`. Source code upload is not needed, because nothing is minified or bundled.
3. The add-on id `copy-tab-urls@briananders` in `manifests/firefox.json` identifies the listing permanently. Do not change it after the first submission.

Use the website for the first submission, because AMO needs listing details (categories, summary, license) that it collects there. Later versions can be signed and submitted from the command line with API credentials from AMO:

```sh
npm run build:firefox
npx web-ext sign --source-dir dist/firefox --channel listed --api-key "$AMO_JWT_ISSUER" --api-secret "$AMO_JWT_SECRET"
```

### Safari (App Store)

Requires the paid Apple Developer Program. Generate the project with `npm run safari:xcode`, set your team and bundle identifier in Xcode (the default, `com.briananders.copy-tab-urls`, is in `scripts/lib/safari.js`), then **Product → Archive** and distribute to App Store Connect.

## Permissions

The extension requests three permissions and no host permissions. These justifications are written for store review forms.

| Permission       | Why it is needed                                                                                                                                                                                                            |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `tabs`           | Reading the URL and title of the tabs the user selected. Without it browsers hide tab URLs. Browsers describe this permission as "Read your browsing history". The extension reads tabs only when the user opens the popup. |
| `clipboardWrite` | Writing the formatted links to the clipboard, including the `execCommand` fallback.                                                                                                                                         |
| `storage`        | Remembering the chosen format and options, synced through the browser account.                                                                                                                                              |

## Architecture

```
popup.js ──► popup-view.js ──► settings.js ──► storage.sync
   │               │
   │               ├──► prepare-copy.js ──► tabs.js ─────────► tabs.query()
   │               │          ├──────────► link-filters.js
   │               │          └──────────► formatters.js
   │               └──► messages.js
   └──► clipboard.js ──► navigator.clipboard / execCommand('copy')
```

- **No background script.** All work happens in the popup, which has a document (needed for the clipboard) and the user's click as the trigger. This one code path works in Chrome, Firefox, and Safari. Chrome's service workers have no clipboard access, so a background-driven copy would need a separate offscreen document for Chrome alone.
- **Dependency injection.** Modules receive the browser API, document, and clipboard writer as arguments. Entry files are two lines that pass the real ones; tests pass fakes.
- **Pure core.** `formatters.js`, `link-filters.js`, and `messages.js` do no I/O.
- **One string table.** All UI text is in `messages.js` or the format and scope registries, ready for translation.
- **Settings are normalized on every read.** Corrupt, outdated, or unknown stored values fall back to defaults, so a bad value cannot break copying.

## API reference

Every function carries a full JSDoc comment in the source, and `npm run typecheck` checks those annotations. This is a summary.

### Types

```js
/** @typedef {{ title: string, url: string }} TabLink */
/** @typedef {{ text: string, html?: string }} ClipboardPayload */
/** @typedef {{ format: string, scope: string, deduplicate: boolean, webPagesOnly: boolean }} Settings */
```

### `src/lib/browser-api.js`

| Export                        | Description                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------------- |
| `getBrowserApi(globalScope?)` | Returns `browser` if it has `runtime`, otherwise `chrome`. Throws outside an extension. |

### `src/lib/tabs.js`

| Export                            | Description                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `TAB_SCOPES`                      | `{ SELECTED: 'selected', WINDOW: 'window' }`                                                                  |
| `TAB_SCOPE_OPTIONS`               | `[{ id, label }]` in display order.                                                                           |
| `isTabScope(value)`               | `true` for a known scope.                                                                                     |
| `buildTabQuery(scope)`            | The `tabs.query()` filter for a scope. Throws `RangeError` for unknown scopes.                                |
| `queryTabs(tabsApi, scope)`       | Tabs in tab-strip order, without Firefox's hidden tabs.                                                       |
| `toTabLink(tab)`                  | `{ title, url }` with whitespace collapsed; the URL stands in for a missing title. `null` if there is no URL. |
| `collectTabLinks(tabsApi, scope)` | `queryTabs` + `toTabLink`, dropping tabs without a URL.                                                       |

### `src/lib/link-filters.js`

| Export                                              | Description                                                   |
| --------------------------------------------------- | ------------------------------------------------------------- |
| `isWebUrl(url)`                                     | `true` for well-formed `http:` and `https:` URLs with a host. |
| `removeDuplicateLinks(links)`                       | Keeps the first link for each exact URL.                      |
| `filterLinks(links, { deduplicate, webPagesOnly })` | `{ links, duplicatesRemoved, nonWebPagesRemoved }`            |

### `src/lib/formatters.js`

| Export                        | Description                                                                                        |
| ----------------------------- | -------------------------------------------------------------------------------------------------- |
| `FORMAT_IDS`                  | `URLS`, `TITLE_AND_URL`, `MARKDOWN`, `RICH_TEXT`, `TSV`, `JSON`. Stored in settings; never rename. |
| `DEFAULT_FORMAT_ID`           | `'urls'`                                                                                           |
| `FORMATS`                     | Frozen registry: `[{ id, label, description, format(links) → ClipboardPayload }]`.                 |
| `isFormatId(value)`           | `true` for a registered id.                                                                        |
| `getFormat(id)`               | The definition. Throws `RangeError` for unknown ids.                                               |
| `formatLinks(links, id)`      | The `ClipboardPayload` for a format.                                                               |
| `formatAsUrlList(links)`      | One URL per line.                                                                                  |
| `formatAsTitleAndUrl(links)`  | Title line, URL line, blank line between pages.                                                    |
| `formatAsMarkdownList(links)` | `- [Title](url)` lines.                                                                            |
| `formatAsHtmlList(links)`     | `<ul>` of escaped anchors.                                                                         |
| `formatAsTsv(links)`          | `title<TAB>url` rows.                                                                              |
| `formatAsJson(links)`         | Pretty-printed `[{ title, url }]`.                                                                 |
| `escapeHtml(text)`            | Escapes `& < > " '`.                                                                               |
| `escapeMarkdownText(text)`    | Escapes `\ [ ] < >` and joins lines.                                                               |
| `escapeMarkdownUrl(url)`      | Percent-encodes space, `( ) < >`.                                                                  |

### `src/lib/settings.js`

| Export                               | Description                                                                      |
| ------------------------------------ | -------------------------------------------------------------------------------- |
| `DEFAULT_SETTINGS`                   | `{ format: 'urls', scope: 'selected', deduplicate: true, webPagesOnly: false }`  |
| `SETTINGS_STORAGE_KEY`               | `'settings'`                                                                     |
| `normalizeSettings(raw)`             | Complete, valid settings from any value.                                         |
| `getSettingsStorageArea(browserApi)` | `storage.sync`, or `storage.local` as a fallback.                                |
| `loadSettings(storageArea)`          | Saved settings; defaults (with a console warning) if storage fails.              |
| `saveSettings(storageArea, changes)` | Merges valid changes, saves, and returns the result. Rejects if the write fails. |

### `src/lib/prepare-copy.js`

| Export                               | Description                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------- |
| `prepareCopy({ tabsApi, settings })` | `{ payload, linkCount, tabCount, duplicatesRemoved, nonWebPagesRemoved, settings }` |

### `src/lib/clipboard.js`

| Export                                    | Description                                                                                                 |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `writeToClipboard(payload, environment?)` | Clipboard API first, then `execCommand('copy')`. Resolves `{ method }`; rejects with `ClipboardWriteError`. |
| `copyWithExecCommand(payload, document)`  | The fallback on its own. Keeps HTML.                                                                        |
| `CLIPBOARD_METHODS`                       | `{ CLIPBOARD_API: 'clipboard-api', EXEC_COMMAND: 'exec-command' }`                                          |
| `ClipboardWriteError`                     | Error whose `cause` is the original browser rejection.                                                      |

### `src/lib/messages.js`

| Export                                      | Description                                       |
| ------------------------------------------- | ------------------------------------------------- |
| `MESSAGES`                                  | Every user-facing string.                         |
| `countLabel(count, singular, plural?)`      | `"1 URL"`, `"30 URLs"`.                           |
| `describeRemovals(prepared)`                | `"2 duplicates removed · 1 non-web page skipped"` |
| `describeCopyOutcome(prepared, { copied })` | `{ tone, status, detail }` for the popup.         |

### `src/lib/dom.js`

| Export                                  | Description                                                             |
| --------------------------------------- | ----------------------------------------------------------------------- |
| `requireElement(root, selector, Type?)` | The element, or a descriptive error if it is missing or the wrong type. |
| `populateSelect(select, choices)`       | Replaces a `<select>`'s options with `[{ id, label }]`.                 |

### Views

| Export                                                | Description                                                        |
| ----------------------------------------------------- | ------------------------------------------------------------------ |
| `initPopup({ document, browserApi, writeClipboard })` | `src/popup/popup-view.js`. Wires the popup and copies at once.     |
| `initOptions({ document, browserApi })`               | `src/options/options-view.js`. Builds and saves the settings form. |

### Build tooling (`scripts/lib/`)

| Module        | Main exports                                                                                                                                                              |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `targets.js`  | `BUILD_TARGETS`, `STORE_PACKAGE_TARGETS`, `resolveTargets(value)`, `parseTargetArguments(argv)`                                                                           |
| `manifest.js` | `mergeManifest(base, override)`, `createManifest({ base, override, version })`, `toManifestVersion(v)`, `listManifestFiles(manifest)`, `readManifestSources(dir, target)` |
| `build.js`    | `buildTarget({ target, sourceDir, manifestsDir, outputRoot, version })`, `findBrokenReferences(dir)`, `listFilesRecursively(dir)`, `BuildVerificationError`               |
| `package.js`  | `packageTarget({ sourceDir, outputFile })`, `createZipArchive(dir)`, `artifactFileName(target, version)`                                                                  |
| `safari.js`   | `buildSafariConverterArguments(options)`, `SAFARI_APP_DEFAULTS`                                                                                                           |
| `paths.js`    | Project directories and `readPackageVersion()`                                                                                                                            |

## Extending the extension

### Add a clipboard format

1. In `test/unit/formatters.test.js`, write the expected output for a `formatAsSomething` function and add its id to the registry tests. Run `npm test` and watch the tests fail.
2. In `src/lib/formatters.js`, implement `formatAsSomething(links)`, add the id to `FORMAT_IDS`, and register it in `FORMATS` with a label and description.
3. Run `npm test`. The popup menu and options page pick the format up from `FORMATS` automatically.

Never rename or reuse an existing format id: ids are saved in users' settings.

### Add a setting

1. Add tests in `test/unit/settings.test.js` and the relevant view test.
2. Add the default to `DEFAULT_SETTINGS` and a validator to `SETTING_VALIDATORS` in `src/lib/settings.js`.
3. Add a control to `src/options/options.html` whose `name` is the setting key, and list the key in `CHECKBOX_SETTINGS` or `RADIO_SETTINGS` in `options-view.js`.
4. Use the setting in `prepare-copy.js` or wherever it applies.

### Add a browser

1. Add the name to `BUILD_TARGETS` (and `STORE_PACKAGE_TARGETS` if it takes a zip) in `scripts/lib/targets.js`, updating `test/build/targets.test.js` first.
2. Create `manifests/<name>.json` with only what differs from `base.json` (`{}` if nothing). Set a key to `null` to remove it from the base.
3. Add a `build:<name>` script to `package.json` and a row to [Supported browsers](#supported-browsers).

### Change the icon

Edit `assets/icon.svg`, run `npm run icons`, and commit the PNGs in `src/icons/`.

## Troubleshooting

| Symptom                                        | Fix                                                                                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Only one URL is copied                         | Only one tab was selected. Shift-click or Ctrl/⌘-click tabs first, or set **Tabs** to **Whole window**.                                                                        |
| "Couldn't write to the clipboard"              | The browser blocked the write. Press **Copy again**, or select the preview text and copy it by hand.                                                                           |
| The keyboard shortcut does nothing             | Another extension or the OS may own <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd>. Reassign it in the browser's shortcut settings. The options page shows the current shortcut. |
| `npm run test:e2e` says the browser is missing | Run `npx playwright install chromium`.                                                                                                                                         |
| The build fails with "build is incomplete"     | A file named in the manifest or referenced by a page or module is missing. The error lists each one.                                                                           |
| "is not a valid extension version"             | Browsers reject pre-release versions. Use plain numbers, such as `1.2.0`.                                                                                                      |
| Firefox says the add-on is corrupt             | Load `dist/firefox`, not `dist/chrome`. Only the Firefox build has the add-on id.                                                                                              |

## License

[MIT](LICENSE) © Brian Anders
