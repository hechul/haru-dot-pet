import test from 'node:test';
import assert from 'node:assert/strict';
import { REACTION_MS, markReaction, reactionFrame } from '../src/pet-reactions.js';

test('room reaction bounces, tilts and releases drifting stars within 1.2 s', () => {
  assert.equal(REACTION_MS, 1200);
  const first = reactionFrame(155);
  assert.equal(first.lift, 7);
  assert.notEqual(first.tilt, 0);
  assert.ok(first.stars.length >= 2);
  assert.ok(reactionFrame(450).stars[0].y < first.stars[0].y);
  assert.equal(reactionFrame(1100).lift, 0);
  assert.equal(reactionFrame(1199).active, true);
  assert.deepEqual(reactionFrame(1200), { active: false, lift: 0, tilt: 0, stars: [] });
});

test('reduced motion offers the same-duration static cue without drift, bounce, or tilt', () => {
  const early = reactionFrame(24, true);
  const late = reactionFrame(1100, true);
  assert.deepEqual(early, late);
  assert.deepEqual([early.active, early.lift, early.tilt], [true, 0, 0]);
  assert.equal(early.stars.length, 3);
  assert.equal(reactionFrame(1200, true).active, false);
});

test('unrelated scene updates do not restart a previous event; each new serial starts again', () => {
  const firstMount = { serial: 2, since: null };
  assert.strictEqual(markReaction(firstMount, 2, 300), firstMount);
  const newEvent = markReaction(firstMount, 3, 500);
  assert.deepEqual(newEvent, { serial: 3, since: 500 });
  assert.strictEqual(markReaction(newEvent, 3, 800), newEvent);
  assert.deepEqual(markReaction(newEvent, 4, 1000), { serial: 4, since: 1000 });
  assert.deepEqual(markReaction(newEvent, 0, 1000), { serial: 0, since: null });
});
