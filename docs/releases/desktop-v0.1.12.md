# API Tester Desktop 0.1.12

Release date: 2026-12-17. Desktop tag: `desktop-v0.1.12`. Bundled server and web UI: `1.9.0`.

## Changes

- Fixed: a fresh install could stay on "Preparing local database" indefinitely. The packaged
  database template was missing empty directories that PostgreSQL requires. They are now created
  at startup.
- Fixed: on Linux and macOS, a database directory created from the packaged template had
  permissions that PostgreSQL rejects. Owner-only permissions are now set at startup.
- Database startup failures now appear on the error screen and are written to the log.
- Database startup stops waiting after 120 seconds per attempt instead of waiting indefinitely.

## If an earlier version is stuck

Close API Tester, download the 0.1.12 installer from this page, and install it over the existing
version. The affected data directory is repaired on the next start; you do not need to delete it.

## Upgrade

Close API Tester before installing the new version. The existing application data directory and
embedded PostgreSQL database are reused. This release adds no database migration.

Installers are unsigned. Windows offers the `.exe` installer; macOS offers Intel and Apple Silicon
`.dmg` files; Linux offers `.deb` and `.tar.gz` packages. Windows can download an update and install
it on restart. macOS and Linux link to the release page for manual installation.
