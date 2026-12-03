# Contributing to Seymour

Thank you for helping. Seymour is free software under the
[GNU Affero General Public License, version 3](LICENSE) (AGPL-3.0), and it stays that way.

## Before you open a pull request

- Read [docs/architecture.md](docs/architecture.md#the-code) for the layout and the rules
  the tests enforce: no raw HTML outside the item component, no words outside the catalog,
  every catalog key used.
- Run `npm test`, `npm run types` and `npm run build` (the build checks the 250 KB budget).
- Keep each pull request to one change, and say in plain words what a person can now do.
- Report security problems privately, as [SECURITY.md](SECURITY.md) says, not in an issue.

## Contributor terms

By opening a pull request, or otherwise sending a contribution to this repository, you
agree to these terms for that contribution.

1. **It's yours to give.** You wrote it, or you have the right to send it under these
   terms, and if your employer has rights in your work, it has agreed.
2. **Everyone gets it under the AGPL.** You license it to everyone under AGPL-3.0, the same
   license as the rest of Seymour.
3. **The project can offer it under other terms too.** You also grant Adam Patrick
   deMont, who runs Seymour, and anyone who takes over the project from him, a perpetual,
   worldwide, non-exclusive, royalty-free, irrevocable license to use, copy, change and
   distribute your contribution, and to license it to others, under AGPL-3.0 or under other
   terms. This is so Seymour can, for example, be offered in phone app stores whose own
   terms don't fit the AGPL. Every version of Seymour that is published here stays
   available under AGPL-3.0.
4. **Patents.** You grant everyone who receives Seymour a license to any patent claims of
   yours that your contribution necessarily infringes, on the same terms as AGPL-3.0
   section 11.
5. **You keep your copyright.** Nothing here transfers it; you can use your own work however
   you like.
6. **No warranty.** You give it as it is, with no promise that it works.

Add a `Signed-off-by: Your Name <you@example.com>` line to your commits
(`git commit -s`) to show you agree.
