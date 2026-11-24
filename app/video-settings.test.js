import { test } from 'node:test';
import assert from 'node:assert/strict';
import { speedFor, watchedFraction, playsOn, captionParams, previewsOn, framesOf } from './video-settings.js';

const cellular = { type: 'cellular' };
const wifi = { type: 'wifi' };

test('a video\'s speed: its own, else Playback\'s, as YouTube\'s player allows', () => {
  assert.equal(speedFor(0, 1.5), 1.5);
  assert.equal(speedFor(1.25, 2), 1.25);
  assert.equal(speedFor(0, 3), 2, 'YouTube stops at 2×');
  assert.equal(speedFor(0, 1.8), 1.75, 'to a quarter step');
  assert.equal(speedFor(undefined, undefined), 1);
});

test('watched at a percentage, or only at the very end', () => {
  assert.equal(watchedFraction(90), 0.9);
  assert.equal(watchedFraction(80), 0.8);
  assert.equal(watchedFraction(100), Infinity);
  assert.equal(watchedFraction(undefined), 0.9);
});

test('the next in Up next plays: Videos\' own choice, else Playback\'s; never on mobile data with the data saver', () => {
  assert.equal(playsOn({ autoplay: 'playback', playbackContinue: true, connection: wifi }), true);
  assert.equal(playsOn({ autoplay: 'playback', playbackContinue: false, connection: wifi }), false);
  assert.equal(playsOn({ autoplay: 'on', playbackContinue: false, connection: null }), true);
  assert.equal(playsOn({ autoplay: 'off', playbackContinue: true, connection: null }), false);
  assert.equal(playsOn({ autoplay: 'on', connection: cellular }), false, 'the data saver, on by default');
  assert.equal(playsOn({ autoplay: 'on', dataSaver: false, connection: cellular }), true);
});

test('captions asked of the embed, in the language chosen or the browser\'s', () => {
  assert.equal(captionParams(false, 'fr'), '');
  assert.equal(captionParams(true, 'fr'), '&cc_load_policy=1&cc_lang_pref=fr&hl=fr');
  assert.equal(captionParams(true, 'auto', 'es-MX'), '&cc_load_policy=1&cc_lang_pref=es&hl=es');
});

test('frames as you point: a mouse, motion allowed, and not on mobile data with the data saver', () => {
  assert.equal(previewsOn({ hover: true, connection: wifi }), true);
  assert.equal(previewsOn({ hover: false, connection: wifi }), false, 'a touch screen');
  assert.equal(previewsOn({ hover: true, lessMotion: true }), false);
  assert.equal(previewsOn({ hover: true, previews: false }), false);
  assert.equal(previewsOn({ hover: true, connection: cellular }), false);
  assert.equal(previewsOn({ hover: true, dataSaver: false, connection: cellular }), true);
  assert.deepEqual(framesOf('abc'), ['https://i.ytimg.com/vi/abc/mq1.jpg', 'https://i.ytimg.com/vi/abc/mq2.jpg', 'https://i.ytimg.com/vi/abc/mq3.jpg']);
});
