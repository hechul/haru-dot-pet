import test from 'node:test';
import assert from 'node:assert/strict';
import { care, chooseRoute, fresh, goal, restore, restoreSnapshot, rewardAd, saveEntry, shiftDay, startNewRun } from '../src/state.js';
import { growthProgress } from '../src/growth.js';
import { createStore } from '../src/storage.js';

const day = '2026-12-11';
const stateKey = 'harupet.state.v1';
const notifyKey = 'harupet.notify.v1';

test('after the final form, 480 becomes 494 then 508 and lifetime XP grows by the same earned amount', () => {
  const s = { ...fresh(day), runXp: 480, totalXp: 960 };
  assert.ok(chooseRoute(s, 'cat'));
  assert.equal(s.form, 'cat4');
  for (let i = 0; i < 2; i++) {
    const date = shiftDay(day, i);
    assert.ok(saveEntry(s, date, 'soso', '한 줄을 더 남겼어요.'));
    assert.ok(care(s, 'water', date));
    assert.equal(care(s, 'walk', date), false);
    assert.ok(saveEntry(s, date, 'happy', '수정만 했어요.'));
    assert.ok(rewardAd(s, date));
    assert.deepEqual([s.runXp, s.totalXp], [480 + 14 * (i + 1), 960 + 14 * (i + 1)]);
    assert.deepEqual(goal(s), { label: '모든 성장 완료', percent: 100, days: 0, targetXp: null });
    assert.deepEqual(growthProgress(s, date), {
      remainingXp: 0, estimatedDays: null, minDays: 0, pace: null, paceLabel: '',
    });
  }
  const before = structuredClone(s);
  assert.ok(startNewRun(s));
  assert.deepEqual(s, { ...before, runXp: 0, runStages: [], generation: 2, route: null, form: 'egg' });
  assert.ok(saveEntry(s, shiftDay(day, 2), 'happy', '새 알과 첫날이에요.'));
  assert.deepEqual([s.runXp, s.totalXp], [10, 998]);
  assert.deepEqual(restore(JSON.stringify(s)), s);
});

test('v6 and earlier v7 files seed lifetime XP without reconstructing lost old eggs', () => {
  const v6 = { ...fresh(day), v: 6, xp: 390, route: 'dog', form: 'dog4',
    unlocked: ['egg', 'blob', 'dog1', 'dog2', 'dog3', 'dog4'], coins: 87,
    items: ['button-pot'], placed: { sill: 'button-pot' }, themes: ['sunset', 'night'], theme: 'night',
    days: { [day]: { memo: '기존 일기', mood: 'happy', rewarded: true, care: ['water', 'walk'] } },
  };
  const fromV6 = restoreSnapshot(JSON.stringify(v6));
  assert.equal(fromV6.upgraded, true);
  const { state } = fromV6;
  assert.deepEqual([state.v, state.runXp, state.totalXp, state.coins], [7, 390, 390, 87]);
  for (const key of ['unlocked', 'items', 'placed', 'themes', 'theme', 'days']) assert.deepEqual(state[key], v6[key]);
  const { totalXp, ...oldV7 } = { ...state, generation: 3, runXp: 45, route: null, runStages: ['blob'], form: 'blob' };
  const fromV7 = restoreSnapshot(JSON.stringify(oldV7));
  assert.equal(fromV7.upgraded, true);
  assert.deepEqual(fromV7.state, { ...oldV7, totalXp: 45 });
  assert.deepEqual(restoreSnapshot(JSON.stringify({ ...fromV7.state, totalXp: 1004 })), {
    state: { ...fromV7.state, totalXp: 1004 }, upgraded: false,
  });
});

test('a v7 counter backfill is queued on the original key without overwriting alert settings', async () => {
  const { totalXp, ...legacy } = { ...fresh(day), generation: 2, runXp: 8 };
  const data = new Map([[stateKey, JSON.stringify(legacy)], [notifyKey, '0']]);
  const writes = [];
  const store = createStore({
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { writes.push(key); data.set(key, value); },
  });
  const loaded = await store.load();
  assert.deepEqual([loaded.v, loaded.generation, loaded.runXp, loaded.totalXp, loaded.notify], [7, 2, 8, 8, false]);
  assert.deepEqual(writes, [stateKey]);
  assert.equal(JSON.parse(data.get(stateKey)).totalXp, 8);
  assert.equal(data.get(notifyKey), '0');
  assert.equal(care(loaded, 'rest', day), true);
  assert.ok(await store.save(loaded));
  assert.deepEqual([JSON.parse(data.get(stateKey)).runXp, JSON.parse(data.get(stateKey)).totalXp], [12, 12]);
});

test('invalid lifetime XP does not expose the stored profile to an overwrite; lower values are repaired upward', async () => {
  const lower = restoreSnapshot(JSON.stringify({ ...fresh(day), runXp: 10, totalXp: 8 }));
  assert.equal(lower.state.totalXp, 10);
  assert.equal(lower.upgraded, true);
  const raw = JSON.stringify({ ...fresh(day), runXp: 10, totalXp: -1 });
  let snapshot = raw;
  const store = createStore({
    getItem: key => key === stateKey ? snapshot : null,
    setItem: (key, value) => { if (key === stateKey) snapshot = value; },
  });
  const s = await store.load();
  assert.equal(s.totalXp, 0);
  assert.equal(await store.save(s), false);
  assert.equal(snapshot, raw);
});
