// Family for homes without small children: two people, one person, and family who live somewhere else. Not a module.
import { timeOfDay } from './typed.js';
import { addTo, asDay, daysBetween, niceTime } from '../core/dates.js';
import { plural } from '../core/finance.js';
import { atTime } from './entertainment.js';
import { eventPeople, HOUR, load, stop, tidy, titleOf, wd } from './family.js';
import { and, by, d, meId, n0, phoneOf, T, when, who } from './house.js';

const living = (s, id) => { const p = s.get('People', id); return p && !p.DeathDate && !p.TrashedAt; };
const partnerId = (s) => s.where('PersonRelationships', (r) => ['Spouse', 'Partner', 'Domestic partner'].includes(r.RelationshipType) && !r.EndDate && [r.PersonID, r.RelatedPersonID].includes(meId(s))).map((r) => (r.PersonID === meId(s) ? r.RelatedPersonID : r.PersonID)).find((id) => living(s, id)) ?? s.where('FamilyMembers', (f) => f.FamilyRole === 'Partner' && f.IsActive !== 0)[0]?.PersonID ?? null;
const shown = (s, e) => e.Status !== 'Canceled' && e.ShowAs !== 'Free' && s.get('Calendars', e.CalendarID)?.IsVisible !== 0;
/** The next time a date that comes every year comes round. */
const yearly = (day, t) => { if (!/^\d{4}-\d\d-\d\d$/.test(day ?? '')) return null; const x = `${t.slice(0, 4)}${day.slice(4)}`; return x >= t ? x : `${Number(t.slice(0, 4)) + 1}${day.slice(4)}`; };

/** The day, and how far off it is when that is soon enough to matter. */
const onDay = (x, t) => (daysBetween(t, x) < 45 ? `${d(x)}, ${when(x, t)}` : d(x));

/* ---------- The two of us ---------- */
export const partners = ({ store: s }) => { const p = partnerId(s); const l = s.where('FamilyMembers', (f) => f.IsActive !== 0 && !f.IsChild && f.PersonID !== meId(s) && ['Partner', 'Like family', 'Other relative', 'Sibling'].includes(f.FamilyRole)).map((f) => f.PersonID); return [...new Set([p, ...l])].filter((x) => x && living(s, x)).map((x) => ({ value: x, label: who(s, x) })); };
export function twoOfUs(v, { store: s, today: t }) {
  const id = v.who === '' ? null : v.who || partnerId(s); if (!id) { const r = onMyOwn({}, { store: s, today: t }); return { ...r, links: [{ label: 'Pick who checks on me, and how', to: 't-G02--on-my-own' }, { label: 'Share your life with someone? Add them', to: 'm-G02--people' }] }; }
  const me = meId(s); const n = who(s, id); const len = Math.min(8, Math.max(1, n0(v.hours, 3))); const said = String(v.from ?? '').trim(); const from = said ? timeOfDay(said, 'pm') : '18:00'; if (!from) return { headline: 'Type a time such as 6:00 PM' }; const nights = [];
  const busyAt = (a, b) => s.where('CalendarEvents', (e) => !e.IsAllDay && shown(s, e) && e.StartAt < b && (e.EndAt > e.StartAt ? e.EndAt : e.StartAt + HOUR) > a).filter((e) => { const p = eventPeople(s, e); return [...p.on, ...p.drive].some((x) => x === id || x === me) || !p.on.length; });
  for (let i = 0; i < 21 && nights.length < 4; i += 1) { const day = addTo(t, i, 'day'); let a; try { a = atTime(day, from); } catch { a = NaN; } if (!Number.isFinite(a)) return { headline: 'Type a time such as 6:00 PM' }; if (a < Date.now()) continue; if (!busyAt(a, a + len * HOUR).length) nights.push({ day, a }); }
  const isDate = (r) => /date night|anniversary/i.test(`${r.Occasion ?? ''} ${r.Title ?? r.Name ?? ''}`); const plans = [...s.where('Reservations', (r) => !/cancel|passed/i.test(r.Status ?? '') && isDate(r)).map((r) => ({ at: r.StartAt, name: r.Name, sure: r.Status !== 'Considering' })), ...s.where('CalendarEvents', (e) => shown(s, e) && isDate(e)).map((e) => ({ at: e.StartAt, name: titleOf(e), sure: true }))].filter((x) => x.at).sort(by((x) => x.at));
  const next = plans.find((x) => x.at > Date.now() && x.sure); const last = plans.filter((x) => x.at < Date.now() && x.sure).at(-1);
  const occ = s.where('Occasions', (o) => (o.PersonID === id && [null, undefined, me].includes(o.OtherPersonID)) || (o.PersonID === me && o.OtherPersonID === id)).map((o) => ({ name: o.Name, day: yearly(o.OccasionDate, t), note: o.TraditionText })).filter((o) => o.day); const bd = yearly(s.get('People', id).Birthdate, t); if (bd && !occ.some((o) => /birthday/i.test(o.name))) occ.push({ name: `${n}'s birthday`, day: bd }); occ.sort(by((o) => o.day));
  const work = load({}, { store: s, today: t }).lines?.filter((x) => [who(s, me), n].includes(x.label) && /minute/.test(x.value)) ?? [];
  const talk = s.where('MeetingItems', (m) => ['Open', 'Moved to next time'].includes(m.Status) && ['Agenda', 'Decision'].includes(m.ItemType)).length; const pick = nights[0];
  return {
    headline: pick ? `Both free ${wd(pick.day)} at ${niceTime(pick.a)}` : `No free evening for both of you in three weeks`, lines: [
      { label: 'Next plan together', value: next ? wd(asDay(next.at)) : 'Nothing yet', note: next?.name }, ...(last ? [{ label: 'Last one', value: when(asDay(last.at), t).replace(/ late$/, ' ago'), note: last.name }] : []),
      ...(nights.length > 1 ? [{ label: 'Also free', value: nights.slice(1).map((x) => wd(x.day)).join(', ') }] : []), ...occ.slice(0, 2).map((o) => ({ label: o.name, value: onDay(o.day, t), note: o.note })),
      ...work.map((x) => ({ label: `Work at home: ${x.label}`, value: x.value })), ...(talk ? [{ label: 'Waiting to be talked over', value: plural(talk, 'thing') }] : [])],
    steps: [...(!nights.length ? ['Move one thing, or try a lunch: change the time above.'] : []), ...(work.length === 2 ? ['Does the work at home feel fair to both? Hand one job over, all of it, noticing included.'] : [])],
    links: [{ label: 'Ideas you have not done lately', to: 't-I02--together' }, { label: 'Who carries what', to: 't-G02--load' }],
    ...(pick ? { save: { label: `Keep ${wd(pick.day)} for the two of us`, rows: [{ table: 'CalendarEvents', set: { Title: `Evening with ${n}`, StartAt: pick.a, EndAt: pick.a + len * HOUR, EventKind: 'Social', CalendarID: s.where('Calendars', (c) => c.IsDefault)[0]?.ID ?? s.all('Calendars')[0]?.ID } }] } } : {}),
  };
}

