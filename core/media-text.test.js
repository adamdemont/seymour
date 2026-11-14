import test from 'node:test';
import assert from 'node:assert/strict';
import { seconds, parseChapters, parseTranscript, transcriptLines, readTranscript, atTime } from './media-text.js';

test('times read in every form a file uses', () => {
  assert.equal(seconds('01:02:03.500'), 3723.5);
  assert.equal(seconds('02:03,5'), 123.5);
  assert.equal(seconds('63.5'), 63.5);
  assert.ok(Number.isNaN(seconds('later')));
});

test('Podcasting 2.0 chapters, sorted, leaving out ones marked not for the table of contents', () => {
  const c = parseChapters(JSON.stringify({ version: '1.2.0', chapters: [{ startTime: 300, title: 'Questions' }, { startTime: 0, title: 'Intro', img: 'https://x/i.png' }, { startTime: 120, title: 'Ad', toc: false }] }));
  assert.deepEqual(c.map((x) => [x.at, x.title]), [[0, 'Intro'], [300, 'Questions']]);
  assert.equal(c[0].image, 'https://x/i.png');
  assert.deepEqual(parseChapters('not json'), []);
  assert.equal(atTime(c, 299), 0);
  assert.equal(atTime(c, 300), 1);
});

test('transcripts from WebVTT with voices, SRT with names, the index JSON in words, and plain text', () => {
  const vtt = 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\n<v Ana>Welcome to the show.\n\n00:00:04.500 --> 00:00:08.000\nSam: Thanks &amp; hello.';
  assert.deepEqual(parseTranscript(vtt, 'text/vtt'), [{ start: 1, end: 4, text: 'Welcome to the show.', speaker: 'Ana' }, { start: 4.5, end: 8, text: 'Thanks & hello.', speaker: 'Sam' }]);
  const srt = '1\n00:00:01,000 --> 00:00:02,500\nFirst line\n\n2\n00:01:00,000 --> 00:01:03,000\nSecond <i>line</i>';
  assert.deepEqual(parseTranscript(srt).map((c) => [c.start, c.text]), [[1, 'First line'], [60, 'Second line']]);
  const json = JSON.stringify({ segments: [{ startTime: 0, endTime: 0.4, body: 'Hello', speaker: 'Ana' }, { startTime: 0.4, endTime: 0.9, body: 'there.', speaker: 'Ana' }, { startTime: 1, endTime: 2, body: 'Hi', speaker: 'Sam' }] });
  assert.deepEqual(parseTranscript(json, 'application/json').map((c) => [c.start, c.speaker, c.text]), [[0, 'Ana', 'Hello there.'], [1, 'Sam', 'Hi']]);
  assert.deepEqual(parseTranscript('Just   words.', 'text/plain').map((c) => c.text), ['Just words.']);
  assert.deepEqual(parseTranscript('<html><body>x</body></html>', 'text/html'), []);
  const kept = transcriptLines(parseTranscript(vtt, 'text/vtt'));
  assert.equal(kept, '1|Ana|Welcome to the show.\n4.5|Sam|Thanks & hello.');
  assert.deepEqual(readTranscript(kept).map((c) => [c.start, c.speaker, c.text]), [[1, 'Ana', 'Welcome to the show.'], [4.5, 'Sam', 'Thanks & hello.']]);
});

test('a video description’s chapters, only when it lists them as YouTube reads them', async () => {
  const { descriptionChapters } = await import('./media-text.js');
  const text = 'A video about mirrors.\n\n0:00 Intro\n1:15 - Taking it out\n12:30 – The wash\n1:02:03 Putting it back\nThanks for watching';
  assert.deepEqual(descriptionChapters(text).map((c) => [c.at, c.title]), [[0, 'Intro'], [75, 'Taking it out'], [750, 'The wash'], [3723, 'Putting it back']]);
  assert.deepEqual(descriptionChapters('0:10 Late start\n1:00 Next\n2:00 Last'), [], 'the first must be at the start');
  assert.deepEqual(descriptionChapters('0:00 Only\n1:00 two'), [], 'at least three');
  assert.deepEqual(descriptionChapters('<p>0:00 Intro<br>0:30 Middle<br>1:00 End</p>').map((c) => c.title), ['Intro', 'Middle', 'End']);
});
