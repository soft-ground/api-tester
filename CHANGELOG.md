# Changelog

All notable changes to this project are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).
Published images for each release are on GHCR (`ghcr.io/soft-ground/api-tester-web`,
`…-server`); `latest` follows the newest tag.

## [Unreleased]

## [1.10.0] - 2026-12-17

Release notes: [web/server 1.10.0](docs/releases/v1.10.0.md) and
[desktop 0.1.13](docs/releases/desktop-v0.1.13.md).

### Added
- Sort the APIs in each collection by name (display only; the stored order is unchanged).

## [Desktop 0.1.12] - 2026-12-17

Release notes: [desktop 0.1.12](docs/releases/desktop-v0.1.12.md).

### Fixed
- Desktop: fresh installs no longer stay on "Preparing local database". The packaged database
  template lacked empty directories that PostgreSQL requires; they are now created at startup,
  which also repairs affected installations.
- Desktop: set owner-only permissions on the database directory, which PostgreSQL requires on
  Linux and macOS.
- Desktop: database startup failures are shown on screen and written to the log, and startup
  times out after 120 seconds instead of waiting indefinitely.

## [1.9.0] - 2026-10-27

Release notes: [web/server 1.9.0](docs/releases/v1.9.0.md) and
[desktop 0.1.11](docs/releases/desktop-v0.1.11.md).

### Fixed
- Preserve request locks and shared environment groups when exporting and restoring backups.
- Send saved multipart text fields in scenarios and report missing file contents before execution.
- Record unexpected scenario failures and mark interrupted runs as failed after server restarts.
- Evaluate only referenced variable rules and their dependencies; ignore disabled request fields
  during substitution and keep query parameters before URL fragments.

### Changed
- Start scenario runs asynchronously, resume status updates when reopening a scenario, and reuse
  the current execution ID when the same scenario is started while running.
- Bind desktop and directly launched servers to loopback by default. Docker publishes ports on
  loopback unless `BIND_ADDRESS` selects another interface.
- Pin package dependencies and use `npm ci` in CI, Docker builds, and desktop server staging.

## [1.8.0] - 2026-09-09

### Added
- **JSON → CSV/Excel converter tool** — a standalone page (under a new **Tools** nav section) where
  you paste arbitrary JSON, preview it as table(s), and save it as CSV or Excel. It reuses the same
  flattening pipeline as the response viewer, so nested/wrapped payloads convert identically; it is
  entirely client-side.
- **Active environment shown on the request screen** — the variables hint row now displays which
  environment profile the request's `{{vars}}` resolve against, or an explicit "no active
  environment" tag (a real state — before activating one, or after deleting the active env — in
  which case only shared-group variables apply).
- **Sort environment variables by name** — the variables list can be shown by name ascending or
  descending (or the default insertion order). Display-only, with locale-aware collation; it does
  not change what is stored.
- **Resizable layout** — the main sidebar width and the JSON-tools paste/preview split can be
  dragged to resize, and the sizes are remembered.

### Fixed
- **URL/Path whitespace is trimmed on Save & Send** — a leading/trailing space (usually a
  copy-paste artifact) is removed automatically, so a " https://…" no longer fails the absolute-URL
  check and gets `{{baseUrl}}` prepended.
- **Environment variables no longer jump while typing** under a name sort — the order is frozen
  during editing and re-applied on Save, so a freshly added variable stays put until you save it.
- Sidebar footer controls alignment.

## [1.7.0] - 2026-08-20

### Added
- **Export History to Excel or CSV** — the History selection menu can download the selected entries
  (or the whole current filtered list) as `.xlsx` **or** `.csv`: one row per call with test
  date/time, method, URL, status, result, duration, size, content-type, request/response headers and
  bodies, and folder. The server returns the full matching set (not just the loaded page); over-long
  cells are trimmed to Excel's limit and binary responses are summarized. CSV is dependency-free and
  written UTF-8 with a BOM so spreadsheet apps open non-ASCII (e.g. Korean) text correctly.
- A **not-found page** for unknown URLs — instead of a blank content area, an unmatched route now
  shows a 404 with the attempted path and a link back to the app (the nav stays available too).
- A **favicon** (an SVG `{ }` mark in the accent color) so browser tabs show an identifiable icon
  instead of a blank one (and browsers no longer 404 on `/favicon.ico`).
- **Lock an endpoint** to guard against accidental runs. A lock toggle next to the request name marks
  create/modify/delete (or rarely-run) APIs; a locked request asks for confirmation — showing the
  method and URL — before it is sent, and locked entries show a 🔒 in the collection tree. Adds a
  non-destructive DB migration for the endpoint `locked` field.
- **Copy the request URL** — a copy button on a result's Request block copies the actual called URL,
  with variables already resolved, so you no longer have to drag-select the text and Ctrl+C it.

### Changed
- The top-left brand is now a logo + wordmark that links to the home view (Collections); when the
  sidebar is collapsed it shows just the logo, giving the collapsed rail an identity anchor.
- **History list: a fixed filter header and a tidier selection toolbar.** The filter bars and toolbar
  stay put while only the entry list scrolls (previously the whole panel scrolled and the sticky
  filters could be overlapped by rows). The select-all checkbox already cycles all ↔ none, so the
  separate Clear button was removed; the folder-move dropdown stays visible and the remaining actions
  (Delete, Excel, CSV) fold into a `⋯` overflow menu.

### Fixed
- **History showed only the first 50 entries.** The list now pages through the rest as you scroll
  (infinite scroll) and stops at the real total, instead of silently capping at the first page.
