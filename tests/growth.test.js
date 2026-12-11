import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTES, growthMilestones, growthProgress } from '../src/growth.js';
import { ITEMS } from '../src/shop-catalog.js';
import { buyItem, toggleItem } from '../src/economy.js';
import {
  actions, care, chooseRoute, DAILY_MAX_XP, forms, fresh, goal, restore, rewardAd, saveEntry, shiftDay,
} from '../src/state.js';

const adoption = '2026-12-09';
const thresholds = [180, 350, 600, 900];
function beforeChoice() {
  const s = fresh(adoption);
  s.xp = 100;
  s.form = 'blob';
  s.unlocked.push('blob');
  return s;
}

test('exactly five selectable routes, only at 100 XP, with no reselect or mood recommendation', () => {
  assert.deepEqual(ROUTES.map(({ id }) => id), ['cat', 'dog', 'rabbit', 'fox', 'dragon']);
  assert.equal(Object.keys(forms).length, 22);
  const s = beforeChoice();
  s.xp = 99;
  for (const { id } of ROUTES) assert.equal(chooseRoute(s, id), false);
  s.xp = 100;
  for (const bad of ['blob', 'rabbits', 'constructor', null, undefined, 1])
    assert.equal(chooseRoute(s, bad), false);
  for (const { id } of ROUTES) {
    const pet = beforeChoice();
    assert.ok(chooseRoute(pet, id));
    assert.equal(pet.form, 'blob');
    assert.equal(chooseRoute(pet, id), false);
    assert.ok(saveEntry(pet, adoption, 'angry', '잠깐 쉬어도 괜찮아.'));
    assert.equal(pet.route, id);
  }
});

for (const id of ['rabbit', 'fox', 'dragon']) {
  test(id + ' unlocks only its own stages at the same exact thresholds, with care alone', () => {
    const pet = beforeChoice();
    assert.ok(chooseRoute(pet, id));
    thresholds.forEach((xp, index) => {
      const stageId = id + (index + 1);
      assert.equal(forms[stageId].xp, xp);
      assert.equal(forms[stageId].route, id);
      assert.ok(forms[stageId].line);
      pet.xp = xp - 4;
      assert.ok(care(pet, 'water', shiftDay(adoption, index)));
      assert.equal(pet.xp, xp - 2);
      assert.ok(!pet.unlocked.includes(stageId));
      assert.ok(care(pet, 'rest', shiftDay(adoption, index)));
      assert.equal(pet.xp, xp);
      assert.equal(pet.form, stageId);
    });
    assert.ok(Object.values(pet.days).every((row) => row.memo === ''));
    assert.deepEqual(pet.unlocked, ['egg', 'blob', ...thresholds.map((_, i) => id + (i + 1))]);
    assert.deepEqual(growthProgress(pet, shiftDay(adoption, 5)), {
      remainingXp: 0, estimatedDays: null, minDays: 0, pace: null, paceLabel: '',
    });
    assert.deepEqual(restore(JSON.stringify(pet)), pet);
  });
}

test('care only can also open the egg and accumulate XP before route selection', () => {
  const pet = fresh(adoption);
  for (let day = 0; day < 13; day++) {
    for (const key of Object.keys(actions)) assert.ok(care(pet, key, shiftDay(adoption, day)));
    if (day === 3) assert.equal(pet.form, 'egg');
    if (day === 4) assert.equal(pet.form, 'blob');
  }
  assert.equal(pet.xp, 104);
  assert.equal(pet.route, null);
  assert.equal(growthProgress(pet, shiftDay(adoption, 13)).estimatedDays, null);
  assert.ok(chooseRoute(pet, 'rabbit'));
});

