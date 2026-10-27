# API Tester Desktop 0.1.11

Release date: 2026-10-27. Desktop tag: `desktop-v0.1.11`. Bundled server and web UI: `1.9.0`.

## Changes

- Long scenarios continue in the background. Reopening the scenario resumes status updates;
  duplicate starts reuse the current execution ID.
- Execution failures are recorded, and interrupted runs are marked failed on the next startup.
- Saved multipart text fields are sent correctly in scenarios. Missing file contents produce an
  explanation before sending.
- Backups retain request locks and shared environment groups. Disabled request fields no longer
  block execution, unrelated sequence rules stay unchanged, and URL fragments preserve query parameters.
- The desktop HTTP server binds to `127.0.0.1`, including when the host environment sets another `HOST`.
- Packages use dependency lockfiles and a production-only server dependency tree.

## Upgrade

Close API Tester before installing the new version. The existing application data directory and
embedded PostgreSQL database are reused. Startup applies the additive `ScenarioRun.error` migration.
Back up the application data before upgrading; the in-app backup covers collections, endpoints,
environments, and rules, while a full application-data backup also preserves scenarios and history.

Installers are unsigned. Windows offers the `.exe` installer; macOS offers Intel and Apple Silicon
`.dmg` files; Linux offers `.deb` and `.tar.gz` packages. Windows can download an update and install
it on restart. macOS and Linux link to the release page for manual installation.

File selections in the editor are temporary. For scenario uploads, include base64 file `data` in
the multipart body override, or attach the file and send that endpoint individually.
