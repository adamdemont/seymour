// Courses (Education; modules redesign, December 15; on the records screen December 16, from
// commons 1.24.0 and Adam's education workbook): the courses you take, plan or finished, each
// with where it's offered, its field of study (CIP, app/subjects.js), level, hours, cost, how far
// along you are and what's next; certification exams you've scheduled or sat, with scores; and
// Find, a search on the big learning sites (app/learning-sites.js), opened in a new tab.

import { useEffect, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import { orgKey, courseKey } from '@db/v2/store-career.js';
import { RecordsScreen, createdKey } from '../RecordsScreen.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { when } from '../partial-dates.js';
import { loadSubjects, findSubjects, subjectWords } from '../subjects.js';
import { subjectRow, subjectField } from './schools.jsx';
import { LEARNING_SITES, learnSearch } from '../learning-sites.js';
import { findBooks } from '../open-library.js';
import { workKey, workChanges, creditChanges, names } from './works.js';

/**
 * An ISBN as printed (with or without dashes), as its 13 digits: an ISBN-10 (which may end in X)
 * becomes the ISBN-13 printed beside it (978, its first nine digits, and a new check digit).
 * @param {unknown} x
 */
export const isbnOf = (x) => {
  const d = String(x ?? '').toUpperCase().replace(/[^0-9X]/g, '');
  if (/^97[89]\d{10}$/.test(d)) return d;
  if (!/^\d{9}[\dX]$/.test(d)) return null;
  const body = `978${d.slice(0, 9)}`;
  const sum = [...body].reduce((n, c, i) => n + Number(c) * (i % 2 ? 3 : 1), 0);
  return `${body}${(10 - (sum % 10)) % 10}`;
};
/** Days from today to a date, where you are. @param {string} d */
const daysUntil = (d) => { const [y, m, x] = d.split('-').map(Number); const n = new Date(); return Math.round((new Date(y, m - 1, x).getTime() - new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime()) / 86_400_000); };
/** Dollars and cents. @param {number} n */
const money = (n) => n.toLocaleString(undefined, { style: 'currency', currency: 'USD' });

/** @typedef {import('@db/v2/store.js').Change} Change */

const https = (/** @type {unknown} */ u) => (u && !/^https?:\/\//i.test(String(u)) ? `https://${String(u).trim()}` : u ? String(u).replace(/^http:/i, 'https:') : null);
const clean = (/** @type {unknown} */ s, n = 200) => String(s ?? '').trim().replace(/\s+/g, ' ').slice(0, n);
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const suggest = (/** @type {string} */ s) => findSubjects(s).map((x) => ({ value: subjectWords(x), label: x.family }));
const num = (/** @type {number} */ n) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));
const DAY = 86_400_000;
/** Days from today to a moment's day, by the calendar here: tomorrow at 9 AM is 1. @param {number} at */
const calendarDays = (at) => Math.round((new Date(at).setHours(12, 0, 0, 0) - new Date().setHours(12, 0, 0, 0)) / DAY);

/** An exam's key: by its code where it has one (AZ-900), else by who runs it and its name. @param {string} org @param {string} name @param {string} code */
export const examKey = (org, name, code) => (code ? createdKey('exam', code) : `exam:${orgKey(org).slice(4)}:${createdKey('x', name).slice(2)}`);

/**
 * The organization a course's or an exam's form names, made if it's new.
 * @param {string} provider @param {{ key: string }[]} orgs @param {number} at @returns {Change[]}
 */
const orgChange = (provider, orgs, at) => (orgs.some((p) => p.key === orgKey(provider)) ? [] : [{ o: 'put', t: 'Organizations', k: orgKey(provider), v: { Name: provider, TrashedAt: null, CreatedAt: at } }]);

/** Loads the subject list while Courses is open, so the form can find fields of study. */
function Subjects() {
  useEffect(() => { loadSubjects(); }, []);
  return null;
}

