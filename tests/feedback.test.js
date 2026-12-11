import test from 'node:test';
import assert from 'node:assert/strict';
import { care, chooseRoute, fresh, saveEntry, shiftDay } from '../src/state.js';
import { feedbackFor, feedbackSnapshot, stackRewardChip, describeReward, REWARD_CHIP_MS } from '../src/feedback.js';

const date = '2026-12-11';
const take = (s, source, action) => {
  const before = feedbackSnapshot(s);
  const accepted = action(s);
  return [accepted, feedbackFor(before, s, source)];
};

test('care chip only reports granted rewards; same-day taps cannot pay or reset the display', () => {
  const s = fresh(date);
  const apply = (id) => (p) => care(p, id, date);
  const first = take(s, 'care', apply('water'));
  assert.equal(first[0], true);
  assert.equal(describeReward(first[1].delta, '별조각'), '+4 XP · 별조각 +2');
  const chip = stackRewardChip(null, first[1].delta, 0);
  assert.equal(chip.until, REWARD_CHIP_MS);
  const duplicate = take(s, 'care', apply('water'));
  assert.equal(duplicate[0], false);
  assert.deepEqual(duplicate[1].delta, { xp: 0, coins: 0 });
  assert.equal(stackRewardChip(chip, duplicate[1].delta, 110), chip);
  const second = take(s, 'care', apply('walk'));
  assert.equal(second[0], false);
  assert.equal(stackRewardChip(chip, second[1].delta, 400), chip);
  const next = take(s, 'care', (p) => care(p, 'rest', shiftDay(date, 1)));
  assert.deepEqual(stackRewardChip(chip, next[1].delta, chip.until),
    { xp: 4, coins: 2, until: chip.until + REWARD_CHIP_MS });
  assert.equal(s.runXp, 8);
  assert.equal(s.coins, 4);
});

test('newly opened growth owns the evolution modal; selecting a collected form does not', () => {
  const s = { ...fresh(date), runXp: 6 };
  const [, recorded] = take(s, 'journal', (p) => saveEntry(p, date, 'happy', '따뜻한 하루'));
  assert.deepEqual(recorded, { delta:{ xp:10, coins:3 }, milestone:{ kind:'evolve', form:'blob' } });
  const [, edit] = take(s, 'journal', (p) => saveEntry(p, date, 'happy', '조금 더 따뜻한 하루'));
  assert.deepEqual(edit, { delta:{ xp:0, coins:0 }, milestone:null });
  const [, equip] = take(s, 'appearance', (p) => { p.form = 'egg'; });
  assert.equal(equip.milestone, null);
  assert.deepEqual(s.unlocked, ['egg', 'blob']);
});

test('route choice shows the first friend even before a new stage was unlocked', () => {
  const s = { ...fresh(date), runXp:45, runStages:['blob'], form:'blob', unlocked:['egg','blob'] };
  const [, chose] = take(s, 'route', (p) => chooseRoute(p, 'dragon'));
  assert.deepEqual(chose.milestone, { kind:'friend', form:'dragon1', firstForm:'dragon1' });
  assert.equal(s.form, 'blob');
  const [, repeat] = take(s, 'route', (p) => chooseRoute(p, 'dog'));
  assert.equal(repeat.milestone, null);
});

test('a real later-stage unlock from care still shows the unlocked form', () => {
  const s = { ...fresh(date), runXp:98, runStages:['blob'], route:'fox', form:'egg', unlocked:['egg','blob'] };
  const [, got] = take(s, 'care', (p) => care(p, 'pet', date));
  assert.deepEqual(got.milestone, { kind:'evolve', form:'fox1' });
});
