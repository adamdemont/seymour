// The shared player's decisions (core/playback.js): where an episode starts (0.7.27,
// Start from the beginning, a podcast's skipped intro), when its place is first kept,
// the options the Playback settings give, chapters by time, and how times read.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setCatalog } from './catalog.js';
import en from '../app/catalog/en.js';
import { baseOptions, clampSpeed, startAt, shouldSave, pastEnd, chapterAt, clock, spoken, length, played } from './playback.js';
import { isAudio } from './media.js';

setCatalog('en-US', en);

test('0.7.27: an episode resumes where it stopped, unless it was nearly done or resuming is off', () => {
  assert.equal(startAt({ position: 761, duration: 3480 }), 761);
  assert.equal(startAt({ position: 761, duration: 3480 }, { from: 'start' }), 0);
  assert.equal(startAt({ position: 761, duration: 3480 }, { resume: false }), 0);
  assert.equal(startAt({ position: 3478, duration: 3480 }), 0, 'within the last seconds counts as finished');
  assert.equal(startAt({ position: null, duration: 3480 }, { skipStart: 30 }), 30, "a podcast's intro is skipped");
  assert.equal(startAt({ position: 10, duration: 3480 }, { skipStart: 30 }), 30);
  assert.equal(startAt({ position: 761 }, { from: 120 }), 120, 'a chapter or a transcript line');
});

test('0.7.27: a place is kept only after the setting\'s seconds of listening, or when it already had one', () => {
  assert.equal(shouldSave({ resume: true, listened: 14, threshold: 15, hadPosition: false }), false);
  assert.equal(shouldSave({ resume: true, listened: 15, threshold: 15, hadPosition: false }), true);
  assert.equal(shouldSave({ resume: true, listened: 2, threshold: 15, hadPosition: true }), true);
  assert.equal(shouldSave({ resume: true, listened: 0, threshold: 0, hadPosition: false }), true);
  assert.equal(shouldSave({ resume: false, listened: 99, threshold: 15, hadPosition: true }), false);
});

test('the Playback settings give the player its options', () => {
  const values = { playback_speed: 175, play_next: false };
  assert.deepEqual(baseOptions((k) => /** @type {any} */ (values)[k]), { speed: 175, skipStart: 0, skipEnd: 0, playNext: false, autoplay: false, size: 'large' });
  assert.equal(baseOptions(() => undefined).speed, 100);
  assert.equal(clampSpeed(20), 50);
  assert.equal(clampSpeed(400), 300);
});

test('the end a podcast keeps, chapters by time, and times on screen and to a screen reader', () => {
  assert.equal(pastEnd(3450, 3480, 30), true);
  assert.equal(pastEnd(3449, 3480, 30), false);
  assert.equal(pastEnd(3479, 3480, 0), false, 'no skipped end: the element says when it ends');
  const chapters = [{ start: 0, title: 'Intro' }, { start: 300, title: 'Pitchers' }, { start: 900, title: 'Roots' }];
  assert.deepEqual([-1, 0, 299, 300, 1200].map((s) => chapterAt(chapters, s)), [-1, 0, 0, 1, 2]);
  assert.equal(chapterAt([], 10), -1);
  assert.deepEqual([0, 65, 761, 3723].map(clock), ['0:00', '1:05', '12:41', '1:02:03']);
  assert.equal(spoken(761), '12 minutes 41 seconds');
  assert.equal(spoken(3723), '1 hour 2 minutes');
  assert.equal(spoken(1), '1 second');
  assert.equal(length(3480), '58 min');
  assert.equal(length(3723), '1 h 2 min');
  assert.equal(length(20), '1 min');
  assert.equal(played(761, 3480), 22);
  assert.equal(played(null, 3480), 0);
});

test('an enclosure is audio by its type, or by its file name when it has none', () => {
  assert.equal(isAudio({ url: 'https://x/a', type: 'audio/mpeg' }), true);
  assert.equal(isAudio({ url: 'https://x/a.mp3', type: 'video/mp4' }), false);
  assert.equal(isAudio({ url: 'https://x/a.m4a?t=1', type: null }), true);
  assert.equal(isAudio({ url: 'https://x/a.pdf' }), false);
  assert.equal(isAudio(null), false);
});
