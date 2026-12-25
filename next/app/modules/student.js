// A student's own first page, and the record a homeschooling family keeps. Used by Schools (B01).
import { addTo, asDay, fromDay, nice } from '../core/dates.js';
import { placeName } from '../core/places.js';
import { by, courseOrg, dayName, first, idOf, isNum, letterOf, many, num, running, scaleOf, sum } from './B01.js';
import { checked, homeState } from './career.js';

const sh = (d) => nice(d, { short: true, weekday: true });
const clock12 = (t) => { const [h, m] = String(t).split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
const attending = (s) => s.all('PersonEducation').filter((e) => e.EducationStatus === 'Attending');
const nameOf = (s, id) => first(s, id);
/** Students who have classes here come first. The person using Seymour comes before their children only when they are the only student. */
export const students = (s) => attending(s).map((e) => ({ e, n: s.where('PersonCourses', { PersonEducationID: e.ID }).filter((p) => p.Status === 'In progress').length })).sort(by((x) => x.n, -1)).map(({ e }) => ({ value: e.ID, label: nameOf(s, e.PersonID) }));

export const mySchoolFields = [
  { key: 'who', label: 'Student', type: 'select', buttons: true, options: ({ store }) => students(store), default: ({ store }) => idOf(store, 'PersonEducation', 'b-ed-elliott') ?? students(store)[0]?.value ?? null },
  { key: 'work', label: 'Add work you just got', type: 'text', optional: true, placeholder: 'Read chapter 9' },
  { key: 'cls', label: 'For which class', type: 'select', options: ({ store }) => ['', ...store.all('PersonCourses').filter((p) => p.Status === 'In progress' && p.PersonEducationID).map((p) => ({ value: p.ID, label: `${store.title('Courses', store.get('Courses', p.CourseID))}, ${nameOf(store, store.get('PersonEducation', p.PersonEducationID)?.PersonID)}` }))], default: '' },
  { key: 'due', label: 'Due', type: 'date', default: ({ today }) => addTo(today, 1, 'days') },
];
export function mySchool(v, { store: s, today }) {
  const e = s.get('PersonEducation', v.who); if (!e) return { headline: 'Add your school first', steps: ['Open Schools and homeschool, then add the school you go to.', 'Add each class in Learning, Courses.', 'This page then shows what is due, what is missing and every grade.'] };
  const mine = s.where('PersonCourses', { PersonEducationID: e.ID }).filter((p) => p.Status === 'In progress'); const nm = (p) => s.title('Courses', s.get('Courses', p.CourseID));
  const work = mine.map((p) => { const g = running(s, p); const scale = scaleOf(s, courseOrg(s, p)); const open = g.items.filter((i) => i.waiting && !i.a.DoneDate && !(i.s?.SubmittedAt)); return { p, g, scale, open, missing: g.items.filter((i) => i.missing) }; });
  const due = work.flatMap((w) => w.open.map((i) => ({ w, a: i.a, day: asDay(i.a.DueAt) }))).sort(by((x) => x.a.DueAt ?? 9e15)); const missing = work.flatMap((w) => w.missing.map((i) => ({ w, a: i.a }))); const late = due.filter((x) => x.day && x.day < today);
  const day = dayName(today); const meets = s.where('ClassMeetings', (m) => mine.some((p) => p.ClassID === m.ClassID) && m.DayOfWeek === day).sort(by((m) => m.StartTime ?? ''));
  const teacher = (p) => { const c = s.get('Classes', p.ClassID); const t = c && s.where('ClassInstructors', { ClassID: c.ID })[0]; return t ? s.title('People', s.get('People', t.PersonID)) : null; };
  const exams = s.all('PersonExams').filter((x) => (x.PersonID ?? null) === (e.PersonID ?? null) && asDay(x.ScheduledAt) >= today).sort(by((x) => asDay(x.ScheduledAt)));
  const cls = mine.find((p) => p.ID === v.cls); const m0 = missing[0]; const who = nameOf(s, e.PersonID);
  const lines = [...missing.map(({ w, a }) => ({ label: `Missing: ${a.Title}`, value: nm(w.p), note: 'It counts as zero until it is in. Ask if you can still turn it in.' })), ...due.slice(0, 6).map(({ w, a, day: d }) => ({ label: a.Title, value: d ? (d < today ? `Late, was due ${sh(d)}` : d === today ? 'Due today' : `Due ${sh(d)}`) : 'No date', note: [nm(w.p), a.EstimateMinutes && `about ${a.EstimateMinutes >= 60 ? `${num(a.EstimateMinutes / 60)} hours` : `${a.EstimateMinutes} minutes`}`].filter(Boolean).join(', ') })),
    ...meets.map((m) => ({ label: `Class today: ${s.title('Classes', s.get('Classes', m.ClassID))}`, value: m.StartTime ? clock12(m.StartTime) : 'Today', note: m.RoomText ? `Room ${m.RoomText}` : undefined })), ...exams.slice(0, 1).map((x) => ({ label: `Next exam: ${s.title('PersonExams', x)}`, value: sh(asDay(x.ScheduledAt)) }))];
  const head = missing.length || late.length ? `${who}, start with ${missing[0]?.a.Title ?? late[0].a.Title}` : due.length ? `Next: ${due[0].a.Title}${due[0].day ? `, due ${sh(due[0].day)}` : ''}` : mine.length ? 'Nothing is due' : 'Add your classes in Learning, Courses';
  return { headline: head, lines,
    table: mine.length ? { cols: ['Class', 'Grade now', 'Goal', 'Next due'], rows: work.map((w) => [nm(w.p), w.g.pct === null ? 'Nothing graded yet' : `${num(w.g.pct)}%, ${letterOf(w.scale, w.g.pct).Letter}`, w.p.GoalGrade ?? '', (() => { const x = due.find((q) => q.w === w); return x?.day ? sh(x.day) : ''; })()]) } : undefined,
    text: m0 ? `Hello${teacher(m0.w.p) ? ` ${teacher(m0.w.p)}` : ''},\n\nI see that ${m0.a.Title} for ${nm(m0.w.p)} is marked missing. May I still turn it in, and by what day? Will it lose points for being late?\n\nThank you,\n${who}` : undefined,
    save: v.work && cls ? { label: 'Add it to my work', rows: [{ table: 'Assignments', set: { Title: v.work, ...(cls.ClassID ? { ClassID: cls.ClassID } : { PersonCourseID: cls.ID }), DueAt: v.due ? fromDay(v.due, 23) + 59 * 6e4 : null } }] } : undefined };
}

// ---------- homeschool
const SUBJECTS = [['Language arts', '23.0101'], ['Math', '27.0101'], ['Science', '40.0101'], ['History', '54.0101'], ['Government and social studies', '45.0101'], ['Art and music', '50.0101'], ['Physical education', '31.0501'], ['Something else', null]];
const schoolStart = (today) => `${Number(today.slice(5, 7)) >= 7 ? today.slice(0, 4) : Number(today.slice(0, 4)) - 1}-07-01`;
const kidsOf = (s) => { const l = attending(s).filter((e) => e.PersonID && /Preschool|Elementary|Middle|High|K-12|Homeschool/.test(e.SchoolType ?? '')).sort(by((e) => (e.SchoolType === 'Homeschool' ? 0 : 1))); return l.map((e) => ({ value: e.PersonID, label: nameOf(s, e.PersonID) })); };
export const homeschoolFields = [
  { key: 'child', label: 'Child', type: 'select', buttons: true, options: ({ store }) => kidsOf(store), default: ({ store }) => kidsOf(store).find((x) => x.value === store.byKey('People', 'p-newt')?.ID)?.value ?? kidsOf(store)[0]?.value ?? null },
  { key: 'subject', label: 'Subject', type: 'select', options: SUBJECTS.map(([n]) => n), default: 'Math' },
  { key: 'minutes', label: 'Minutes', type: 'number', optional: true, placeholder: '45' },
  { key: 'what', label: 'What you did', type: 'text', optional: true, placeholder: 'Fractions with a recipe' },
  { key: 'day', label: 'Day', type: 'date', default: ({ today }) => today },
  { key: 'from', label: 'Count from', type: 'date', default: ({ today }) => schoolStart(today) },
];
export function homeschool(v, { store: s, today }) {
  const st = homeState(s); const where = st ? placeName(st) ?? 'your state' : 'your state'; const rules = s.all('SchoolRules').filter((r) => /^Homeschool/.test(r.RuleTopic) && r.PlaceKey === st);
  const ruleLines = rules.map((r) => ({ label: `${where}: ${r.Name}`, value: r.LimitNumber ? `${num(r.LimitNumber)} ${r.LimitUnit.toLowerCase()}` : '', note: `${r.WhatItSays} ${checked(r)}.` })); const links = [...new Map(rules.filter((r) => r.SourceURL).map((r) => [r.SourceURL, { label: `The law: ${r.LawCited ?? r.Name}`, url: r.SourceURL }])).values()];
  const noRule = rules.length ? [] : [{ label: `The rules in ${where}`, value: 'Not here yet', note: 'Every state differs on notice, days, hours and subjects. Ask your state education department before you count on anything.' }];
  if (!v.child) return { headline: 'Add your child first', lines: [...ruleLines, ...noRule], links, steps: ['Add the child under Children, and pick Homeschool as the kind of school.', 'Then log each day here: a subject, the minutes and what you did.'] };
  const who = nameOf(s, v.child); const from = v.from || schoolStart(today); const code = SUBJECTS.find(([n]) => n === v.subject)?.[1]; const subj = code ? s.all('Subjects').find((x) => x.Code === code) : null;
  const kindOf = (x) => { const c = s.get('Subjects', x.SubjectID)?.Code; if (c) return SUBJECTS.find(([, k]) => k?.slice(0, 2) === c.slice(0, 2))?.[0] ?? s.title('Subjects', s.get('Subjects', x.SubjectID)); if (x.Method === 'Math facts') return 'Math'; const said = SUBJECTS.find(([n]) => x.WhatILearned === n || x.WhatILearned?.startsWith(`${n}: `)); if (said) return said[0]; const pc = s.get('PersonCourses', x.PersonCourseID); return pc ? s.title('Courses', s.get('Courses', pc.CourseID)) : 'No subject yet'; };
  const l = s.where('StudySessions', (x) => x.PersonID === v.child && x.Minutes > 0 && asDay(x.StartedAt) >= from && asDay(x.StartedAt) <= today).sort(by((x) => x.StartedAt)); const mins = sum(l, (x) => x.Minutes); const days = new Set(l.map((x) => asDay(x.StartedAt))).size; const hrs = (m) => m < 60 ? many(m, 'minute') : `${num(m / 60)} ${num(m / 60) === '1' ? 'hour' : 'hours'}`;
  const groups = {}; for (const x of l) (groups[kindOf(x)] ??= []).push(x);
  const lines = [{ label: 'Days with learning', value: num(days), note: `Since ${nice(from, { short: true })}` }, { label: 'Hours in all', value: hrs(mins) }, ...Object.entries(groups).sort((a, b) => sum(b[1], (x) => x.Minutes) - sum(a[1], (x) => x.Minutes)).map(([k, x]) => ({ label: k, value: hrs(sum(x, (y) => y.Minutes)), note: many(x.length, 'session') })), ...ruleLines, ...noRule];
  const ok = isNum(v.minutes) && v.minutes > 0 && v.minutes <= 1440 && v.day;
  return { headline: l.length ? `${who}: ${many(days, 'day')} and ${hrs(mins)} logged` : `Nothing logged for ${who} yet`, lines, links, warn: isNum(v.minutes) && !ok ? 'Minutes should be between 1 and 1,440.' : undefined, steps: l.length ? undefined : ['Pick a subject, type the minutes and save. One line a day is enough.'],
    text: l.length ? `Homeschool record: ${who}\nFrom ${nice(from)} to ${nice(today)}\n\n${l.map((x) => `${sh(asDay(x.StartedAt))}: ${kindOf(x)}, ${x.Minutes} minutes${x.WhatILearned ? `. ${x.WhatILearned}` : ''}`).join('\n')}\n\nTotal: ${many(days, 'day')}, ${hrs(mins)}` : undefined,
    save: ok ? { label: `Log ${num(v.minutes)} minutes of ${v.subject.toLowerCase()}`, rows: [{ table: 'StudySessions', set: { PersonID: v.child, StartedAt: fromDay(v.day), Minutes: Math.round(v.minutes), SubjectID: subj?.ID ?? null, WhatILearned: (subj ? v.what : [v.subject, v.what].filter(Boolean).join(': ')) || null, TimerStyle: 'Typed in later', PlaceKind: 'Home' } }] } : undefined };
}
