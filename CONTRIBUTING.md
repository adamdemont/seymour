# Contributing to Seymour

Seymour isn't taking outside code right now, so please don't open a pull request.

Ideas and problem reports are welcome: use [Send feedback](https://seymourfeeds.com/feedback).
Report security problems privately, as [SECURITY.md](SECURITY.md) says.

Seymour is free software under the [GNU Affero General Public License, version 3](LICENSE)
(AGPL-3.0). You can run your own copy and change it under that license.

## If you change your own copy

- [docs/architecture.md](docs/architecture.md#the-code) has the layout and the rules the tests
  enforce: no raw HTML outside the item component, no words outside the catalog, every catalog
  key used.
- Run `npm test`, `npm run types` and `npm run build` (the build checks the 250 KB budget).
