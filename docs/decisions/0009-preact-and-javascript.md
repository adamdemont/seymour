# 9. Preact for the screens, JavaScript with checked types

Decided October 27, 2026, by you, from [spike 7](../../spikes/README.md#spike-7-interface-frameworks-under-seymours-security-rules).
The architecture is in [docs/architecture.md](../architecture.md).

## Decision

- **Seymour's screens are built with Preact 11 and Preact Signals.**
- **The app is written in JavaScript modules, with types in JSDoc comments,** checked by
  TypeScript in strict mode with every change. Nothing needs compiling to run the tests.
- These replace the earlier plan of React with Radix UI, written in TypeScript (the Plan
  tab's Tools and stack table, which listed them as planned).

## Why

- **It works under Seymour's security rules exactly as they are.** Spike 7 built the same
  app in six ways and ran each under the page's real rules in Chromium. Preact, React and
  no framework worked unchanged. Lit and Svelte each create a Trusted Types policy of
  their own to write their templates as HTML, which the rules refuse; allowing it would
  give their templates and raw-HTML features a way around the sanitizer, and Lit's style
  attributes were still refused. Solid couldn't start at all.
- **Raw HTML has one way in.** Preact builds the page element by element, so feed HTML can
  reach the page only through the sanitizer's policy ([decision 5](0005-security.md)).
- **It's small:** 6 KB compressed, against React's 68 KB, of a first download that must
  stay under 250 KB.
- **It's the same model as React,** so documentation, patterns and help are easy to find,
  and Signals update only what a change touches.
- **JavaScript with checked types keeps the Phase 1 code as it is** (the data model, sync,
  security and relay, with their 124 tests) and still catches type mistakes, without a
  build step between editing and testing.

## What it costs

- **Accessible components are Seymour's own,** built to the WAI-ARIA Authoring Practices
  patterns, since Radix UI and React Aria need React. They're tested with axe-core and
  screen readers.
- **Types in comments are wordier** than TypeScript's own syntax for complex types; those
  can live in `.d.ts` files beside the code.
- **Components need a build step** for JSX, which Vite does; the Phase 1 code doesn't.

## Set aside

| Option | Why not |
| --- | --- |
| React | Works, but 68 KB of the 250 KB budget for the same model |
| Svelte | Needs its own Trusted Types policy, a second way to write HTML; 22 KB |
| Lit | Needs its own policy, and its style bindings are refused by the rules |
| Solid | Can't run under Trusted Types |
| No framework | Every screen would update itself by hand: slower to build and easier to get wrong |
| TypeScript | Would mean converting the Phase 1 code and a build step before tests; checked JSDoc gives the same checks |