- **Native dropdowns rendered in light mode on the dark theme** — an open `<select>` (e.g. the
  history folder-move) showed a white highlighted row. The page now declares its `color-scheme`, so
  dropdown popups, their highlight, and scrollbars follow the active light/dark theme.
- The Environments view reloads the selected environment from the database when you (re)select it, so
  variables saved in another window or tab appear (it still does not auto-refresh on its own).
- Saving environment variables or a dynamic-value rule now shows a "Saved" toast, so it is clear the
  save took effect (previously there was no feedback).
- The "save a response value as a variable" popover now measures its real height and stays fully
  within the viewport (flipping above the value or clamping), so its Save button is reachable even
  when the value is near the bottom of the window.

## [1.6.0] - 2026-08-14

### Added
- **Duplicate an array item** in the Fields view — each list item has a **⧉** button that deep-copies
  the item (its whole nested structure, values, and `{{variables}}`) and inserts the copy right below.
  Shown on array items only, not on object fields (duplicating a field would create a duplicate key).
- **Drag a history entry onto a folder chip** (folder view) to move it there — a quick one-handed path
  for a single entry, alongside the checkbox + toolbar move that handles one or many. Dropping on the
  **+ Folder** chip prompts for a name and moves the entry into the newly created folder.

### Changed
- **History: move entries to a folder by selecting them (checkbox) and using the toolbar.** The per-row
  hover folder dropdown was removed — it could overlay and obscure the row and was awkward on narrow
  windows, and selection already handles one or many entries. Deleting a single entry is still a
  per-row hover action.

### Fixed
- A per-use (**New value on each use**) `expression` rule that wraps a sequence now yields a fresh
  value for each `{{name}}` occurrence in one request — the referenced sequence advances per
  occurrence — instead of repeating the same value (e.g. `concat(currentDate, currentTime, pad(seq,6))`
  used three times now produces three distinct transaction numbers).
- When a multipart **file could not be read** on Send (e.g. it was changed or moved after being
  attached), the response now shows a specific message naming the file and telling you to re-attach it,
  instead of a generic "Request failed". Only this known cause is special-cased; other failures keep
  their own message.

## [1.5.0] - 2026-08-12

### Added
- **Export a JSON response to Excel (.xlsx)** — an Excel button on the JSON response toolbar downloads
  a multi-sheet workbook. Every array-of-objects (at any depth) becomes a table sheet named after its
  key, with nested row objects flattened into dot-path columns (`data.bankCode`); remaining scalars go
  to a `Summary` sheet; anything deeper is kept as a JSON string so nothing is lost.

### Fixed
- Keep the value-type dropdown aligned for `null` values in the Fields view.

## [1.4.0] - 2026-08-12

### Added
- **Per-use dynamic values** — a dynamic-value rule can emit a fresh value for every `{{name}}`
  occurrence in one request (e.g. a unique id per line), toggled per rule.
- **Light / dark theme toggle**, persisted and applied before first paint; follows the OS preference
  on first run.
- **History multi-select** — checkbox + Shift-range selection to move or delete many entries at once.
- **Body Fields improvements** — free comments are preserved (toggling a badge no longer deletes a
  note), `required` / `optional` markers apply to object and array fields (not just leaves), and each
  leaf value has a type picker (`string` / `number` / `boolean` / `null`) so unquoted numbers,
  booleans, and null can be sent.

### Changed
- `required` / `optional` is recognized only as the **first token** of a trailing comment, so prose
  such as `// not required here` stays a plain note.
- Fields view no longer shows the object/array element count; the scenario-extract group name is
  localized instead of showing the raw stored name.
- Removed dead code (`isPrimitive`, an unused style).

### Documentation
- Documented body comments and markers, the Fields view, `baseUrl` auto-prefixing, the expression-rule
  helpers, additive (never-destructive) import, and the request timeout / body-size limits.

## [1.3.1] - 2026-08-06

### Added
- Adopted **Prisma Migrate** with a non-destructive baseline for existing `db push` databases.
- **GitHub Actions CI** (server/web tests + Docker build) and **GHCR image publishing** on version tags.

### Documentation
- README badges, prebuilt-image quickstart, and a screenshots section.

## [1.3.0] - 2026-08-05

Initial public open-source release (SOFT GROUND, MIT).

### Added
- Collections and endpoints with multi-level drag-and-drop groups.
- Proxy execution model (browser → server → target API) with full request/response history
  (search / filter / folders).
- Environments and dynamic-value rules (`fixed` / `sequence` / `expression` / `timestamp` / `uuid` /
  `random`), with `{{variable}}` substitution across URL, query, headers, body, and auth.
- Scenarios (chained requests with value extraction and assertions) and data-driven runs.
- Request bodies: `none` / `json` / `form` / `raw` / `multipart` (file upload); auth helpers
  (Bearer / Basic / API Key).
- Response viewer with lossless binary storage, download, and opt-in preview.
- Import from OpenAPI (Swagger) and curl; full-workspace backup import/export (merge-only).
- Self-hosted Docker deployment and a bilingual (English / Korean) UI.

[Unreleased]: https://github.com/soft-ground/api-tester/compare/v1.10.0...HEAD
[1.10.0]: https://github.com/soft-ground/api-tester/compare/v1.9.0...v1.10.0
[1.9.0]: https://github.com/soft-ground/api-tester/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/soft-ground/api-tester/compare/v1.7.0...v1.8.0
[1.7.0]: https://github.com/soft-ground/api-tester/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/soft-ground/api-tester/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/soft-ground/api-tester/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/soft-ground/api-tester/compare/v1.3.1...v1.4.0
[1.3.1]: https://github.com/soft-ground/api-tester/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/soft-ground/api-tester/releases/tag/v1.3.0
