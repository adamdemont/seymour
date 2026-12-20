// GEDCOM family tree files (the format Ancestry, FamilySearch, MyHeritage and others export), read
// and written on the device. Seymour keeps names and how people are related (Family tree's
// PersonRelationships: the related person is the person's parent, spouse and so on).

/** @typedef {{ id: string, name: string, born: string }} GedPerson */
/** @typedef {{ person: string, related: string, type: 'Parent' | 'Spouse' }} GedLink */

/**
 * The people and links in a GEDCOM file (5.5.1 or 7): each INDI's name and birth year, each FAM's
 * partners (spouses of each other) and children (each partner is their parent).
 * @param {string} text
 * @returns {{ people: GedPerson[], links: GedLink[] }}
 */
export function readGedcom(text) {
  /** @type {Map<string, GedPerson>} */ const people = new Map();
  /** @type {{ partners: string[], children: string[] }[]} */ const fams = [];
  /** @type {any} */ let rec = null; let in0 = '';
  let sub = '';
  for (const raw of String(text).replace(/^\uFEFF/, '').split(/\r\n|\r|\n/)) {
    const m = /^\s*(\d+)\s+(?:(@[^@]+@)\s+)?([A-Za-z0-9_]+)(?:\s(.*))?$/.exec(raw);
    if (!m) continue;
    const [, lv, xref, tag, value = ''] = m;
    const level = Number(lv);
    if (level === 0) {
      in0 = tag;
      rec = null;
      if (tag === 'INDI' && xref) { rec = { id: xref, name: '', born: '' }; people.set(xref, rec); }
      if (tag === 'FAM') { rec = { partners: [], children: [] }; fams.push(rec); }
      continue;
    }
    if (!rec) continue;
    if (level === 1) sub = tag;
    if (in0 === 'INDI') {
      if (level === 1 && tag === 'NAME' && !rec.name) rec.name = value.replace(/\//g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
      if (level === 2 && sub === 'BIRT' && tag === 'DATE') rec.born = /\b(\d{4})\b/.exec(value)?.[1] ?? '';
    } else if (in0 === 'FAM' && level === 1) {
      if ((tag === 'HUSB' || tag === 'WIFE') && /^@[^@]+@$/.test(value.trim())) rec.partners.push(value.trim());
      if (tag === 'CHIL' && /^@[^@]+@$/.test(value.trim())) rec.children.push(value.trim());
    }
  }
  /** @type {GedLink[]} */ const links = [];
  for (const f of fams) {
    const [a, b] = f.partners;
    if (a && b && people.has(a) && people.has(b)) links.push({ person: a, related: b, type: 'Spouse' });
    for (const c of f.children) for (const p of f.partners) if (people.has(c) && people.has(p)) links.push({ person: c, related: p, type: 'Parent' });
  }
  return { people: [...people.values()].filter((p) => p.name), links: links.filter((l) => people.get(l.person)?.name && people.get(l.related)?.name) };
}

/**
 * A GEDCOM 5.5.1 file of people and their links: parents and spouses as families, other links left
 * out (GEDCOM has no place for a friend or a coworker).
 * @param {{ key: string, name: string }[]} people
 * @param {{ person: string, related: string, type: string }[]} links Parent (related is the person's parent), Child, Spouse, Partner
 */
export function writeGedcom(people, links) {
  const id = new Map(people.map((p, i) => [p.key, `@I${i + 1}@`]));
  /** @type {Map<string, { partners: string[], children: Set<string> }>} */ const fams = new Map();
  const fam = (/** @type {string[]} */ partners) => {
    const k = [...partners].sort().join('+');
    return fams.get(k) ?? fams.set(k, { partners: [...partners].sort(), children: new Set() }).get(k);
  };
  for (const l of links) if ((l.type === 'Spouse' || l.type === 'Partner') && id.has(l.person) && id.has(l.related)) fam([l.person, l.related]);
  /** @type {Map<string, Set<string>>} */ const parents = new Map();
  for (const l of links) {
    const [child, parent] = l.type === 'Parent' ? [l.person, l.related] : l.type === 'Child' ? [l.related, l.person] : [null, null];
    if (child && parent && id.has(child) && id.has(parent)) (parents.get(child) ?? parents.set(child, new Set()).get(child))?.add(parent);
  }
  for (const [child, ps] of parents) fam([...ps].slice(0, 2))?.children.add(child);
  const clean = (/** @type {string} */ s) => String(s).replace(/[\r\n@]/g, ' ').trim();
  const lines = ['0 HEAD', '1 SOUR SEYMOUR', '1 GEDC', '2 VERS 5.5.1', '2 FORM LINEAGE-LINKED', '1 CHAR UTF-8'];
  for (const p of people) {
    const parts = clean(p.name).split(' ');
    const last = parts.length > 1 ? parts.pop() : '';
    lines.push(`0 ${id.get(p.key)} INDI`, `1 NAME ${parts.join(' ')}${last ? ` /${last}/` : ''}`);
  }
  let n = 0;
  for (const f of fams.values()) {
    lines.push(`0 @F${++n}@ FAM`);
    f.partners.forEach((p, i) => lines.push(`1 ${i ? 'WIFE' : 'HUSB'} ${id.get(p)}`));
    for (const c of f.children) lines.push(`1 CHIL ${id.get(c)}`);
  }
  lines.push('0 TRLR');
  return `${lines.join('\n')}\n`;
}
