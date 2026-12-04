# Seymour

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/logo/lockup-horizontal-dark.svg">
    <img src="brand/logo/lockup-horizontal.svg" alt="Seymour logo: a red pitcher plant beside the name Seymour" width="360">
  </picture>
</p>

Seymour: a central place for everything you follow (articles, events, forums, podcasts, videos and posts), arranged around your interests instead of the sites they come from. Free, private, no ads, no algorithm, no accounts, offline; your data stays on your devices and in your own cloud storage. The product is defined by the New direction tab of the Seymour Development Plan and [decision 11](docs/decisions/0011-new-direction.md); the rebuilt app runs at seymourfeeds.com, and what each slice brought is in [docs/releases.md](docs/releases.md).

Logo, app icons and how to use them: [brand/](brand/README.md).

How Seymour is put together: [docs/architecture.md](docs/architecture.md).

How a library is stored, table by table: [docs/data-model.md](docs/data-model.md).

How each slice was built: its plan, docs/r2-plan.md to docs/r15-plan.md, and the Quality slice's [docs/quality-plan.md](docs/quality-plan.md).

What the help pages will cover, for beta: [docs/help-outline.md](docs/help-outline.md).

Every screen, its address, and where each feature lives: [docs/screens.md](docs/screens.md).
The core flows, step by step: [docs/flows.md](docs/flows.md).
The core's and each section's spec, with the acceptance checks each slice must pass: [docs/modules/](docs/modules/).

Colors, type, spacing and the contrast checks: [design/](design/README.md).

## Developing

Node 22 or newer.

```
npm ci              # once
npm run dev         # the app at http://localhost:5173, with /api proxied to the relay
npm run dev:relay   # the relay at http://127.0.0.1:8787 (beside npm run dev)
npm test            # every test, including the browser ones in Chromium
npm run types       # the types, written as JSDoc and checked by TypeScript
npm run build       # dist/, what Cloudflare serves, with the 250 KB check
npm run tokens      # app/styles/tokens.css from design/tokens.json
npm run screenshots # the install screenshots (app/public/screenshots), after a build
```

The browser tests need Chromium: set `SEYMOUR_CHROMIUM` to its path, or run
`npx playwright-core install chromium` as the workflow in `.github/workflows/ci.yml` does.
Every pull request runs the tests, the types and the build; `main` deploys to
seymourfeeds.com, and every other branch gets a preview. The Phase 1 spikes stay in the
build at their original addresses (`/06-tabs/`), with their index at `/spikes/`.

## Running your own

The app and the relay are one Cloudflare Worker (`wrangler.jsonc`), and they go together:
the relay answers only the pages of its own site, so it can't be used as an open proxy.
To run your own copy, change the Worker's `name` and the public IDs under `vars` to your
own, add the keys you want as secrets (the list is at the top of `wrangler.jsonc`), and
`npx wrangler deploy`. Without a key, the service that needs it says it isn't set up; the
rest works. Seymour is AGPL-3.0, so a copy you run for other people shares its source too.

Contributions are welcome under the terms in [CONTRIBUTING.md](CONTRIBUTING.md): AGPL-3.0 for
everyone, and a license to the project to offer Seymour under other terms too, such as in
phone app stores.

The layout, and the rules the tests enforce (no raw HTML outside the item component, no
words outside the catalog, every catalog key used): [docs/architecture.md](docs/architecture.md#the-code).
