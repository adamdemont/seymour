// Each design module's own code (app/spec/SpecScreen.jsx): what its expert team's design works
// out that the shared screen can't on its own. Per module (by its section id), any of:
//   tabs.<tab>.tab     a tab's own parts (meta, badges, stats, actions, tools, formLinks, sort, filter, defaults)
//   tabs.<tab>.fields  a field's own parts by column (fills: what a pick fills in; suggest; placeholder)
//   tabs.<tab>.query   a tab's own query, where the generated one isn't enough
//   views.<id>         a tab that sums others up: { at, tab(lists) => RecordTab }
//   picks              more queries the module's forms pick from
//   sub, intro         the module's line under its name, and what it shows above its tabs (its tools)
// Filled in module by module in the expert passes (December 19 on), from app/spec/own/*.js.

/** @typedef {{ tabs?: Record<string, { tab?: Partial<import('../RecordsScreen.jsx').RecordTab>, fields?: Record<string, Partial<import('../RecordsScreen.jsx').FormField>>, query?: string }>,
 *   views?: Record<string, { at?: number, tab: (lists: Map<string, readonly (readonly [string, string])[]>) => import('../RecordsScreen.jsx').RecordTab }>, picks?: string[],
 *   sub?: (all: { [tab: string]: any[] }) => string | undefined, intro?: (all: { [tab: string]: any[] }) => import('preact').ComponentChildren }} OwnCode */

/** @type {Record<string, OwnCode>} */
export const OWN = {};