/* ---------- On my own ---------- */
export function onMyOwn(v, { store: s, today: t }) {
  const me = meId(s); const near = s.where('Contacts', (c) => !c.IsNoContact && !c.ArchivedAt && living(s, c.PersonID)); const holders = near.filter((c) => c.IsKeyHolder).map((c) => c.PersonID); const ice = s.where('EmergencyContacts', (c) => (!c.ForPersonID || c.ForPersonID === me) && c.ContactPersonID && living(s, c.ContactPersonID)).sort(by((c) => c.CallOrder ?? 9));
  const lives = new Set(s.where('FamilyMembers', (f) => f.IsActive !== 0).map((f) => f.PersonID)); const id = v.who || holders.find((x) => !lives.has(x)) || ice.map((c) => c.ContactPersonID).find((x) => !lives.has(x)) || null; const n = id ? who(s, id) : null; const how = v.how ?? 'Text every morning'; const by0 = v.by || '10:00 AM';
  const talked = id ? s.where('Interactions', (x) => x.ContactPersonID === id && x.InteractionDate <= t).sort(by((x) => x.InteractionDate, -1))[0] : null; const card = s.where('EmergencyCards', (c) => (c.PersonID ?? me) === me).length > 0;
  const hasKey = id && holders.includes(id); const ph = id ? phoneOf(s, id) : null;
  const need = [!id && 'Pick one person who would check on you', id && !hasKey && `Give ${n} a key, or tell ${n} where one is`, id && !ph && `Add a phone number for ${n}`, !ice.length && 'Add an emergency contact', !card && 'Fill in the emergency card for your wallet'].filter(Boolean);
  const meName = who(s, me);
  return {
    headline: !id ? 'Pick one person who would notice' : need.length ? `${plural(need.length, 'thing')} to settle with ${n}` : `${n} would notice, and can get in`,
    lines: [{ label: 'Who would notice', value: n ?? 'Nobody picked', note: talked ? `Last in touch ${d(talked.InteractionDate)}` : undefined }, { label: 'Has a key', value: holders.length ? and(holders.map((x) => who(s, x))) : 'Nobody' }, { label: 'Called first in an emergency', value: ice[0] ? who(s, ice[0].ContactPersonID) : 'Nobody yet' }, { label: 'Emergency card', value: card ? 'Filled in' : 'Not yet' }],
    steps: [...need, 'Say what happens if you don\'t answer: call, then knock, then go in or call 911.', 'Tell them when you travel, so a quiet day doesn\'t scare anyone.'],
    text: id ? tidy([`Hi ${n}. I live alone, and I'd like one person to notice if something is wrong. Would you be that person?`, '', how === 'Text every morning' ? `I'll text you each morning. If you hear nothing by ${by0}, please call me.` : how === 'Call once a week' ? `Let's talk once a week. If I miss it and don't call back by ${by0} the next day, please check on me.` : `Please text me each day. If I don't answer by ${by0}, please call.`, 'If I don\'t pick up, please come by and knock. If you\'re worried, call 911.', hasKey ? 'You already have a key.' : 'I\'ll get you a key.', 'I\'m glad to do the same for you.', '', meName]) : undefined,
    links: [{ label: 'Emergency page', to: 'x-emergency' }, { label: 'Falls check', to: 't-F03--falls-check' }],
    ...(id ? { save: { label: `Remind me to ask ${n}`, rows: [{ table: 'Tasks', set: { Name: `Ask ${n} to be the one who checks on me`, DueDate: addTo(t, 1, 'day') } }] } } : {}),
  };
}

