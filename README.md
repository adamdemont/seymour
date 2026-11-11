# Seymour

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/logo/lockup-horizontal-dark.svg">
    <img src="brand/logo/lockup-horizontal.svg" alt="Seymour logo: a red pitcher plant beside the name Seymour" width="360">
  </picture>
</p>

Seymour: a central place for everything you follow (articles, events, forums, podcasts, videos and posts), arranged around your interests instead of the sites they come from. Free, private, no ads, no algorithm, no accounts, offline; your data stays on your devices and in your own cloud storage. The product is defined by the New direction tab of the Seymour Development Plan and [decision 11](docs/decisions/0011-new-direction.md); seymourfeeds.com shows a holding page while the app is rebuilt slice by slice ([docs/releases.md](docs/releases.md)).

Logo, app icons and how to use them: [brand/](brand/README.md).

How Seymour is put together: [docs/architecture.md](docs/architecture.md).

How a library is stored, table by table: [docs/data-model.md](docs/data-model.md).

How the app moves onto it, slice R2: [docs/r2-plan.md](docs/r2-plan.md).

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
```

The browser tests need Chromium: set `SEYMOUR_CHROMIUM` to its path, or run
`npx playwright-core install chromium` as the workflow in `.github/workflows/ci.yml` does.
Every pull request runs the tests, the types and the build; `main` deploys to
seymourfeeds.com, and every other branch gets a preview. The Phase 1 spikes stay in the
build at their original addresses (`/06-tabs/`), with their index at `/spikes/`.

The layout, and the rules the tests enforce (no raw HTML outside the item component, no
words outside the catalog, no module importing another): [docs/architecture.md](docs/architecture.md#the-code).
