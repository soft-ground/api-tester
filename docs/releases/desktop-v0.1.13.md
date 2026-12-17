# API Tester Desktop 0.1.13

Release date: 2026-12-17. Desktop tag: `desktop-v0.1.13`. Bundled server and web UI: `1.10.0`.

## Changes

- The APIs in each collection can be sorted by name, ascending or descending. The sort changes the
  display only; choosing the default order shows your own drag order again. The choice is remembered.
- While sorted by name, APIs cannot be reordered within a collection. Moving an API to another
  collection still works.

## Upgrade

Close API Tester before installing the new version. The existing application data directory and
embedded PostgreSQL database are reused. This release adds no database migration.

Installers are unsigned. Windows offers the `.exe` installer; macOS offers Intel and Apple Silicon
`.dmg` files; Linux offers `.deb` and `.tar.gz` packages. Windows can download an update and install
it on restart. macOS and Linux link to the release page for manual installation.
