// The help under each field. It is a quarter of what the tables weigh and nothing needs it to open, so it travels in its own file (data/help.json) and is
// put back once the app is open. A note the code itself reads (who you are on a form, in core/letters.js) stays with its table.
export const MINE = /^(Someone|The giver|Pick yourself)/;
/** The tables without their notes, and the notes: { table: { column: note } }. Nothing is lost: joinHelp puts them back. */
export function splitHelp(tables) {
  const help = {}; const slim = tables.map((t) => ({ ...t, columns: t.columns.map((c) => { if (!c.note || MINE.test(c.note)) return c; const { note, ...rest } = c; (help[t.name] ??= {})[c.name] = note; return rest; }) })); return { slim, help };
}
/** Puts each note back on its column, in place, since the store and every open form hold these same columns. */
export function joinHelp(tables, help) { for (const t of tables) { const h = help[t.name]; if (h) for (const c of t.columns) if (h[c.name]) c.note = h[c.name]; } }
