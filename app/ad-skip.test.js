import { test } from 'node:test';
import assert from 'node:assert/strict';
import { jump, learn, landing, skipsOf, LEAST, RUN_MS } from './ad-skip.js';

const at = 1_000_000;

test('Skips pressed one after another are one stretch; a pause or a jump elsewhere ends it', () => {
  let r = jump(null, { key: 'e1', show: 's', from: 60, to: 90, at });
  assert.deepEqual([r.run?.from, r.run?.to, r.done], [60, 90, null]);
  r = jump(r.run, { key: 'e1', show: 's', from: 91, to: 121, at: at + 1500 }); // a second's play between presses
  assert.deepEqual([r.run?.from, r.run?.to], [60, 121]);
  r = jump(r.run, { key: 'e1', show: 's', from: 121, to: 116, at: at + 2500 }); // a little back: overshot
  assert.deepEqual([r.run?.from, r.run?.to], [60, 116]);
  const later = jump(r.run, { key: 'e1', show: 's', from: 400, to: 430, at: at + 2500 + RUN_MS });
  assert.deepEqual([later.done?.from, later.done?.to, later.run?.from], [60, 116, 400]);
  const back = jump(r.run, { key: 'e1', show: 's', from: 116, to: 30, at: at + 3000 });
  assert.equal(back.run, null, 'going back before it began drops it');
  assert.equal(jump(null, { key: 'e1', show: 's', from: 100, to: 50, at }).run, null, 'a jump back starts nothing');
});

test('The same stretch skipped in two episodes is offered, as the part both skipped', () => {
  const first = learn([], { from: 62, to: 151, ep: 'e1', at }, []);
  assert.equal(first.offer, null);
  assert.equal(first.kept.length, 1);
  const again = learn(first.kept, { from: 58, to: 144, ep: 'e2', at }, []);
  assert.deepEqual(again.offer, { from: 62, to: 144 });
  assert.equal(again.kept.length, 0, 'used up: two more are needed to offer it again');
  // Twice in one episode isn't twice.
  assert.equal(learn(first.kept, { from: 60, to: 150, ep: 'e1', at }, []).offer, null);
  // An intro skipped from its first seconds is offered from the start.
  const intro = learn([{ from: 2, to: 75, ep: 'e1', at }], { from: 0, to: 80, ep: 'e2', at }, []);
  assert.deepEqual(intro.offer, { from: 0, to: 75 });
  // Somewhere else in the episode isn't the same stretch; nor is one the show skips already; nor a short one.
  assert.equal(learn(first.kept, { from: 600, to: 690, ep: 'e2', at }, []).offer, null);
  assert.equal(learn(first.kept, { from: 58, to: 144, ep: 'e2', at }, [{ from: 60, to: 150 }]).offer, null);
  assert.equal(learn([], { from: 10, to: 10 + LEAST - 1, ep: 'e1', at }, []).kept.length, 0);
});

test('Playing into a stretch skips it; jumping into its middle, near the end, or one you went back to, does not', () => {
  const skips = [{ from: 60, to: 150 }];
  assert.deepEqual(landing(skips, 59.8, 60.1, 3600, null), skips[0]);
  assert.equal(landing(skips, 100, 100.2, 3600, null), null, 'you jumped into it');
  assert.equal(landing(skips, 40, 40.2, 3600, null), null);
  assert.equal(landing(skips, 59.8, 60.1, 3600, skips[0]), null, 'Undo went back to it');
  assert.equal(landing([{ from: 3500, to: 3599 }], 3499.9, 3500.1, 3600, null), null, 'the end is the outro setting\'s job');
  assert.deepEqual(landing([{ from: 0, to: 75 }], 0, 0.3, 0, null), { from: 0, to: 75 }, 'from the start, length not known yet');
  assert.deepEqual(skipsOf({ skips: [{ from: 0, to: 75 }, { from: 5 }, { from: 9, to: 3 }] }), [{ from: 0, to: 75 }]);
  assert.deepEqual(skipsOf({}), []);
});
