import test from 'node:test';
import assert from 'node:assert/strict';
import { fresh, care, recordMood, rollDay, unlockRewards, progress, restore } from '../src/state.js';
import { createStore } from '../src/storage.js';
import { Pixel } from '../src/pixel.js';

const date = '2026-12-10';
test('mood changes with one daily reward', () => {
  const s = fresh(date);
  recordMood(s, 'happy', date);
  recordMood(s, 'angry', date);
  assert.deepEqual([s.xp, s.aff, s.mood], [4, 13, 'angry']);
});
test('daily care and affection caps', () => {
  const s = fresh(date);
  for (const key of ['water', 'walk', 'rest', 'pet']) {
    for (let i = 0; i < 20; i++) care(s, key);
  }
  assert.equal(s.xp, 36);
  assert.equal(s.pets, 12);
  assert.ok(Math.abs(s.aff - 41.4) < 0.00001);
});
test('local calendar rollover, streak, missed care and clock rollback', () => {
  const s = fresh(date);
  care(s, 'pet');
  rollDay(s, '2026-12-11');
  assert.deepEqual([s.done, s.pets, s.streak], [{}, 0, 2]);
  assert.equal(rollDay(s, date), false);
  rollDay(s, '2026-12-12');
  assert.deepEqual([s.streak, s.aff], [0, 8.2]);
  assert.equal(rollDay(s, '2026-12-12'), false);
});
for (const [i, xp] of [20, 60, 120, 200, 300, 420].entries()) {
  test('decor boundary ' + xp, () => {
    const s = fresh(date);
    s.xp = xp - 1;
    unlockRewards(s);
    assert.equal(s.decor.length, i);
    s.xp++;
    unlockRewards(s);
    assert.equal(s.decor.length, i + 1);
    assert.equal(unlockRewards(s).newDecor.length, 0);
  });
}
test('progress at zero, NaN, route and final stage', () => {
  for (const n of [0, NaN, -1]) assert.deepEqual(progress(n), { target: '아기 몽글이', remaining: 10, percent: 0 });
  assert.equal(progress(34, 'dog').target, '시바멍');
  assert.equal(progress(34, 'cat').remaining, 46);
  for (const n of [280, 500]) assert.deepEqual(progress(n), { target: null, remaining: 0, percent: 100 });
});
test('all ten original sprites plus animation poses', () => {
  const forms = Object.keys(Pixel.FORMS);
  const image = (id, opts) => JSON.stringify(Pixel.petSprite(id, opts).d);
  assert.equal(new Set(forms.map(id => image(id))).size, 10);
  for (const id of forms) assert.equal(Pixel.petSprite(id).d.length, 40 * 40);
  for (const id of forms.slice(2)) {
    assert.equal(new Set([0, 1, 2].map(tail => image(id, {tail}))).size, 3);
  }
  for (const pose of [{bob: 1}, {eyes: 'blink'}, {ear: 1}, {walk: 1}, {eyes: 'happy', pat: true}])
    assert.notEqual(image('cat2', pose), image('cat2'));
});
test('invalid fields recover and XP restores both routes', () => {
  const s = restore(JSON.stringify({ v: 1, xp: 234, form: 'cat3', done: null, name: {}, mood: 'invalid' }));
  assert.equal(s.form, 'cat3');
  assert.ok(s.unlocked.includes('dog3'));
  assert.equal(s.decor.length, 4);
  assert.equal(s.mood, null);
});
test('failed read protects unread record and parse failure starts at egg', async () => {
  const writes = [];
  const store = createStore({
    getItem(key) { if (key.includes('state')) throw Error(); return '0'; },
    setItem(key) { writes.push(key); }
  });
  const s = await store.load();
  assert.equal(s.notify, false);
  await store.save(s);
  assert.deepEqual(writes, ['harupet.notify.v1']);
  const corrupt = createStore({ getItem() { return '{'; } });
  assert.equal((await corrupt.load()).form, 'egg');
});
test('save failure recovers and rapid writes preserve order', async () => {
  const saved = [];
  let fail = true;
  const store = createStore({
    getItem: () => null,
    async setItem(key, value) {
      if (!key.includes('state')) return;
      if (fail) { fail = false; throw Error('disk full'); }
      await new Promise(resolve => setTimeout(resolve, 5));
      saved.push(JSON.parse(value).xp);
    }
  });
  const s = await store.load();
  await store.save(s);
  care(s, 'water');
  const first = store.save(s);
  care(s, 'walk');
  await Promise.all([first, store.save(s)]);
  assert.deepEqual(saved, [8, 20]);
});
test('stalled initial read allows play without clobbering late state', async () => {
  let finishRead;
  const written = [];
  const store = createStore({
    getItem: key => key.includes('state') ? new Promise(done => { finishRead = done; }) : null,
    setItem: key => written.push(key)
  }, 5);
  const state = await store.load();
  finishRead(JSON.stringify({ v: 1, xp: 280 }));
  care(state, 'water');
  await store.save(state);
  assert.equal(state.xp, 8);
  assert.deepEqual(written, ['harupet.notify.v1']);
});
test('legacy journal restores collection, selected pet, name and daily care together', async () => {
  const legacy = { ...fresh(date), xp: 80, name: '별콩', form: 'dog3', route: 'dog',
    unlocked: ['egg', 'blob', 'dog3'], done: { water: true, rest: true }, mood: 'soso', moodDate: date };
  const store = createStore({ getItem: key => key.includes('state') ? JSON.stringify(legacy) : null });
  const restored = await store.load();
  assert.equal(restored.name, '별콩');
  assert.equal(restored.form, 'dog3');
  assert.equal(restored.xp, 80);
  assert.equal(restored.notify, true);
  assert.deepEqual(restored.done, legacy.done);
  assert.equal(recordMood(restored, 'happy', date), false);
  assert.ok(restored.unlocked.includes('cat2'));
});
