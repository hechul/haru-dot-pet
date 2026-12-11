import test from 'node:test';
import assert from 'node:assert/strict';
import { ROUTES, growthMilestones, growthProgress } from '../src/growth.js';
import { ITEMS } from '../src/shop-catalog.js';
import { buyItem, toggleItem } from '../src/economy.js';
import { createStore } from '../src/storage.js';
import {
  actions, care, chooseRoute, DAILY_MAX_XP, forms, fresh, goal, restore, rewardAd, saveEntry, shiftDay,
} from '../src/state.js';

const adoption = '2026-12-09';
const thresholds = [100, 190, 320, 480];
function beforeChoice() {
  const s = fresh(adoption);
  s.runXp = 45;
  s.form = 'blob';
  s.unlocked.push('blob');
  s.runStages.push('blob');
  return s;
}

test('exactly five selectable routes, only at 45 XP, with no reselect or mood recommendation', () => {
  assert.deepEqual(ROUTES.map(({ id }) => id), ['cat', 'dog', 'rabbit', 'fox', 'dragon']);
  assert.equal(Object.keys(forms).length, 22);
  const s = beforeChoice();
  s.runXp = 44;
  for (const { id } of ROUTES) assert.equal(chooseRoute(s, id), false);
  s.runXp = 45;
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
      pet.runXp = xp - 4;
      assert.ok(care(pet, 'water', shiftDay(adoption, index)));
      assert.equal(pet.runXp, xp - 2);
      assert.ok(!pet.unlocked.includes(stageId));
      assert.ok(care(pet, 'rest', shiftDay(adoption, index)));
      assert.equal(pet.runXp, xp);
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

test('care alone can hatch on day two and offer route selection on day six', () => {
  const pet = fresh(adoption);
  for (let day = 0; day < 6; day++) {
    for (const key of Object.keys(actions)) assert.ok(care(pet, key, shiftDay(adoption, day)));
    assert.equal(pet.form, day === 0 ? 'egg' : 'blob');
    if (day < 5) assert.equal(chooseRoute(pet, 'rabbit'), false);
  }
  assert.equal(pet.runXp, 48);
  assert.equal(pet.route, null);
  assert.equal(growthProgress(pet, shiftDay(adoption, 5)).estimatedDays, null);
  assert.ok(chooseRoute(pet, 'rabbit'));
});

test('the next guide milestone tracks actual unlocked forms and the manual choice', () => {
  const pet = beforeChoice();
  let rows = growthMilestones(pet);
  assert.deepEqual(rows.map((row) => row.xp), [0, 15, 45, 100, 190, 320, 480]);
  assert.deepEqual(rows.map((row) => row.time), ['처음부터', '첫날~2일 차', '약 3일 차', '약 1주', '약 11일~2주', '약 3주', '약 4주']);
  assert.deepEqual(rows.filter((row) => row.reached).map(({ id }) => id), ['egg', 'blob']);
  assert.equal(rows.find((row) => row.next).id, 'route');
  assert.equal(rows.find((row) => row.next).label, '새 친구 만나기');
  assert.equal(goal(pet).label, '새 친구 만나기');
  assert.ok(chooseRoute(pet, 'fox'));
  rows = growthMilestones(pet);
  assert.equal(rows[3].label, '1단계 · 아기여우');
  assert.equal(rows.find((row) => row.next).id, 'fox1');
  assert.equal(goal(pet).targetXp, 100);
  pet.runXp = 100;
  pet.unlocked.push('fox1');
  pet.runStages.push('fox1');
  assert.equal(growthMilestones(pet).find((row) => row.next).id, 'fox2');
});

test('the next XP gap uses a labeled estimate for new users and enforces the daily limit', () => {
  assert.equal(DAILY_MAX_XP, 18);
  const pet = beforeChoice();
  assert.ok(chooseRoute(pet, 'dragon'));
  pet.runXp = 67;
  assert.deepEqual(growthProgress(pet, adoption), {
    remainingXp: 33, estimatedDays: 3, minDays: 2, pace: 16,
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
  assert.equal(p.remainingXp, 33);
  assert.equal(p.estimatedDays, 9);
  assert.equal(p.minDays, 2);
  assert.notEqual(growthProgress(pet, shiftDay(adoption, 12)).pace, 0);
});

for (const [version, id] of [[3, 'cat'], [3, 'dog'], ...ROUTES.map(({ id }) => [4, id])]) {
  test('v' + version + ' ' + id + ' profile reaches stage 2 at 200 XP and keeps economy, history and ad cap', () => {
    const old = beforeChoice();
    old.v = version;
    old.name = '별하늘';
    delete old.notify; // Notification is maintained separately by the SDK storage key.
    old.runXp = 186;
    old.route = id;
    old.form = id + '1';
    old.unlocked.push(id + '1');
    old.runStages.push(id + '1');
    old.coins = 120;
    const item = ITEMS[0];
    assert.ok(buyItem(old, item.id));
    assert.ok(toggleItem(old, item.id));
    assert.ok(saveEntry(old, adoption, 'happy', '마이그레이션 전 기록'));
    assert.ok(care(old, 'water', adoption));
    assert.ok(care(old, 'walk', shiftDay(adoption, 1)));
    assert.ok(rewardAd(old, shiftDay(adoption, 1)));
    assert.ok(rewardAd(old, shiftDay(adoption, 1)));
    assert.equal(old.runXp, 200);
    const { runXp, runStages, generation, ...previous } = old;
    const migrated = restore(JSON.stringify({ ...previous, xp: runXp }));
    assert.deepEqual(migrated, { ...previous, runXp, runStages, generation, notify: true, v: 7 });
    assert.equal(goal(migrated).targetXp, 320);
    assert.ok(rewardAd(migrated, shiftDay(adoption, 1)));
    assert.equal(rewardAd(migrated, shiftDay(adoption, 1)), false);
    assert.equal(migrated.coins, old.coins + 10);
  });
}

test('v4 migration preserves the historical collection and separately computes current stages', () => {
  for (const [xp, stage] of [[69, 0], [70, 1], [139, 1], [140, 2], [239, 2], [240, 3], [379, 3], [380, 4]]) {
    const pet = { ...beforeChoice(), v: 4, route: 'dragon', xp };
    const migrated = restore(JSON.stringify(pet));
    assert.equal(migrated.form, stage ? 'dragon' + stage : 'blob');
    assert.deepEqual(migrated.unlocked, ['egg', 'blob', ...thresholds.slice(0, stage).map((_, i) => 'dragon' + (i + 1))]);
    const activeStages = xp >= 380 ? 4 : thresholds.filter((threshold) => xp >= threshold).length;
    assert.deepEqual(migrated.runStages, ['blob', ...thresholds.slice(0, activeStages).map((_, i) => 'dragon' + (i + 1))]);
    assert.deepEqual(restore(JSON.stringify(migrated)), migrated);
  }
});

test('v4 migration preserves a selected earlier or alternate form and never relocks old unlocks', () => {
  for (const form of ['egg', 'cat3']) {
    const pet = { ...beforeChoice(), v: 4, route: 'fox', xp: 240, form, unlocked: ['egg', 'blob', 'fox1', 'cat3'] };
    const migrated = restore(JSON.stringify(pet));
    assert.equal(migrated.form, form);
    assert.deepEqual(migrated.unlocked, [...pet.unlocked, 'fox2', 'fox3']);
  }
  const unusual = { ...beforeChoice(), v: 4, route: 'dog', xp: 100, form: 'dog4', unlocked: ['egg', 'blob', 'dog4'] };
  const migrated = restore(JSON.stringify(unusual));
  assert.equal(migrated.form, 'dog4');
  assert.ok(migrated.unlocked.includes('dog4'));
});

test('v4 retains historically earned hatching but applies the new progression thresholds', () => {
  for (const xp of [9, 10, 14, 15, 30, 44, 45, 200, 380]) {
    const pet = { ...fresh(adoption), v: 4, xp };
    const migrated = restore(JSON.stringify(pet));
    assert.equal(migrated.runXp, xp);
    assert.equal(migrated.form, xp < 10 ? 'egg' : 'blob');
    assert.deepEqual(migrated.unlocked, xp < 10 ? ['egg'] : ['egg', 'blob']);
    assert.equal(migrated.route, null);
    assert.deepEqual(migrated.runStages, xp < 15 ? [] : ['blob']);
    assert.equal(chooseRoute(migrated, 'rabbit'), xp >= 45);
  }
});

test('storage upgrades a valid v4 through the existing queue before any new activity save', async () => {
  const stateKey = 'harupet.state.v1';
  const notifyKey = 'harupet.notify.v1';
  const prior = { ...beforeChoice(), v: 4, route: 'cat', form: 'cat1', xp: 200, unlocked: ['egg', 'blob', 'cat1'] };
  const data = new Map([[stateKey, JSON.stringify(prior)], [notifyKey, '0']]);
  const events = [];
  let first = true, releaseMigration;
  const latch = new Promise((resolve) => { releaseMigration = resolve; });
  const store = createStore({
    getItem: (k) => data.get(k),
    setItem: async (k, value) => {
      if (first) {
        first = false;
        await latch;
      }
      data.set(k, value);
      events.push([k, value]);
    },
  });
  const pet = await store.load();
  assert.equal(pet.notify, false);
  assert.equal(pet.form, 'cat2');
  assert.ok(care(pet, 'water', adoption));
  const saved = store.save(pet);
  releaseMigration();
  assert.equal(await saved, true);
  assert.deepEqual(events.map(([key]) => key), [stateKey, stateKey, notifyKey]);
  assert.deepEqual(events.slice(0, 2).map(([, v]) => { const s = JSON.parse(v); return [s.v, s.runXp]; }), [[7, 200], [7, 202]]);
  assert.deepEqual(await store.load(), pet);
  assert.equal(events.length, 3);
});

test('unknown route values cannot enter the growth lookup and rejected version still rejects', () => {
  const pet = beforeChoice();
  pet.route = 'constructor';
  const migrated = restore(JSON.stringify({ ...pet, v: 6, xp: pet.runXp }));
  assert.equal(migrated.route, null);
  assert.equal(goal(migrated).targetXp, 45);
  assert.throws(() => restore(JSON.stringify(pet)), /Invalid saved run/);
  pet.route = null;
  assert.throws(() => restore(JSON.stringify({ ...pet, v: 99 })), /Invalid saved/);
  assert.throws(() => restore(JSON.stringify({ ...pet, coins: -9 })), /Invalid shop/);
});
