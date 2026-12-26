// What the Feeds screens and tools share: who posted, what's unread, what's muted, what a post is worth to you. Not a module itself.
import { addTo, asDay, clock, daysBetween, nice, niceTime, today } from '../core/dates.js';

export const pl = (n, one, many = `${one}s`) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const and = (l) => (l.length < 2 ? l[0] ?? '' : l.length === 2 ? l.join(' and ') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const cut = (s, n) => { const x = String(s ?? '').replace(/\s+/g, ' ').trim(); return x.length > n ? `${x.slice(0, n).replace(/\s+\S*$/, '')}...` : x; };
export const mins = (s) => { const n = Math.max(1, Math.round(s / 60)); return n < 60 ? `${n} min` : `${Math.floor(n / 60)} h${n % 60 ? ` ${n % 60} min` : ''}`; };
export const newest = (a, b) => (b.PublishedAt ?? 0) - (a.PublishedAt ?? 0);
export const ago = (ms) => { if (!ms) return ''; const m = Math.round((clock.now() - ms) / 6e4); if (m < 0) return nice(ms, { short: true }); if (m < 60) return `${Math.max(1, m)} min ago`; const d = daysBetween(ms, today()); return d <= 0 ? pl(Math.round(m / 60), 'hour') + ' ago' : d === 1 ? 'yesterday' : d < 7 ? `${d} days ago` : nice(ms, { short: true }); };
export const words = (s) => String(s ?? '').split(/\s+/).filter(Boolean).length;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Is this word or phrase in the text? Whole words, unless told otherwise. */
export const says = (text, phrase, whole = true) => { const p = String(phrase ?? '').trim(); return !!p && new RegExp(whole ? `(?<![\\p{L}\\p{N}])${esc(p)}(?![\\p{L}\\p{N}])` : esc(p), 'iu').test(String(text ?? '')); };

export const feedOf = (store, p) => store.get('Feeds', p?.FeedID);
export const sourceOf = (store, p) => store.get('Sources', feedOf(store, p)?.SourceID);
/** The feed that holds pages you save by hand. A new library has none yet, so the first save brings it along: { rows, id }, with id ready for FeedID. */
export const savedInto = (store) => { const f = store.where('Feeds', { FeedType: 'Saved by you' })[0]; return f ? { rows: [], id: f.ID } : { rows: [{ table: 'Sources', set: { Name: 'Saved by you', SourceKind: 'Saved by you' } }, { table: 'Feeds', set: { SourceID: '@0', Name: 'Saved by you', FeedType: 'Saved by you', FeedFormat: 'None' } }], id: '@1' }; };
export const sourceName = (store, p) => sourceOf(store, p)?.Name ?? feedOf(store, p)?.Name ?? 'Saved by you';
export const folderOf = (store, p) => store.get('Categories', p.CategoryID ?? feedOf(store, p)?.CategoryID ?? sourceOf(store, p)?.CategoryID);
export const bodyOf = (store, p) => store.one('PostBodies', { PostID: p.ID });
export const textOf = (store, p) => { const b = bodyOf(store, p); return b?.FullText ?? b?.Content ?? p.Summary ?? ''; };
/** Every word of a post, for searching, muting and rules. */
export const allText = (store, p) => { const b = bodyOf(store, p); return [p.Name, p.Summary, b?.FullText ?? b?.Content, b?.TranscriptText].filter(Boolean).join('\n'); };
export const byline = (store, p) => p.AuthorName ?? (p.AuthorPersonID ? store.title('People', store.get('People', p.AuthorPersonID)) : null);
export const priceOf = (store, p) => { const r = store.where('ProductPrices', { PostID: p.ID })[0]; if (r) return r.Price; const m = /\$\s?(\d[\d,]*(?:\.\d\d)?)/.exec(p.PostType === 'Product' ? p.Name : ''); return m ? Number(m[1].replace(/,/g, '')) : null; };
/** Seconds to read, hear or watch it. */
export const lengthOf = (store, p) => {
  const v = store.one('VideoDetails', { PostID: p.ID }); if (v?.DurationSeconds) return v.DurationSeconds;
  if (p.WorkID) { const e = store.tables.has('PodcastEpisodeDetails') && store.where('PodcastEpisodeDetails', (x) => x.WorkID === p.WorkID)[0]; const s = e?.DurationSeconds ?? (store.get('Works', p.WorkID)?.RuntimeMinutes ?? 0) * 60; if (s) return s; }
  const n = store.one('ArticleDetails', { PostID: p.ID })?.WordCount ?? words(textOf(store, p)); return n ? Math.max(20, (n / 238) * 60) : null;
};

/* ---- Hiding: mutes, spoiler shields, sources that are off ---- */
const people = (store, p) => { const l = store.where('PostPeople', { PostID: p.ID }); return { ids: new Set([p.AuthorPersonID, ...l.map((x) => x.PersonID)].filter(Boolean)), text: [byline(store, p), ...l.map((x) => x.NameText)].filter(Boolean).join('\n') }; };
export function matchesMute(store, m, p) {
  if (m.AppliesTo === 'Memories' || (m.UntilDate && m.UntilDate < today()) || m.TrashedAt) return false; const f = feedOf(store, p);
  if (m.FeedID && m.FeedID !== f?.ID) return false; if (m.SourceID && m.SourceID !== f?.SourceID) return false; if (m.CategoryID && m.CategoryID !== folderOf(store, p)?.ID) return false;
  const who = () => people(store, p);
  if (m.MuteType === 'Word') return says(allText(store, p), m.Phrase, m.IsWholeWord !== 0) || says(who().text, m.Phrase);
  if (m.MuteType === 'Person') { const w = who(); const n = m.PersonID ? store.title('People', store.get('People', m.PersonID)) : m.Phrase; return w.ids.has(m.PersonID) || says(`${w.text}\n${allText(store, p)}`, n); }
  if (m.MuteType === 'Topic') { const t = m.TopicID ? store.get('Topics', m.TopicID)?.Name : m.Phrase; return store.where('RecordTopics', (x) => x.EntityType === 'Posts' && x.EntityKey === p.Key && x.TopicID === m.TopicID).length > 0 || says(allText(store, p), t); }
  if (m.MuteType === 'Tag') return store.where('RecordTags', { EntityType: 'Posts', EntityKey: p.Key, TagID: m.TagID }).length > 0;
  return false;
}
function shieldFor(store, p) {
  if (p.PostType === 'Episode') return null;
  for (const s of store.where('SpoilerShields', { IsOn: 1 })) { if (s.HideWhat === 'Scores only' || (s.HideUntilDate && s.HideUntilDate < today())) continue; const names = [s.WorkID && store.title('Works', store.get('Works', s.WorkID)), ...String(s.ExtraWords ?? '').split('\n')].filter(Boolean); const hit = names.find((n) => says(allText(store, p), n)); if (hit) return names[0]; }
  return null;
}
/** Why a post stays out of the lists, in words, or null when it doesn't. */
export function hiddenWhy(store, p) {
  if (p.HiddenAt) return p.HiddenBy === 'Rule' ? `Hidden by a rule${p.FeedRuleID ? `: ${store.get('FeedRules', p.FeedRuleID)?.Name}` : ''}` : p.HiddenBy === 'Mute' ? 'Hidden by a mute' : 'You hid it';
  if (p.MutedAt) return 'You muted this conversation'; const s = sourceOf(store, p); if (s && !s.IsOn) return `${s.Name} is switched off`; if (s?.MutedUntilDate && s.MutedUntilDate >= today()) return `${s.Name} is quiet until ${nice(s.MutedUntilDate, { short: true })}`;
  const m = store.all('Mutes').find((x) => matchesMute(store, x, p)); if (m) return `Muted: ${m.Phrase ?? store.title('Mutes', m)}${m.UntilDate ? `, until ${nice(m.UntilDate, { short: true })}` : ''}`;
  const sp = shieldFor(store, p); return sp ? `Spoiler shield: ${sp}` : null;
}
export const isUnread = (p) => !p.ReadAt || !!p.KeepUnread;
/** Posts to show, newest first: not hidden, and copies tucked under their main post. */
export const visible = (store, keep = () => true) => store.where('Posts', (p) => !p.MainPostID && keep(p) && !hiddenWhy(store, p)).sort(newest);
export const unread = (store) => visible(store, (p) => isUnread(p));
/** The same thing a source posted in another place. */
export const tucked = (store, p) => store.where('Posts', { MainPostID: p.ID });

export const GROUPS = { Everything: null, Articles: ['Article', 'Newsletter', 'Link'], 'Listen and watch': ['Episode', 'Video', 'Short video', 'Live stream'], 'Social and forums': ['Social post', 'Forum thread', 'Photo'], 'Notices and dates': ['Official notice', 'Event', 'Status update', 'Page change'], 'Jobs, deals, releases': ['Job', 'Product', 'Release'] };

/* ---- What it's worth to you ---- */
const say = { More: 2, Less: -2 };
const signal = (store, type, key) => store.one('ReadingSignals', { SignalType: type, SignalKey: key });
/** The points behind a post's place, each with a plain reason. */
export function reasons(store, p) {
  const out = []; const add = (n, why, about) => { if (Math.abs(n) >= 0.05) out.push({ n, why, about }); }; const src = sourceOf(store, p); const text = allText(store, p);
  const learned = (x, more, less, about) => { if (!x || x.YourSay === 'Ignore this') return; if (x.YourSay) add(say[x.YourSay], `You asked for ${x.YourSay.toLowerCase()} of ${x.Label}`, about); else add(x.Weight, `${x.Weight > 0 ? more : less} (opened ${x.OpenCount}, skipped ${x.SkipCount})`, about); };
  if (src) { learned(signal(store, 'Source', src.Key), `You open a lot from ${src.Name}`, `You skip a lot from ${src.Name}`, 'Source'); if (say[src.Priority]) add(say[src.Priority], `${src.Name} is set to ${src.Priority}`, 'Source'); }
  const by = byline(store, p); if (by) learned(signal(store, 'Author', by.toLowerCase()), `You open most posts by ${by}`, `You skip posts by ${by}`, 'Author');
  for (const x of store.where('ReadingSignals', { SignalType: 'Word' })) if (says(p.Name, x.SignalKey, false)) learned(x, `You open posts about ${x.Label}`, `You skip posts about ${x.Label}`, 'Word');
  const len = lengthOf(store, p); if (len && len < 300) learned(signal(store, 'Length', 'under-5'), 'You finish short ones', 'You skip short ones', 'Length');
  const st = store.get('Stories', p.StoryID); if (st?.IsFollowing) add(3, `You follow the story "${st.Name}"`, 'Story');
  for (const i of interestsOf(store, p, text)) add(i.Priority === 'More' ? 2 : i.Priority === 'Less' ? 0.3 : 1, `It fits your interest "${i.Name}"`, 'Interest');
  if (p.PostKind === 'Sponsored') add(-5, 'Someone paid for it to be there', 'Kind'); if (p.PostKind === 'Trailer') add(-1, 'It is only a trailer', 'Kind');
  const old = daysBetween(p.PublishedAt, today()); if (old > 1) add(-Math.min(3, old * 0.25), `It is ${old} days old`, 'Age');
  return out.sort((a, b) => Math.abs(b.n) - Math.abs(a.n));
}
export const score = (store, p) => Math.round((5 + reasons(store, p).reduce((s, x) => s + x.n, 0)) * 10) / 10;
export function interestsOf(store, p, text = allText(store, p)) {
  const folder = folderOf(store, p)?.ID; return store.where('Interests', (i) => i.IsFollowing !== 0 && i.ShowInDigest !== 0 && ((i.CategoryID && i.CategoryID === folder) || String(i.Keywords ?? '').split(/[,\n]/).some((w) => says(text, w))));
}
/** The best few per interest: one post a story, no more than three from a source. */
export function pickPage(store, { days = 3 } = {}) {
  const from = addTo(today(), -days, 'day'); const pool = unread(store).filter((p) => asDay(p.PublishedAt) >= from && p.PostKind !== 'Sponsored' && !sourceOf(store, p)?.IsHiddenFromCounts).map((p) => ({ p, n: score(store, p), in: interestsOf(store, p) })).sort((a, b) => b.n - a.n);
  const used = new Set(); const stories = new Set(); const per = new Map(); const out = []; const rank = { More: 0, Normal: 1, Less: 2 };
  const take = (x, section, interest) => { const s = sourceOf(store, x.p)?.ID; if (used.has(x.p.ID) || (x.p.StoryID && stories.has(x.p.StoryID)) || (per.get(s) ?? 0) >= 3) return false; used.add(x.p.ID); if (x.p.StoryID) stories.add(x.p.StoryID); per.set(s, (per.get(s) ?? 0) + 1); out.push({ ...x, section, interest, why: reasons(store, x.p).find((r) => r.n > 0)?.why ?? 'New, and nothing else like it' }); return true; };
  for (const i of store.where('Interests', (x) => x.IsFollowing !== 0 && x.ShowInDigest !== 0).sort((a, b) => (rank[a.Priority] ?? 1) - (rank[b.Priority] ?? 1) || (a.Name < b.Name ? -1 : 1))) { let n = i.PicksPerDay ?? 2; for (const x of pool) { if (!n) break; if (x.in.some((y) => y.ID === i.ID) && take(x, i.Name, i)) n--; } }
  let n = 2; for (const x of pool) { if (!n) break; if (take(x, 'Everything else', null)) n--; }
  return out;
}

/* ---- Reading one post ---- */
const when = (ms) => `${nice(ms, { weekday: true, short: true })}, ${niceTime(ms)}`;
/** The facts that matter for this kind of post. */
export function factsOf(store, p) {
  const L = []; const add = (label, value, note) => { if (value !== null && value !== undefined && value !== '') L.push({ label, value: String(value), note }); }; const len = lengthOf(store, p); const src = sourceName(store, p); const f = feedOf(store, p);
  add('From', src, `${p.PostType}${f && f.Name !== src ? `, through ${f.Name}` : ''}`); add('Posted', ago(p.PublishedAt), byline(store, p) ? `By ${byline(store, p)}` : undefined);
  if (['Article', 'Newsletter', 'Episode', 'Video', 'Short video'].includes(p.PostType) && len) add(p.PostType === 'Episode' ? 'To hear' : /ideo/.test(p.PostType) ? 'To watch' : 'To read', len < 60 ? `${Math.round(len)} sec` : mins(len), p.ProgressValue ? `You stopped at ${mins(p.ProgressValue)}` : undefined);
  const a = store.one('ArticleDetails', { PostID: p.ID }); if (a?.IsPaywalled) add('Paywall', 'Yes', a.FreeCopyURL ? 'Your library has a free copy. See the links below.' : 'This one asks for a subscription.');
  if (p.PostType === 'Live stream') { const v = store.one('VideoDetails', { PostID: p.ID }); if (v?.StartsAt) add('Starts', when(v.StartsAt)); }
  if (p.PostType === 'Forum thread') { const t = store.one('ThreadDetails', { PostID: p.ID }); if (t) add('Replies', t.ReplyCount ?? 0, `${t.BoardName ?? t.ForumName}${t.IsSolved ? ', solved' : ''}${(t.ReplyCount ?? 0) > (t.RepliesRead ?? 0) ? `, ${pl(t.ReplyCount - (t.RepliesRead ?? 0), 'new one')} since you read it` : ', all read'}`); }
  if (p.PostType === 'Social post' || p.PostType === 'Photo') { const d = store.one('SocialPostDetails', { PostID: p.ID }); if (d) { add('Account', d.AccountHandle, d.Network); if (d.LikeCount || d.ReplyCount) add('Reactions', pl(d.LikeCount ?? 0, 'like'), pl(d.ReplyCount ?? 0, 'reply', 'replies')); if (d.ContentWarning) add('Content warning', d.ContentWarning, 'Closed until you pick "Yes" beside "Open it anyway"'); } }
  if (p.EventID) { const e = store.get('Events', p.EventID); if (e?.StartTime) add('When', when(e.StartTime), [e.PlaceName ?? (e.EstablishmentID && store.title('Establishments', store.get('Establishments', e.EstablishmentID)))].filter(Boolean)[0]); }
  if (p.JobListingID) { const j = store.get('JobListings', p.JobListingID); if (j?.PayMin) add('Pay', `$${j.PayMin}${j.PayMax && j.PayMax !== j.PayMin ? ` to $${j.PayMax}` : ''} ${j.PayPeriod === 'Hourly' ? 'an hour' : j.PayPeriod === 'Yearly' ? 'a year' : ''}`.trim(), j.ClosesDate ? `Closes ${nice(j.ClosesDate, { short: true })}` : undefined); }
  if (p.PostType === 'Product') { const n = priceOf(store, p); if (n) add('Price', `$${n.toFixed(2)}`); }
  if (p.SoftwareVersionID) { const v = store.get('SoftwareVersions', p.SoftwareVersionID); add('Version', v?.VersionNumber, v?.ReleaseDate ? `Released ${nice(v.ReleaseDate, { short: true })}` : undefined); }
  const t = tucked(store, p); if (t.length) add('Also posted as', pl(t.length, 'copy', 'copies'), t.map((x) => `${x.PostType}: ${cut(x.Name, 60)}`).join('. '));
  if (p.StoryID) { const o = store.where('Posts', (x) => x.StoryID === p.StoryID && x.ID !== p.ID); const st = store.get('Stories', p.StoryID); if (st) add('Story', st.Name, o.length ? `Also in ${and([...new Set(o.map((x) => sourceName(store, x)))])}` : 'No one else has it yet'); }
  if (p.RemovedAt) add('Taken down', nice(p.RemovedAt, { short: true }), 'The page is gone. This is the copy you kept.'); if (p.EditedAt) add('Changed since', ago(p.EditedAt), 'The publisher edited it after posting');
  if (p.WhySaved) add('You saved it', `"${p.WhySaved}"`); return L;
}
/** The post itself, in the shape its type calls for. */
export function readable(store, p, { open = false } = {}) {
  const b = bodyOf(store, p); const out = [p.Name, '', '']; out[1] = [sourceName(store, p), byline(store, p) === sourceName(store, p) ? null : byline(store, p), nice(p.PublishedAt, { short: true })].filter(Boolean).join(', '); const cw = store.one('SocialPostDetails', { PostID: p.ID })?.ContentWarning;
  if (cw && !open) { out.push(`Content warning: ${cw}.`, '', 'Pick "Yes" beside "Open it anyway" to read it.'); return out.join('\n'); }
  const t = b?.FullText ?? b?.Content ?? p.Summary; if (t) out.push(t);
  if (p.PostType === 'Page change') { const h = store.one('WatchHits', { PostID: p.ID }); if (h) out.push('', `Before: ${h.BeforeText}`, `Now: ${h.AfterText}`); }
  if (b?.TranslatedText) out.push('', `Translated (${b.TranslatedLanguageCode === 'es' ? 'Spanish' : b.TranslatedLanguageCode}):`, b.TranslatedText);
  if (b?.TranscriptText) out.push('', 'What they say:', b.TranscriptText);
  const v = store.one('VideoDetails', { PostID: p.ID }); if (v?.ChaptersJSON) { try { const l = JSON.parse(v.ChaptersJSON); if (l.length) out.push('', 'Chapters:', ...l.map((x) => `${Math.floor(x.at / 60)}:${String(x.at % 60).padStart(2, '0')} ${x.name}`)); } catch { /* a chapter list that can't be read is left out */ } }
  const th = store.one('ThreadDetails', { PostID: p.ID }); if (th) {
    const r = store.where('ThreadReplies', { PostID: p.ID }).sort((x, y) => (x.Position ?? 0) - (y.Position ?? 0)); const line = (x, deep) => { out.push(`${'    '.repeat(deep)}${x.AuthorName}: ${x.Content}${x.ExternalID === th.AnswerReplyID ? ' (the answer)' : ''}`); for (const c of r.filter((y) => y.ParentExternalID === x.ExternalID)) line(c, deep + 1); };
    if (r.length) { out.push('', `Replies kept here (${r.length} of ${th.ReplyCount ?? r.length}):`); for (const x of r.filter((y) => !y.ParentExternalID)) line(x, 0); }
  }
  if (!t && !th && out.length <= 3) out.push('This feed sends only the headline. Open the page to read the rest.');
  const h = store.where('Highlights', { EntityType: 'Posts', EntityKey: p.Key }); if (h.length) out.push('', 'You marked:', ...h.map((x) => `"${x.Quote}"${x.Note ? ` (${x.Note})` : ''}`));
  return out.join('\n').replace(/\n{3,}/g, '\n\n');
}
export const linksOf = (store, p) => { const a = store.one('ArticleDetails', { PostID: p.ID }); const b = bodyOf(store, p); return [p.PostURL && !p.RemovedAt && { label: 'Open the page itself', url: p.PostURL }, a?.FreeCopyURL && { label: 'Free copy through your library', url: a.FreeCopyURL }, b?.CommentsURL && { label: 'Comments', url: b.CommentsURL }].filter((x) => x && /^https:/.test(x.url)); };
/** What "read" means everywhere: the post, its copies, a thread's replies and the episode in Podcasts. */
export function markRead(store, p) {
  const now = clock.now(); const rows = [{ table: 'Posts', id: p.ID, set: { ReadAt: now, OpenedAt: p.OpenedAt ?? now, KeepUnread: 0, ...(p.SavedAt && !p.DoneAt ? { DoneAt: now } : {}) } }, ...tucked(store, p).filter((x) => !x.ReadAt).map((x) => ({ table: 'Posts', id: x.ID, set: { ReadAt: now } }))];
  const t = store.one('ThreadDetails', { PostID: p.ID }); if (t?.ReplyCount) rows.push({ table: 'ThreadDetails', id: t.ID, set: { RepliesRead: t.ReplyCount } });
  if (p.PostType === 'Episode' && p.WorkID) { const me = store.me()?.ID; const w = store.where('PersonWorks', (x) => x.WorkID === p.WorkID && (!x.PersonID || x.PersonID === me))[0]; rows.push(w ? { table: 'PersonWorks', id: w.ID, set: { Status: 'Completed' } } : { table: 'PersonWorks', set: { WorkID: p.WorkID, PersonID: me, Status: 'Completed' } }); }
  return rows;
}

/* ---- Addresses ---- */
const JUNK = /^(utm_\w+|fbclid|gclid|mc_[ce]id|igshid|ref|ref_src|cmpid)$/i;
/** One address without its tracking, so the same page matches itself. Null when it isn't an address. */
export function tidy(url) { let u; try { u = new URL(/^[a-z]+:\/\//i.test(String(url).trim()) ? String(url).trim() : `https://${String(url).trim()}`); } catch { return null; } if (!/^https?:$/.test(u.protocol) || !u.hostname.includes('.')) return null; for (const k of [...u.searchParams.keys()]) if (JUNK.test(k)) u.searchParams.delete(k); u.hash = ''; u.hostname = u.hostname.replace(/^www\./, ''); return u.toString().replace(/\/$/, ''); }
export const hostOf = (url) => { const t = tidy(url); return t ? new URL(t).hostname : null; };
/** A name to start from, taken from the address. */
export const nameFrom = (url) => { const h = hostOf(url); if (!h) return ''; const at = /\/@([\w.-]+)/.exec(url)?.[1]; if (at) return at; const w = h.split('.')[0].replace(/[-_]+/g, ' '); return w.replace(/\b\w/g, (c) => c.toUpperCase()); };

/* ---- Rules ---- */
/** Does one condition fit a post? */
export function fitsCondition(store, c, p) {
  const v = { Title: () => p.Name, Text: () => textOf(store, p), 'Title or text': () => allText(store, p), Author: () => byline(store, p) ?? '', 'Person in it': () => people(store, p).text, Address: () => p.PostURL ?? '', 'Length in minutes': () => { const s = lengthOf(store, p); return s === null ? null : s / 60; }, Language: () => bodyOf(store, p)?.LanguageCode ?? '', 'Tag from the site': () => store.one('ArticleDetails', { PostID: p.ID })?.Section ?? '', Topic: () => interestsOf(store, p).map((i) => i.Name).join('\n'), 'Kind of post': () => p.PostKind ?? 'Regular', Price: () => priceOf(store, p), 'Replies or likes': () => Math.max(store.one('SocialPostDetails', { PostID: p.ID })?.LikeCount ?? 0, store.one('ThreadDetails', { PostID: p.ID })?.ReplyCount ?? 0), 'Picture count': () => (p.ImageURL ? 1 : 0) }[c.MatchField]();
  const w = String(c.Pattern ?? '').trim(); if (!w) return false; const n = Number(w);
  switch (c.MatchType) { case 'Does not contain': return !says(v, w, !!c.IsWholeWord); case 'Starts with': return String(v ?? '').toLowerCase().startsWith(w.toLowerCase()); case 'Is': return String(v ?? '').trim().toLowerCase() === w.toLowerCase(); case 'More than': return v !== null && Number(v) > n; case 'Less than': return v !== null && Number(v) < n; case 'Matches pattern': try { return new RegExp(w, c.IsCaseSensitive ? '' : 'i').test(String(v ?? '')); } catch { return false; } default: return says(v, w, !!c.IsWholeWord); }
}
export const caughtBy = (store, rule, conds) => store.all('Posts').sort(newest).slice(0, 200).filter((p) => { const f = feedOf(store, p); if (rule.FeedID && rule.FeedID !== f?.ID) return false; if (rule.SourceID && rule.SourceID !== f?.SourceID) return false; if (rule.PostType && rule.PostType !== p.PostType) return false; if (!conds.length) return !!(rule.FeedID || rule.SourceID || rule.PostType); return rule.MatchAll ? conds.every((c) => fitsCondition(store, c, p)) : conds.some((c) => fitsCondition(store, c, p)); });

/* ---- How a feed is doing ---- */
export function healthOf(store, f) {
  const h = store.one('FeedHealth', { FeedID: f.ID }); const posts = store.where('Posts', { FeedID: f.ID }).sort(newest); const days = daysBetween(posts.at(-1)?.PublishedAt ?? clock.now(), today()); const gap = posts.length > 2 ? Math.max(1, days / (posts.length - 1)) : null; const quiet = posts[0] ? daysBetween(posts[0].PublishedAt, today()) : null;
  const recent = posts.filter((p) => daysBetween(p.PublishedAt, today()) <= 30); const opened = recent.filter((p) => p.OpenedAt || p.ReadAt).length;
  const state = h && (h.FailuresInRow >= 3 || ['Broken', 'Gone', 'Moved', 'Needs sign-in'].includes(h.Health)) ? 'Broken' : h?.Health === 'Too busy' || (recent.length >= 20 && opened / recent.length < 0.1) ? 'Noisy' : gap && quiet > 14 && quiet > gap * 3 ? 'Silent' : 'Fine';
  return { h, posts, recent, opened, gap, quiet, state };
}
/** Everything about a source over a stretch of days. */
export function cardOf(store, s, days = 90) {
  const from = addTo(today(), -days, 'day'); const feeds = store.where('Feeds', { SourceID: s.ID }); const ids = new Set(feeds.map((f) => f.ID)); const posts = store.where('Posts', (p) => ids.has(p.FeedID) && asDay(p.PublishedAt) >= from).sort(newest); const keys = new Set(posts.map((p) => p.Key)); const pid = new Set(posts.map((p) => p.ID));
  const span = Math.max(1, Math.min(days, daysBetween(s.FollowedSinceDate?.length === 10 && s.FollowedSinceDate > from ? s.FollowedSinceDate : from, today())) / 7); const opened = posts.filter((p) => p.OpenedAt || p.ReadAt);
  return { feeds, posts, opened, perWeek: posts.length / span, share: posts.length ? opened.length / posts.length : 0, seconds: store.where('ReadingSessions', (r) => pid.has(r.PostID)).reduce((a, r) => a + r.Seconds, 0), saved: posts.filter((p) => p.SavedAt).length, marks: store.where('Highlights', (h) => h.EntityType === 'Posts' && keys.has(h.EntityKey)).length };
}
