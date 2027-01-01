// Files from other apps that are neither a spreadsheet nor a feed list: notes and journal entries kept as Markdown, and a browser's bookmarks. Each becomes the rows a list
// or a tool here already takes, so the person sees them first and one undo takes them out. Seymour's older app writes all three in "Take it all out".
import { split } from './importer.js';

const un = (x) => x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, '\'').replace(/&amp;/g, '&');
const cell = (x) => { const v = String(x ?? ''); return /[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
/** Rows as the text of a spreadsheet. */
export const asCsv = (rows) => rows.map((r) => r.map(cell).join(',')).join('\n');
const clean = (v) => { const t = v.trim(); if (/^".*"$/.test(t)) { try { return JSON.parse(t); } catch { return t.slice(1, -1); } } return t.replace(/^'(.*)'$/, '$1'); };

/** The facts at the top of a Markdown file, and what is under them. */
export function frontOf(text) {
  const t = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'); const m = /^---\n([\s\S]*?)\n---\n?/.exec(t); const facts = {}; if (!m) return { facts, body: t.trim() };
  for (const l of m[1].split('\n')) { const p = /^(\w+):\s*(.*)$/.exec(l); if (p) facts[p[1].toLowerCase()] = /^\[.*\]$/.test(p[2].trim()) ? (split(p[2].trim().slice(1, -1).replace(/,\s+/g, ','))[0] ?? []).map(clean).filter(Boolean) : clean(p[2]); }
  return { facts, body: t.slice(m[0].length).trim() };
}
/** Journal files as what the journal's own tool reads. Each keeps its day, title, tags and whether it's a draft. */
export const journalOf = (files) => JSON.stringify({ entries: files.map((f) => ({ ...frontOf(f.text), f })).filter((x) => /^\d{4}-\d\d-\d\d/.test(x.facts.date ?? '') && x.body).map(({ facts, body }) => ({ date: `${facts.date.slice(0, 10)}T12:00:00`, title: facts.title || null, text: body, tags: [facts.tags ?? []].flat(), draft: /^draft$/i.test(facts.status ?? '') })) });
/** Notes: one for each thing they are on, or one for the file. */
export function notesOf(files) {
  const out = [['Name', 'Content', 'NoteDate', 'SourceURL']];
  for (const f of files) {
    const { facts, body } = frontOf(f.text); const own = /^# Notes from Seymour\n/.test(`${body}\n`);
    if (!own) { const h = /^#\s+(.+)\n?/.exec(body); const words = h ? body.slice(h[0].length).trim() : body; if (words || h) out.push([facts.title || h?.[1] || f.name.split('/').at(-1).replace(/\.\w+$/, ''), words || h[1], /^\d{4}-\d\d-\d\d/.exec(facts.date ?? '')?.[0] ?? '', '']); continue; }
    for (const part of body.split(/^## /m).slice(1)) { const [name, about = '', ...rest] = part.split('\n'); const words = rest.join('\n').trim(); if (words) out.push([name.trim(), words, [...words.matchAll(/, (\d{4}-\d\d-\d\d)$/gm)].map((m) => m[1]).sort().at(-1) ?? '', /\[Original\]\((https?:[^\s)]+)\)/.exec(about)?.[1] ?? '']); }
  }
  return asCsv(out);
}
export const isBookmarks = (text) => /^\s*<!DOCTYPE NETSCAPE-Bookmark/i.test(text);
/** A browser's bookmarks, or the older app's favorites: the page, when it was kept, and why. */
export function bookmarksOf(text) {
  const out = []; for (const m of text.matchAll(/<DT><A\s([^>]*)>([\s\S]*?)<\/A>(?:\s*<DD>([^\n<]*))?/gi)) { const g = (k) => un(new RegExp(`\\b${k}="([^"]*)"`, 'i').exec(m[1])?.[1] ?? ''); const url = g('HREF'); if (!/^https?:/i.test(url)) continue; const at = Number(g('ADD_DATE')); const ok = at > 0 && at < 4e9; out.push([un(m[2]).trim() || url, url, ok ? new Date(at * 1000).toISOString() : '', [un(m[3] ?? '').trim(), g('TAGS') && `Tags: ${g('TAGS').split(',').join(', ')}`].filter(Boolean).join('\n')]); }
  return { table: 'Posts', head: ['Name', 'PostURL', 'SavedAt', 'WhySaved'], data: out };
}
/** What a ZIP holds besides its lists: [{ what, n, files }]. Projects repeat the tasks, so they are left out. */
export function packsIn(names) {
  const md = names.filter((n) => /\.(md|markdown)$/i.test(n) && !/(^|\/)(projects\/|readme|__MACOSX|\._)/i.test(n)); const j = md.filter((n) => /(^|\/)journal\//i.test(n)); const o = md.filter((n) => !j.includes(n)); const b = names.filter((n) => /(bookmarks|favorites)[^/]*\.html?$/i.test(n));
  return [['journal', j], ['notes', o], ['favorites', b]].filter(([, l]) => l.length).map(([what, files]) => ({ what, files }));
}