/* ---------- Family who live somewhere else ---------- */
const REL = { Parent: 'parent', 'Parent-in-law': 'parent-in-law', Child: 'grown child', Sibling: 'brother or sister', Grandparent: 'grandparent', Grandchild: 'grandchild' };
const relOf = (s, id) => { const me = meId(s); const r = s.where('PersonRelationships', (x) => x.PersonID === me && x.RelatedPersonID === id)[0]; return r ? r.RelationshipType : null; };
export const farFamily = ({ store: s }) => { const home = new Set(s.where('FamilyMembers', (f) => f.IsActive !== 0 && f.IsChild).map((f) => f.PersonID)); const me = meId(s); const l = [...s.where('PersonRelationships', (r) => r.PersonID === me && REL[r.RelationshipType]).map((r) => r.RelatedPersonID), ...s.where('Contacts', (c) => c.Relationship === 'Family' && !c.IsNoContact && !c.ArchivedAt).map((c) => c.PersonID)]; return [...new Set(l)].filter((x) => living(s, x) && !home.has(x) && x !== partnerId(s)).map((x) => ({ value: x, label: who(s, x) })); };
export function farApart(v, { store: s, today: t }) {
  const id = v.who; if (!id) return { headline: 'Add someone in the family who lives elsewhere', steps: ['Add a parent, a grown child, a brother or a sister in People, and say how you are related.'], links: [{ label: 'Open the People tab', to: 'm-G02--people' }] };
  const n = who(s, id); const c = s.where('Contacts', { PersonID: id })[0]; const talks = s.where('Interactions', (x) => x.ContactPersonID === id && x.InteractionDate && x.InteractionDate <= t).sort(by((x) => x.InteractionDate, -1)); const last = talks[0]; const every = Math.max(1, Math.round(n0(v.every) || n0(c?.ReachOutEveryDays) || 7)); const due = last ? addTo(last.InteractionDate, every, 'day') : t;
  const seen = s.where('CalendarEvents', (e) => e.StartAt > Date.now() && shown(s, e)).filter((e) => eventPeople(s, e).on.includes(id)).sort(by((e) => e.StartAt))[0]; const stay = s.where('HomeStays', (h) => h.GuestPersonID === id && !['Finished', 'Canceled'].includes(h.Status)).sort(by((h) => h.StartDate))[0]; const promised = talks.filter((x) => x.MyPromiseText && !x.FollowedUpAt && x.Outcome !== 'Resolved'); const theirs = talks.filter((x) => x.PromisedText && ![ 'Yes'].includes(x.PromiseKept)); const bring = talks.map((x) => x.NextTopicText ?? x.RememberNextTime).find(Boolean);
  const rel = relOf(s, id); const bd = yearly(s.get('People', id).Birthdate, t); const helpers = s.where('CareTeamMembers', (h) => h.CaredForPersonID === id && h.PersonID && h.PersonID !== meId(s) && !(h.UntilDate && h.UntilDate < t)); const parent = /Parent|Grandparent/.test(rel ?? '');
  const note = [v.said, v.next && `Next time: ${v.next}`].filter(Boolean).join('\n') || null;
  return {
    headline: due <= t ? `Get in touch with ${n} today` : `Next call with ${n}: ${wd(due)}`,
    lines: [{ label: 'Last in touch', value: last ? `${d(last.InteractionDate)}, ${String(last.InteractionType).toLowerCase()}` : 'Not written down yet', note: last?.Topic }, { label: 'Best way', value: [c?.PreferredMethod, c?.BestTimeText].filter(Boolean).join(', ') || phoneOf(s, id) || 'Add a phone number', note: c?.PreferredMethod ? phoneOf(s, id) ?? undefined : undefined }, ...(bring ? [{ label: 'Ask about', value: bring }] : []), ...promised.slice(0, 2).map((x) => ({ label: 'You promised', value: x.MyPromiseText })), ...theirs.slice(0, 2).map((x) => ({ label: `${n} promised`, value: x.PromisedText })), { label: 'Next time together', value: stay ? T(s, 'HomeStays', stay.ID) : seen ? `${wd(asDay(seen.StartAt))}, ${titleOf(seen)}` : 'Nothing planned' }, ...(bd ? [{ label: 'Birthday', value: onDay(bd, t) }] : []), ...(helpers.length ? [{ label: 'Who else helps', value: and([...new Set(helpers.map((h) => who(s, h.PersonID)))]) }] : [])],
    steps: [parent ? 'On the call: how did you sleep, what did you eat, any falls, any mail you didn\'t understand?' : rel === 'Child' ? 'Ask one question you don\'t know the answer to. Save the advice unless it is asked for.' : 'One good question beats a long list.', 'Saving the call moves the next date by itself.'],
    links: [...(parent ? [{ label: 'Caring for a parent', to: 'm-G02--care' }] : []), { label: `Everything about ${n}`, to: `r-People-${id}` }],
    save: { label: `Save: we talked today`, rows: [{ table: 'Interactions', set: { ContactPersonID: id, InteractionType: v.how ?? 'Call', InteractionDate: t, Topic: v.said ? stop(v.said).slice(0, 60) : 'Catching up', NextTopicText: v.next || null, Notes: note } }, ...(c ? [{ table: 'Contacts', id: c.ID, set: { NextReachOutDate: addTo(t, every, 'day'), ...(v.every ? { ReachOutEveryDays: every } : {}) } }] : [])] },
  };
}