test('the next guide milestone tracks actual unlocked forms and the manual choice', () => {
  const pet = beforeChoice();
  let rows = growthMilestones(pet);
  assert.deepEqual(rows.map((row) => row.xp), [0, 40, 100, 180, 350, 600, 900]);
  assert.deepEqual(rows.map((row) => row.time), ['처음부터', '약 3일', '약 1주', '약 2주', '약 4주', '약 6~7주', '약 2개월']);
  assert.deepEqual(rows.filter((row) => row.reached).map(({ id }) => id), ['egg', 'blob']);
  assert.equal(rows.find((row) => row.next).id, 'route');
  assert.ok(chooseRoute(pet, 'fox'));
  rows = growthMilestones(pet);
  assert.equal(rows[3].label, '1단계 · 아기여우');
  assert.equal(rows.find((row) => row.next).id, 'fox1');
  assert.equal(goal(pet).targetXp, 180);
  pet.xp = 180;
  pet.unlocked.push('fox1');
  assert.equal(growthMilestones(pet).find((row) => row.next).id, 'fox2');
});

test('the next XP gap uses a labeled estimate for new users and enforces the daily limit', () => {
  assert.equal(DAILY_MAX_XP, 18);
  const pet = beforeChoice();
  assert.ok(chooseRoute(pet, 'dragon'));
  pet.xp = 108;
  assert.deepEqual(growthProgress(pet, adoption), {
    remainingXp: 72, estimatedDays: 5, minDays: 4, pace: 16,
    paceLabel: '매일 기록 한 번과 돌보기 세 번 기준',
  });
});

test('recent pace includes skipped days, excludes today and stays within daily cap', () => {
  const pet = beforeChoice();
  assert.ok(chooseRoute(pet, 'rabbit'));
  const two = shiftDay(adoption, 1);
  const four = shiftDay(adoption, 3);
  assert.ok(saveEntry(pet, adoption, 'soso', '하루 한 줄'));
  assert.ok(care(pet, 'water', two));
  // Day three is skipped; today's work changes the remaining XP but not daily pace.
  assert.ok(saveEntry(pet, four, 'happy', '오늘은 아직 진행 중'));
  const p = growthProgress(pet, four);
  assert.equal(p.pace, (10 + 2 + 0) / 3);
  assert.equal(p.paceLabel, '최근 3일 활동 기준');
  assert.equal(p.remainingXp, 58);
  assert.equal(p.estimatedDays, 15);
  assert.equal(p.minDays, 4);
  assert.notEqual(growthProgress(pet, shiftDay(adoption, 12)).pace, 0);
});

for (const id of ['cat', 'dog']) {
  test('v3 ' + id + ' profile restores as v4 with exact existing economy, history and ad cap', () => {
    const old = beforeChoice();
    old.v = 3;
    old.name = '별하늘';
    delete old.notify; // Notification is maintained separately by the SDK storage key.
    old.xp = 350;
    old.route = id;
    old.form = id + '2';
    old.unlocked.push(id + '1', id + '2');
    old.coins = 120;
    const item = ITEMS[0];
    assert.ok(buyItem(old, item.id));
    assert.ok(toggleItem(old, item.id));
    assert.ok(saveEntry(old, adoption, 'happy', '마이그레이션 전 기록'));
    assert.ok(care(old, 'water', adoption));
    assert.ok(care(old, 'walk', shiftDay(adoption, 1)));
    assert.ok(rewardAd(old, shiftDay(adoption, 1)));
    assert.ok(rewardAd(old, shiftDay(adoption, 1)));
    const migrated = restore(JSON.stringify(old));
    assert.deepEqual(migrated, { ...old, notify: true, v: 4 });
    assert.ok(rewardAd(migrated, shiftDay(adoption, 1)));
    assert.equal(rewardAd(migrated, shiftDay(adoption, 1)), false);
    assert.equal(migrated.coins, old.coins + 10);
  });
}

test('unknown route values cannot enter the growth lookup and rejected version still rejects', () => {
  const pet = beforeChoice();
  pet.route = 'constructor';
  const migrated = restore(JSON.stringify(pet));
  assert.equal(migrated.route, null);
  assert.equal(goal(migrated).targetXp, 100);
  assert.throws(() => restore(JSON.stringify({ ...pet, v: 99 })), /Invalid saved/);
  assert.throws(() => restore(JSON.stringify({ ...pet, coins: -9 })), /Invalid shop/);
});
