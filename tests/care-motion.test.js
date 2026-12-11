import test from 'node:test';
import assert from 'node:assert/strict';
import { CARE_MS, careDuration, careFrame, markCare, restIdleFrame } from '../src/care-motion.js';

test('every care action has a motion window and unknown actions have none', () => {
  assert.deepEqual(Object.keys(CARE_MS).sort(), ['pet', 'rest', 'walk', 'water']);
  for (const [action, ms] of Object.entries(CARE_MS)) {
    assert.equal(careDuration(action), ms);
    assert.ok(ms >= 2000 && ms <= 4000, action + ' lasts a visible moment');
  }
  assert.equal(careDuration(''), 0);
  assert.equal(careDuration('nope'), 0);
  assert.equal(careDuration('restIdle'), CARE_MS.rest);
});

test('a care frame is still before it starts and after it ends', () => {
  for (const action of Object.keys(CARE_MS)) {
    assert.equal(careFrame(action, -1).active, false);
    assert.equal(careFrame(action, CARE_MS[action]).active, false);
    assert.equal(careFrame(action, CARE_MS[action] + 500).active, false);
    assert.equal(careFrame(action, NaN).active, false);
  }
  assert.equal(careFrame('', 100).active, false);
});

test('rest lies down with breathing and rising Zzz bubbles', () => {
  const early = careFrame('rest', 100);
  const later = careFrame('rest', 1400);
  assert.equal(early.active, true);
  assert.equal(early.action, 'rest');
  assert.ok(early.zzz.length >= 1, 'first Z appears right away');
  assert.ok(early.squash < 1 && later.squash < 1, 'breathing squashes the body');
  assert.notEqual(early.squash, later.squash);
  const zzs = careFrame('rest', 2400).zzz;
  assert.ok(zzs.every((z) => z.opacity > 0 && z.opacity <= 1));
  assert.ok(zzs.every((z) => z.y < 110), 'Zzz float above the sleeping pet');
  assert.equal(restIdleFrame(100).active, true, 'the resting pet keeps animating all day');
});

test('water puts a bowl down and drops fall from the muzzle', () => {
  const frame = careFrame('water', 400);
  assert.equal(frame.bowl, true);
  assert.ok(frame.dy > 0, 'the pet dips toward the bowl');
  assert.ok(frame.drops.length >= 1);
  assert.ok(frame.drops.every((d) => d.x < 96), 'drops fall left of center, toward the bowl');
  const quiet = careFrame('water', 1500);
  assert.equal(quiet.bowl, true, 'the bowl stays through the animation');
});

test('walk paces left and right with footprints and flips direction', () => {
  const right = careFrame('walk', 600);
  const left = careFrame('walk', 1800);
  assert.equal(right.action, 'walk');
  assert.ok(Math.abs(right.dx) > 4 && Math.abs(left.dx) > 4, 'the pet moves off center');
  assert.notEqual(Math.sign(right.dx), Math.sign(left.dx), 'it walks both ways');
  assert.equal(right.flip !== left.flip, true, 'it turns around');
  assert.ok(right.prints.length >= 1 || left.prints.length >= 1, 'footprints appear');
  assert.ok(right.prints.every((p) => p.y >= 120 && p.opacity <= 1));
});

test('petting wiggles the pet and lifts hearts', () => {
  const frame = careFrame('pet', 700);
  assert.equal(frame.action, 'pet');
  assert.notEqual(frame.tilt, 0);
  assert.ok(frame.hearts.length >= 1);
  assert.ok(frame.hearts.every((h) => h.x > 60 && h.x < 132), 'hearts stay beside the pet');
  const tips = new Set();
  for (let t = 200; t < 1200; t += 100) tips.add(careFrame('pet', t).tilt.toFixed(3));
  assert.ok(tips.size >= 3, 'the wiggle alternates');
});

test('reduced motion keeps the pose but drops the moving particles', () => {
  const rest = careFrame('rest', 400, true);
  assert.equal(rest.active, true);
  assert.equal(rest.squash, 1);
  assert.equal(rest.zzz.length, 1, 'one static Z marks the sleeping pet');
  const water = careFrame('water', 400, true);
  assert.equal(water.bowl, true);
  assert.equal(water.drops.length, 0);
  assert.equal(water.dy, 0);
  const walk = careFrame('walk', 400, true);
  assert.equal(walk.dx, 0);
  assert.equal(walk.prints.length, 0);
});

test('markCare starts a new window for a new care serial and keeps the old one otherwise', () => {
  const first = markCare({ serial: null, action: '', since: null, until: null }, 1, 'rest', 1000);
  assert.deepEqual(first, { serial: 1, action: 'rest', since: 1000, until: 1000 + CARE_MS.rest });
  assert.equal(markCare(first, 1, 'rest', 5000), first, 'same serial keeps the running clock');
  const next = markCare(first, 2, 'walk', 6000);
  assert.equal(next.action, 'walk');
  assert.equal(next.since, 6000);
  const ignored = markCare(first, 3, 'unknown', 7000);
  assert.equal(ignored.action, '');
  assert.equal(ignored.since, null);
});