export const US_TOOLS = [
  { key: 'two-of-us', resultFirst: true, name: 'The two of us, or just me', icon: 'heart', about: 'An evening you are both free and a fair share at home. On your own: who would notice, and who has a key.', more: 'two', words: 'couple partner husband wife spouse marriage date night anniversary evening together', features: ['G02-01'], fields: [{ key: 'who', label: 'With', type: 'select', options: ({ store }) => [...partners({ store }), { value: '', label: 'Just me' }], default: ({ store }) => partnerId(store) ?? '' }, { key: 'from', label: 'Starting at', type: 'text', default: '6:00 PM', when: (v) => !!v.who }, { key: 'hours', label: 'Hours together', type: 'number', default: 3, when: (v) => !!v.who }], run: twoOfUs },
  { key: 'on-my-own', resultFirst: true, name: 'If I live alone', icon: 'house', about: 'Who would notice, who has a key, and the message that asks them.', words: 'live alone single by myself check on me widow widower who would notice emergency key', features: ['G02-01'], fields: [{ key: 'who', label: 'Who checks on me', type: 'select', options: ({ store: s }) => [{ value: '', label: 'Pick for me' }, ...s.where('Contacts', (c) => ['Neighbor', 'Friend', 'Family'].includes(c.Relationship) && !c.IsNoContact && !c.ArchivedAt && living(s, c.PersonID)).map((c) => ({ value: c.PersonID, label: who(s, c.PersonID) }))], default: '' }, { key: 'how', label: 'How', type: 'select', options: ['Text every morning', 'They text me', 'Call once a week'], default: 'Text every morning' }, { key: 'by', label: 'Worry after', type: 'text', default: '10:00 AM' }], run: onMyOwn },
  { key: 'far-apart', resultFirst: true, name: 'Family who live elsewhere', icon: 'phone', about: 'A parent, a grown child, a brother or sister: last call, next call, what to ask and what was promised.', words: 'call mom call dad grown child adult son daughter parent far away long distance sister brother visit phone', features: ['G02-01'], fields: [{ key: 'who', label: 'Who', type: 'select', options: farFamily, default: ({ store }) => farFamily({ store })[0]?.value ?? null }, { key: 'how', label: 'How', type: 'select', options: ['Call', 'Video call', 'Text', 'Visit'], default: 'Call' }, { key: 'said', label: 'What we talked about', type: 'textarea' }, { key: 'next', label: 'Ask next time', type: 'text' }, { key: 'every', label: 'Be in touch every how many days', type: 'number', help: 'Empty keeps what you have.' }], run: farApart },
];