/** Courses' stats: in progress, finished this year, and hours of finished courses. @param {any[]} rows */
const courseStats = (rows) => {
  const year = String(new Date().getFullYear());
  const done = rows.filter((r) => r.Status === 'Completed');
  const hours = done.reduce((n, r) => n + (r.Hours ?? 0), 0);
  return [
    { label: t('frame.courses.stat.now'), value: rows.filter((r) => r.Status === 'In Progress').length },
    { label: t('frame.courses.stat.year', { year }), value: done.filter((r) => String(r.CompletedDate ?? '').startsWith(year)).length, note: t('frame.courses.stat.allTime', { n: done.length }) },
    { label: t('frame.courses.stat.hours'), value: num(hours) },
  ];
};

/** @type {import('../RecordsScreen.jsx').RecordModule} */
export const COURSES = {
  id: 'courses', about: 'learning', group: 'education', icon: 'courses',
  picks: ['career.orgs', 'education.subjects', 'education.courseNames', 'education.examNames', 'resume.certNames'],
  intro: () => <Subjects />,
  sub: (all) => (all.courses.length || all.exams.length ? t('frame.courses.subN', { now: all.courses.filter((r) => r.Status === 'In Progress').length, done: all.courses.filter((r) => r.Status === 'Completed').length }) : t('frame.courses.sub')),
  tabs: [
    {
      id: 'courses', table: 'PersonCourses', query: 'education.courses', icon: 'book-open',
      fields: [
        { col: 'CourseName', virtual: { type: 'text', max: 200, required: true }, wide: true, aka: ['Course', 'Course Name', 'Name', 'Title'] },
        { col: 'Provider', pick: 'career.orgs', virtual: { type: 'text', max: 200, required: true }, hint: true, aka: ['Platform', 'Platform Name', 'School', 'Offered By', 'Provider'] },
        { col: 'Status', words: true },
        { col: 'ProgressPercent', show: (v) => v.Status === 'In Progress', aka: ['Progress', 'Percent', 'Done'] },
        { col: 'NextStep', show: (v) => v.Status === 'In Progress', hint: true, aka: ['Next', 'Next Step'] },
        { col: 'Subject', pick: 'education.subjects', virtual: { type: 'text', max: 200 }, suggest, hint: true, table: false, aka: ['Subject', 'Field of Study', 'Category', 'Topic'] },
        { col: 'Level', virtual: { type: 'choice', options: ['Beginner', 'Intermediate', 'Advanced'] }, words: true, table: false },
        { col: 'Hours', virtual: { type: 'number', min: 0, max: 10000 }, table: false, aka: ['Duration', 'Hours', 'Duration Hours'] },
        { col: 'Cost', virtual: { type: 'money' }, hint: true, table: false, aka: ['Price'] },
        { col: 'CourseURL', virtual: { type: 'url' }, loose: true, wide: true, table: false, aka: ['Course URL', 'URL', 'Link', 'Website URL'] },
        { col: 'StartDate', aka: ['Start Date', 'Started'] },
        { col: 'CompletedDate', show: (v) => v.Status === 'Completed', aka: ['Completed', 'Finished', 'Completion Date'] },
        { col: 'CertificateURL', show: (v) => v.Status === 'Completed', loose: true, wide: true, table: false, aka: ['Certificate', 'Certificate URL'] },
      ],
      defaults: () => ({ Status: 'Planned' }),
      toForm: (row) => ({ CourseName: row.CourseName, Provider: row.Provider, Subject: subjectField(row.Subject, row.SubjectKey), Level: row.Level, Hours: row.Hours, Cost: row.Cost, CourseURL: row.CourseURL }),
      before: (v, row) => {
        const name = clean(v.CourseName ?? row?.CourseName), provider = clean(v.Provider ?? row?.Provider);
        const started = v.Status === 'In Progress' || v.Status === 'Completed';
        return {
          ...v, CourseID: name && provider ? courseKey(orgKey(provider), name) : v.CourseID,
          StartDate: v.StartDate || (started && !row?.StartDate ? today() : v.StartDate),
          CompletedDate: v.Status === 'Completed' ? v.CompletedDate || today() : null,
          ProgressPercent: v.Status === 'Completed' ? 100 : v.Status === 'Planned' ? null : v.ProgressPercent,
          CertificateURL: v.Status === 'Completed' ? https(v.CertificateURL) : null,
        };
      },
      first: (v, row, picks) => {
        const name = clean(v.CourseName ?? row?.CourseName), provider = clean(v.Provider ?? row?.Provider);
        if (!name || !provider) return [];
        const at = Date.now(), ck = courseKey(orgKey(provider), name), subject = subjectRow(v.Subject);
        /** @type {Change[]} */ const out = [...orgChange(provider, picks['career.orgs'] ?? [], at)];
        if (subject && !(picks['education.subjects'] ?? []).some((p) => p.key === subject.key)) out.push({ o: 'put', t: 'Subjects', k: subject.key, v: { ...subject.values, TrashedAt: null, CreatedAt: at } });
        const cost = v.Cost === '' || v.Cost == null ? null : Number(v.Cost);
        const details = { SubjectID: subject?.key ?? null, Level: v.Level || null, DurationHours: v.Hours === '' || v.Hours == null ? null : Math.round(Number(v.Hours) * 10) / 10,
          Cost: cost, CurrencyCode: cost == null ? null : 'USD', CourseURL: https(v.CourseURL) };
        if ((picks['education.courseNames'] ?? []).some((p) => p.key === ck)) out.push({ o: 'set', t: 'Courses', k: ck, v: details });
        else out.push({ o: 'put', t: 'Courses', k: ck, v: { OrganizationID: orgKey(provider), Name: name, ...details, TrashedAt: null, CreatedAt: at } });
        return out;
      },
      title: (r, typed) => r.CourseName ?? typed?.CourseName ?? '',
      chips: [
        { id: 'now', test: (r) => r.Status === 'In Progress' }, { id: 'planned', test: (r) => r.Status === 'Planned' },
        { id: 'done', test: (r) => r.Status === 'Completed' }, { id: 'all', test: () => true },
      ],
      badges: (r) => [r.Status === 'Dropped' && { text: t('frame.courses.o.Status.Dropped'), tone: 'bad' }, r.Status === 'Completed' && { text: t('frame.courses.o.Status.Completed'), tone: 'ok' }],
      meter: (r) => (r.Status === 'In Progress' ? { value: r.ProgressPercent ?? 0, max: 100, label: t('frame.courses.percentDone', { n: r.ProgressPercent ?? 0 }) } : null),
      meta: (r) => [r.Provider, r.Subject, r.Level && t(`frame.courses.o.Level.${r.Level}`), r.Hours != null && t('frame.courses.hours', { n: r.Hours }),
        r.Cost != null && (r.Cost === 0 ? t('frame.courses.free') : new Intl.NumberFormat(getFormatLocale(), { style: 'currency', currency: 'USD', maximumFractionDigits: Number.isInteger(r.Cost) ? 0 : 2 }).format(r.Cost)),
        r.Status === 'Completed' && r.CompletedDate ? t('frame.courses.finished', { date: when(r.CompletedDate) }) : r.StartDate && r.Status !== 'Planned' ? t('frame.courses.started', { date: when(r.StartDate) }) : null],
      text: (r) => (r.Status === 'In Progress' && r.NextStep ? t('frame.courses.nextIs', { next: r.NextStep }) : null),
      stats: (rows) => courseStats(rows),
      actions: [
        { id: 'start', icon: 'play', label: 'frame.courses.act.start', primary: true, when: (r) => r.Status === 'Planned',
          run: (r) => [{ o: 'set', t: 'PersonCourses', k: r.key, v: { Status: 'In Progress', StartDate: r.StartDate ?? today(), ProgressPercent: r.ProgressPercent ?? 0 } }],
          said: (r) => t('frame.courses.moved.In Progress', { name: r.CourseName }),
          undo: (r) => [{ o: 'set', t: 'PersonCourses', k: r.key, v: { Status: r.Status, StartDate: r.StartDate, ProgressPercent: r.ProgressPercent } }] },
        { id: 'more', icon: 'up', label: 'frame.courses.act.more', when: (r) => r.Status === 'In Progress' && (r.ProgressPercent ?? 0) < 90,
          run: (r) => [{ o: 'set', t: 'PersonCourses', k: r.key, v: { ProgressPercent: Math.min(100, Math.floor((r.ProgressPercent ?? 0) / 10) * 10 + 10) } }],
          said: (r) => t('frame.courses.movedTo', { name: r.CourseName, n: Math.min(100, Math.floor((r.ProgressPercent ?? 0) / 10) * 10 + 10) }),
          undo: (r) => [{ o: 'set', t: 'PersonCourses', k: r.key, v: { ProgressPercent: r.ProgressPercent } }] },
        { id: 'finish', icon: 'done', label: 'frame.courses.act.finish', when: (r) => r.Status === 'In Progress',
          run: (r) => [{ o: 'set', t: 'PersonCourses', k: r.key, v: { Status: 'Completed', CompletedDate: today(), ProgressPercent: 100 } }],
          said: (r) => t('frame.courses.moved.Completed', { name: r.CourseName }),
          undo: (r) => [{ o: 'set', t: 'PersonCourses', k: r.key, v: { Status: r.Status, CompletedDate: r.CompletedDate, ProgressPercent: r.ProgressPercent } }] },
        { id: 'exam', icon: 'calendar', label: 'frame.courses.act.exam', when: (r) => r.Status !== 'Dropped', open: (r) => ({ tab: 'exams', values: { Provider: r.Provider, Status: 'Scheduled' } }) },
      ],
      links: (r) => [r.CourseURL && { href: r.CourseURL, text: t('frame.courses.open') }, r.CertificateURL && { href: r.CertificateURL, text: t('frame.courses.certificate') }],
    },
    {
      id: 'exams', table: 'PersonExams', query: 'education.exams', icon: 'file-check',
      fields: [
        { col: 'ExamName', virtual: { type: 'text', max: 200, required: true }, wide: true, aka: ['Exam', 'Exam Name', 'Name', 'Test'] },
        { col: 'ExamCode', virtual: { type: 'text', max: 40 }, hint: true, aka: ['Code', 'Exam Code'] },
        { col: 'Provider', pick: 'career.orgs', virtual: { type: 'text', max: 200, required: true }, hint: true, aka: ['Vendor', 'Vendor Name', 'Certifying Authority', 'Provider', 'Runs It'] },
        { col: 'LeadsTo', pick: 'resume.certNames', virtual: { type: 'ref', ref: 'Certifications' }, optional: true, hint: true, table: false, aka: ['Certification'] },
        { col: 'Status', words: true },
        { col: 'ScheduledAt', aka: ['Date', 'Scheduled', 'Exam Date'] },
        { col: 'Score', show: (v) => v.Status === 'Passed' || v.Status === 'Failed' },
        { col: 'PassingScore', virtual: { type: 'number', min: 0, max: 100000 }, table: false, aka: ['Passing Score', 'Pass Mark'] },
        { col: 'MaxScore', virtual: { type: 'number', min: 1, max: 100000 }, table: false, aka: ['Max Score', 'Out Of'] },
      ],
      defaults: () => ({ Status: 'Scheduled' }),
      toForm: (row) => ({ ExamName: row.ExamName, ExamCode: row.ExamCode, Provider: row.Provider, LeadsTo: row.LeadsTo, PassingScore: row.PassingScore, MaxScore: row.MaxScore }),
      before: (v, row) => {
        const name = clean(v.ExamName ?? row?.ExamName), provider = clean(v.Provider ?? row?.Provider), code = clean(v.ExamCode ?? row?.ExamCode, 40);
        const pass = v.PassingScore === '' || v.PassingScore == null ? null : Number(v.PassingScore);
        const score = v.Score === '' || v.Score == null ? null : Number(v.Score);
        // A score at or above the passing score is a pass; below it, not.
        const status = (v.Status === 'Passed' || v.Status === 'Failed') && score != null && pass != null ? (score >= pass ? 'Passed' : 'Failed') : v.Status;
        return { ...v, ExamID: name && provider ? examKey(provider, name, code) : v.ExamID, Status: status, Score: status === 'Passed' || status === 'Failed' ? score : null };
      },
      first: (v, row, picks) => {
        const name = clean(v.ExamName ?? row?.ExamName), provider = clean(v.Provider ?? row?.Provider), code = clean(v.ExamCode ?? row?.ExamCode, 40);
        if (!name || !provider) return [];
        const at = Date.now(), ek = examKey(provider, name, code);
        const n = (/** @type {unknown} */ x) => (x === '' || x == null ? null : Number(x));
        const details = { Code: code || null, CertificationID: v.LeadsTo || null, PassingScore: n(v.PassingScore), MaxScore: n(v.MaxScore) };
        /** @type {Change[]} */ const out = [...orgChange(provider, picks['career.orgs'] ?? [], at)];
        if ((picks['education.examNames'] ?? []).some((p) => p.key === ek)) out.push({ o: 'set', t: 'Exams', k: ek, v: details });
        else out.push({ o: 'put', t: 'Exams', k: ek, v: { OrganizationID: orgKey(provider), Name: name, ...details, TrashedAt: null, CreatedAt: at } });
        return out;
      },
      title: (r, typed) => [r.ExamCode ?? typed?.ExamCode, r.ExamName ?? typed?.ExamName].filter(Boolean).join(': '),
      chips: [{ id: 'ahead', test: (r) => r.Status === 'Scheduled' }, { id: 'passed', test: (r) => r.Status === 'Passed' }, { id: 'all', test: () => true }],
      badges: (r) => {
        const days = r.Status === 'Scheduled' && r.ScheduledAt ? calendarDays(r.ScheduledAt) : null;
        return [
          days != null && days >= 0 && 30 >= days && { text: days === 0 ? t('frame.courses.today') : t('frame.courses.inDays', { n: days }), tone: 7 >= days ? 'warn' : 'going' },
          r.Status === 'Passed' && { text: t('frame.courses.o.Status.Passed'), tone: 'ok' },
          r.Status === 'Failed' && { text: t('frame.courses.o.Status.Failed'), tone: 'bad' },
          r.Status === 'Cancelled' && { text: t('frame.courses.o.Status.Cancelled') }, // (its API's spelling)
        ];
      },
      tone: (r) => (r.Status === 'Scheduled' && r.ScheduledAt && r.ScheduledAt < Date.now() ? 'warn' : null),
      meta: (r) => [r.Provider, r.CertName && t('frame.courses.leadsTo', { cert: r.CertName }),
        r.ScheduledAt && new Date(r.ScheduledAt).toLocaleString(getFormatLocale(), { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }),
        r.Score != null && (r.PassingScore != null ? t('frame.courses.scoreOf', { score: num(r.Score), pass: num(r.PassingScore) }) : t('frame.courses.score', { score: num(r.Score) }))],
      text: (r) => (r.Status === 'Scheduled' && r.ScheduledAt && r.ScheduledAt < Date.now() ? t('frame.courses.howDidItGo') : null),
      actions: [
        { id: 'passed', icon: 'done', label: 'frame.courses.act.passed', primary: true, when: (r) => r.Status === 'Scheduled', open: (r) => ({ tab: 'exams', row: r.key, values: { Status: 'Passed' } }) },
        { id: 'retake', icon: 'repeat', label: 'frame.courses.act.retake', when: (r) => r.Status === 'Failed', open: (r) => ({ tab: 'exams', values: { ExamName: r.ExamName, ExamCode: r.ExamCode, Provider: r.Provider, LeadsTo: r.LeadsTo, Status: 'Scheduled' } }) },
      ],
    },
    {
      // Textbooks (Round 2): a course's books, looked up by ISBN or title on Open Library, with free
      // places to borrow or compare prices (links only; nothing is sent until you open one).
      id: 'textbooks', table: 'CourseBooks', query: 'education.textbooks', icon: 'book-open',
      fields: [
        { col: 'CourseID', pick: 'education.courseNames', addOnly: true, hint: true, aka: ['Course', 'Class'] },
        { col: 'ISBN13', hint: true, aka: ['ISBN', 'ISBN-13', 'ISBN13'] },
        { col: 'Title', virtual: { type: 'text', max: 300, required: true }, wide: true, aka: ['Book', 'Textbook'] },
        { col: 'Author', virtual: { type: 'text', max: 300 }, hint: true, table: false, aka: ['Authors'] },
        { col: 'Requirement', words: true },
        { col: 'HaveStatus', words: true, aka: ['Status'] },
        { col: 'Price', hint: true, show: (v) => v.HaveStatus !== 'Need' },
        { col: 'ReturnBy', show: (v) => v.HaveStatus === 'Rented', aka: ['Return By', 'Due Back'] },
        { col: 'Notes', table: false },
      ],
      lookup: {
        after: 'Title', words: 'frame.courses.lookupBook', credit: 'frame.courses.lookupBookCredit',
        query: (v) => { const isbn = isbnOf(v.ISBN13); return isbn ? `isbn:${isbn}` : [v.Title, v.Author].filter(Boolean).join(' '); },
        find: findBooks,
      },
      defaults: () => ({ Requirement: 'Required', HaveStatus: 'Need' }),
      toForm: (row) => ({ Title: row.Title, Author: row.Author }),
      keyOf: (v) => (v.CourseID && clean(v.Title) ? `${v.CourseID}>${workKey('book', v, `${clean(v.Title)} ${names(v.Author)[0] ?? ''}`)}` : null),
      before: (v, row) => ({
        ...v, ISBN13: isbnOf(v.ISBN13),
        WorkID: row?.WorkID ?? workKey('book', v, `${clean(v.Title)} ${names(v.Author)[0] ?? ''}`),
        ReturnBy: v.HaveStatus === 'Rented' ? v.ReturnBy ?? null : null,
      }),
      first: (v, row) => {
        const work = row?.WorkID ?? workKey('book', v, `${clean(v.Title)} ${names(v.Author)[0] ?? ''}`);
        return [
          ...workChanges(work, 'Book', { Name: clean(v.Title), ...(v._from ? { WebsiteURL: v._from.values.Link, ReleaseYear: v._from.values.Year ?? null } : {}) }),
          ...creditChanges(work, 'Author', names(v.Author), names(row?.Author)),
        ];
      },
      title: (r, typed) => r.Title ?? typed?.Title ?? '',
      badges: (r) => {
        const back = r.HaveStatus === 'Rented' && r.ReturnBy ? daysUntil(r.ReturnBy) : null;
        return [
          { text: t(`frame.courses.o.Requirement.${r.Requirement}`), tone: r.Requirement === 'Required' && r.HaveStatus === 'Need' ? /** @type {const} */ ('warn') : undefined },
          r.HaveStatus !== 'Need' && { text: t(`frame.courses.o.HaveStatus.${r.HaveStatus}`), tone: r.HaveStatus === 'Have' ? /** @type {const} */ ('ok') : undefined },
          back != null && 14 >= back && { text: back >= 0 ? t('frame.courses.returnIn', { n: back }) : t('frame.courses.returnLate'), tone: back >= 0 ? /** @type {const} */ ('warn') : /** @type {const} */ ('bad') },
        ];
      },
      meta: (r) => [r.CourseName, r.Author, r.ISBN13 ? t('frame.courses.isbn', { isbn: r.ISBN13 }) : null, r.Price != null ? money(r.Price) : null],
      text: (r) => r.Notes,
      links: (r) => (r.ISBN13 ? [
        { href: `https://openlibrary.org/isbn/${r.ISBN13}`, text: t('frame.courses.atOpenLibrary'), icon: 'book-open' },
        { href: `https://search.worldcat.org/search?q=bn%3A${r.ISBN13}`, text: t('frame.courses.atLibrary'), icon: 'building' },
        { href: `https://www.bookfinder.com/search/?isbn=${r.ISBN13}&mode=isbn&st=sr&ac=qr`, text: t('frame.courses.comparePrices'), icon: 'search' },
      ] : [r.Link && { href: r.Link, text: t('frame.courses.atOpenLibrary'), icon: 'book-open' }]),
      actions: [
        { id: 'got', icon: 'done', label: 'frame.courses.act.gotBook', primary: true, when: (r) => r.HaveStatus === 'Need' || r.HaveStatus === 'Ordered',
          open: (r) => ({ tab: 'textbooks', row: r.key, values: { HaveStatus: 'Have' } }) },
        { id: 'returned', icon: 'undo', label: 'frame.courses.act.returned', when: (r) => r.HaveStatus === 'Rented',
          run: (r) => [{ o: 'set', t: 'CourseBooks', k: r.key, v: { HaveStatus: 'Returned', ReturnBy: null } }],
          said: (r) => t('frame.courses.returnedSaid', { title: r.Title }),
          undo: (r) => [{ o: 'set', t: 'CourseBooks', k: r.key, v: { HaveStatus: 'Rented', ReturnBy: r.ReturnBy } }] },
      ],
      chips: [{ id: 'all', test: () => true }, { id: 'need', test: (r) => r.HaveStatus === 'Need' || r.HaveStatus === 'Ordered' }, { id: 'have', test: (r) => r.HaveStatus === 'Have' || r.HaveStatus === 'Rented' }],
      stats: (rows) => [
        { label: t('frame.courses.stat.toGet'), value: rows.filter((r) => r.HaveStatus === 'Need' && r.Requirement === 'Required').length, bad: rows.some((r) => r.HaveStatus === 'Need' && r.Requirement === 'Required' && r.CourseStatus === 'In Progress') },
        { label: t('frame.courses.stat.spent'), value: money(rows.reduce((n, r) => n + (r.Price ?? 0), 0)) },
      ],
    },
    {
      id: 'find', table: 'PersonCourses', query: 'education.courses', icon: 'search', fields: [], title: () => '',
      view: () => <FindCourses />, always: true, addTo: 'courses', count: () => /** @type {any} */ (undefined),
    },
  ],
};

