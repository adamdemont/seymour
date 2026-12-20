// Loop Habit Tracker's CSV export (core/loop-io.js), with synthetic habits in the shapes
// Loop's exporter writes (current and older versions).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readLoopFiles, loopCheck, loopFrequency } from './loop-io.js';

const HABITS = [
  'Position,Name,Type,Question,Description,FrequencyNumerator,FrequencyDenominator,Color,Unit,Target Type,Target Value,Archived?',
  '001,Stretch,YES_NO,Did you stretch today?,Ten minutes,1,1,#1976D2,,,,false',
  '002,Run,NUMERICAL,How far did you run?,,3,7,#388E3C,miles,AT_LEAST,2.0,false',
  '003,"Read, a chapter",YES_NO,,,1,7,#8E24AA,,,,true',
].join('\n');

test('a current export: habits, how often, and only the days you marked', () => {
  const found = readLoopFiles([
    { name: 'Habits.csv', text: HABITS },
    { name: '001 Stretch/Checkmarks.csv', text: 'Date,Value,Notes\n2026-12-03,YES_MANUAL,\n2026-12-02,YES_AUTO,\n2026-12-01,SKIP,sore\n2026-11-30,NO,\n' },
    { name: '001 Stretch/Scores.csv', text: 'Date,Score\n2026-12-03,0.5000\n' },
    { name: '002 Run/Checkmarks.csv', text: 'Date,Value,Notes\n2026-12-03,3200,"windy, cold"\n2026-12-02,0,\n2026-12-01,UNKNOWN,\n' },
    { name: '003 Read a chapter/Checkmarks.csv', text: 'Date,Value,Notes\n2026-11-01,YES_MANUAL,\n' },
    { name: 'Checkmarks.csv', text: 'Date,Stretch,Run,"Read, a chapter",\n2026-12-03,YES_MANUAL,3200,NO,\n' },
  ]);
  assert.ok(found);
  assert.deepEqual(found.habits.map((h) => h.name), ['Stretch', 'Run', 'Read, a chapter']);
  const [stretch, run, read] = found.habits;
  assert.deepEqual(stretch.checks, [
    { date: '2026-12-01', status: 'Skipped', amount: null, notes: 'sore' },
    { date: '2026-12-03', status: 'Done', amount: null, notes: '' },
  ]);
  assert.equal(stretch.question, 'Did you stretch today?');
  assert.equal(stretch.color, '#1976D2');
  assert.deepEqual(run.checks, [{ date: '2026-12-03', status: 'Done', amount: 3.2, notes: 'windy, cold' }]);
  assert.equal(run.numeric, true);
  assert.equal(run.unit, 'miles');
  assert.equal(run.target, 2);
  assert.deepEqual([run.num, run.den], [3, 7]);
  assert.equal(read.archived, true);
  assert.equal(read.checks.length, 1);
});

test('an older export: no header on the days, numbers for marks, NumRepetitions and Interval', () => {
  const found = readLoopFiles([
    { name: 'Loop Habits CSV 2018-01-01/Habits.csv', text: 'Position,Name,Description,NumRepetitions,Interval,Color\n001,Floss,,1,1,#D32F2F\n' },
    { name: 'Loop Habits CSV 2018-01-01/001 Floss/Checkmarks.csv', text: '2017-12-31,2\n2017-12-30,0\n2017-12-29,3\n' },
  ]);
  assert.ok(found);
  assert.deepEqual(found.habits[0].checks.map((c) => `${c.date} ${c.status}`), ['2017-12-29 Skipped', '2017-12-31 Done']);
});

test('the table at the top when the folders are missing, and files that are not Loop', () => {
  const found = readLoopFiles([
    { name: 'Habits.csv', text: HABITS },
    { name: 'Checkmarks.csv', text: 'Date,Stretch,Run,"Read, a chapter",\n2026-12-03,YES_MANUAL,1500,NO,\n2026-12-02,YES_AUTO,0,SKIP,\n' },
  ]);
  assert.ok(found);
  assert.deepEqual(found.habits.map((h) => h.checks.length), [1, 1, 1]);
  assert.equal(found.habits[1].checks[0].amount, 1.5);
  assert.equal(readLoopFiles([{ name: 'Habits.csv', text: 'Name,Streak\nRun,3\n' }]), null);
  assert.equal(readLoopFiles([{ name: 'tasks.csv', text: 'Title,Due\n' }]), null);
  assert.equal(loopCheck('12/03/2026', 'YES_MANUAL', false), null);
});

test('how often, in Seymour words', () => {
  assert.deepEqual(loopFrequency(1, 1), { frequency: 'Daily', times: null, custom: false });
  assert.deepEqual(loopFrequency(3, 7), { frequency: 'Weekly', times: 3, custom: false });
  assert.deepEqual(loopFrequency(2, 30), { frequency: 'Monthly', times: 2, custom: false });
  assert.deepEqual(loopFrequency(1, 14), { frequency: 'Custom', times: 1, custom: true });
});
