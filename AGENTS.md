# Copy Tab URLs agent guide

Copy Tab URLs is a browser extension that copies the selected tabs' links to the clipboard in six formats. It is plain JavaScript with JSDoc types and no bundler: `src/` ships as written to Chrome, Edge, Firefox and Safari. `README.md` holds the full architecture, API reference and store instructions.

## Repository map

| Path                                     | Responsibility                                                                           |
| ---------------------------------------- | ---------------------------------------------------------------------------------------- |
| `src/lib/`                               | Browser-independent logic: tabs, filters, formats, settings, clipboard and messages.     |
| `src/popup/`, `src/options/`             | Toolbar popup and settings page. Entry files only pass browser globals to the view code. |
| `src/styles/theme.css`                   | Shared light and dark design tokens.                                                     |
| `manifests/`                             | `base.json` plus one override per browser. A `null` value removes a base key.            |
| `scripts/lib/`                           | Tested build, manifest, packaging and Safari logic.                                      |
| `test/unit/`, `test/dom/`, `test/build/` | Vitest suites. Fake browser APIs are in `test/helpers/`.                                 |
| `test/e2e/`                              | Playwright tests against the built Chrome extension.                                     |

Generated and ignored: `dist/`, `artifacts/`, `coverage/`.

## Commands

Use the Node version in `.nvmrc`.

```sh
npm ci
npx playwright install chromium           # needed once for end-to-end tests
npm test                                  # fast Vitest suite
npx vitest run test/unit/formatters.test.js
npm run check                             # lint, format, types, coverage, Firefox lint, end-to-end
npm run package                           # build every browser and create store ZIPs
```

## Invariants

- Keep `formatters.js`, `link-filters.js` and `messages.js` free of I/O. Pass browser APIs, the document and the clipboard in as arguments.
- Never rename or reuse a format id. Users' saved settings store them.
- Treat tab titles and URLs as untrusted: escape them for each format and neutralize spreadsheet formulas.
- Put user-facing text in `messages.js` or the format and scope registries.
- Do not add a permission, host permission or background script without the user's approval. Update `PRIVACY.md` and the README when permissions or data use change.
- Never change the Firefox add-on id in `manifests/firefox.json`.
- Every named function needs a JSDoc comment. ESLint enforces this.

Follow "Extending the extension" in `README.md` to add a format, setting or browser.

## Engineering requirements

Use test-driven development for features and bug fixes. Add a test that demonstrates the expected behavior with concrete input and output. Run it and confirm that it fails for the expected reason before changing the implementation. Make the smallest change that passes the test, then refactor while it stays green.

Use the Vitest unit, DOM and build suites for extension behavior and Playwright for browser integration. Cover relevant boundaries, invalid inputs and failure paths. Preserve existing assertions and the 100% coverage thresholds for `src/` and `scripts/lib/`. For changes that cannot use a failing test first, explain why and verify the result directly.

Before handing off a change, run `npm run check` and `npm run package` using the Node version in `.nvmrc`. Report failures and any checks you could not run. Update `README.md` when behavior, setup or architecture changes.

## Versions and releases

- `package.json` holds the version, and the build copies it into every manifest. The pre-commit hook in `scripts/hooks/` bumps the patch version on each commit, so do not bump it by hand. `npm install` activates the hook.
- Pushing a `v*` tag publishes a GitHub release. Create or push tags, or run `npm version`, only when the user asks for a release. Update `CHANGELOG.md` first.
- Store submission is manual.

## Pull request review

`.github/workflows/claude-code-review.yml` runs Claude when a pull request is opened or updated. Each review must:

1. Read the pull request diff, using this file for style and conventions.
2. Give feedback on code quality and best practices, potential bugs, performance, security and test coverage.
3. Leave the review as a comment on the pull request itself with `gh pr comment`. A review that exists only in the Actions log is incomplete.

When editing that workflow, keep the `gh pr comment` instruction in `prompt` and `Bash(gh pr comment:*)` in `claude_args`. The action skips the review, and the job still passes, when the workflow file differs from the copy on the default branch. Look for the comment; a green check does not prove a review happened.