export function CoursesScreen() {
  useWords('courses');
  return <RecordsScreen m={COURSES} />;
}

/** Find: what you'd like to learn, searched on each learning site in a new tab, free ones first. */
function FindCourses() {
  useWords('courses');
  const [q, setQ] = useState('');
  const groups = /** @type {const} */ (['free', 'audit', 'paid']);
  return (
    <form class="fr-setcard fr-jobs__filters" role="search" aria-labelledby="courses-find" onSubmit={(e) => e.preventDefault()}>
      <h2 class="fr-setcard__title" id="courses-find">{t('frame.courses.find.title')}</h2>
      <p class="fr-setrow__help">{t('frame.courses.find.help')}</p>
      <label class="fr-jobs__field">
        <span class="fr-jobs__label">{t('frame.courses.find.q')}</span>
        <input class="fr-input" type="search" value={q} placeholder={t('frame.courses.find.placeholder')} onInput={(e) => setQ(val(e))} />
      </label>
      {!q.trim() && <p class="fr-hint">{t('frame.courses.find.typeFirst')}</p>}
      {q.trim() && groups.map((g) => (
        <section key={g} aria-labelledby={`courses-find-${g}`}>
          <h3 class="fr-jobs__label" id={`courses-find-${g}`}>{t(`frame.courses.find.${g}`)}</h3>
          <ul class="fr-jobs__sites">
            {LEARNING_SITES.filter((s) => s.cost === g).map((s) => (
              <li key={s.id}><a class="fr-btn fr-btn--quiet" href={learnSearch(s, q)} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"><Icon name="ext" />{s.name}</a></li>
            ))}
          </ul>
        </section>
      ))}
    </form>
  );
}
