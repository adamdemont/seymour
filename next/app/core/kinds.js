// Movies, books, albums and games share one list. Each module shows its own kinds of it, and "All titles" shows every kind. No drawing here.
const KINDS = {
  C01: ['Games', ['Video game', 'Tabletop game']], C03: ['Books and reading', ['Book', 'Book series', 'Short story', 'Essay', 'Poem', 'Poetry collection', 'Comic series', 'Comic issue', 'Graphic novel', 'Magazine', 'Magazine issue', 'Newspaper', 'Newsletter', 'Journal']],
  C04: ['Movies', ['Movie', 'Short film']], C05: ['Music', ['Album', 'Song', 'Classical work']], C06: ['Podcasts', ['Podcast series', 'Podcast episode']], C07: ['Radio shows', ['Radio show']], C09: ['Stand-up specials', ['Stand-up special']],
  C10: ['Shows', ['TV Series', 'TV Season', 'TV Episode', 'Online video']], C11: ['Plays and musicals', ['Play', 'Musical', 'Opera', 'Dance', 'Script']],
};
const AT = { Works: 'WorkType', PersonWorks: 'WorkID.WorkType' };
/** One module's part of a shared list: { name, where, add }, or null when the list isn't shared by kind. */
export function partOf(table, code) { const k = AT[table] && KINDS[code]; return k ? { name: table === 'Works' ? k[0] : `Your ${k[0].toLowerCase()}`, where: [[AT[table], 'in', k[1]]], add: table === 'Works' ? { WorkType: k[1][0] } : {} } : null; }
/** The module a title belongs to: a book is in Literature, an album in Music. Null for a list that isn't shared, or a kind no module has. */
export function moduleOf(store, table, row) { if (!AT[table] || !row) return null; const kind = (table === 'Works' ? row : store.get('Works', row.WorkID))?.WorkType; return Object.keys(KINDS).find((c) => KINDS[c][1].includes(kind)) ?? null; }
/** What the whole list is called on its own page. */
export const wholeName = (table) => (table === 'Works' ? 'All titles' : table === 'PersonWorks' ? 'All your titles' : null);
