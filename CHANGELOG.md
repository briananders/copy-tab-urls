# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project uses [Semantic Versioning](https://semver.org/) restricted to plain `MAJOR.MINOR.PATCH` numbers, because browsers reject pre-release versions.

## [Unreleased]

### Changed

- The popup and options page now use the [briananders.com](https://briananders.com) design system: its dark palette, orange accent, and Roboto, Source Serif Pro, and JetBrains Mono type. The fonts ship inside the extension, so it still makes no network requests. The light theme is gone, because the design system is dark-only.

## [1.0.0]

### Added

- Toolbar popup that copies the URLs of the selected tabs as soon as it opens.
- Keyboard shortcut (<kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>C</kbd> by default) that opens the popup.
- Six formats: URLs only, titles and URLs, Markdown links, rich text links (HTML with a plain-text fallback), spreadsheet rows, and JSON.
- Scope choice: selected tabs or the whole window.
- Duplicate removal (on by default) and an option to copy web pages only.
- Options page with every setting and the current keyboard shortcut.
- Builds for Chrome, Edge, Firefox, and Safari from one source tree.
