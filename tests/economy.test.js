import test from 'node:test';
import assert from 'node:assert/strict';
import { actions, care, dateKey, fresh, restore, rewardAd, rollDay, saveEntry, shiftDay } from '../src/state.js';
import { adsUsed, buyItem, toggleItem } from '../src/economy.js';
import { ITEMS, SLOTS } from '../src/shop-catalog.js';
import { createStore } from '../src/storage.js';

const today = '2026-12-31';
const tomorrow = shiftDay(today, 1);

test('one nonempty diary and only one care award a maximum of five coins and 14 XP', () => {
  const s = fresh(today);
  assert.equal(saveEntry(s, today, 'happy', '  '), false);
  assert.equal(s.coins, 0);
  assert.equal(saveEntry(s, today, 'happy', '읽었다.'), true);
  assert.equal(saveEntry(s, today, 'soso', '다시 읽었다.'), true);
  for (const action of Object.keys(actions)) {
    assert.equal(care(s, action, today), action === 'water');
    assert.equal(care(s, action, today), false);
  }
  assert.deepEqual([s.coins, s.runXp, s.form, s.days[today].care], [5, 14, 'egg', ['water']]);
  assert.equal(restore(JSON.stringify(s)).coinDays[today].entry, true);
});

test('rewards are capped to +30 each calendar day including after restore', () => {
  let s = fresh(today);
  [1, 2, 3].forEach(n => {
    assert.equal(rewardAd(s, today), true);
    assert.equal(adsUsed(s, today), n);
  });
  s = restore(JSON.stringify(s));
  assert.equal(rewardAd(s, today), false);
  assert.deepEqual([s.coins, s.runXp, s.form], [30, 0, 'egg']);
  assert.equal(adsUsed(s, tomorrow), 0);
  assert.equal(rewardAd(s, tomorrow), true);
  assert.deepEqual([s.adDate, s.adCount, s.coins], [tomorrow, 1, 40]);
  assert.equal(rewardAd(s, today), false);
  assert.equal(saveEntry(s, tomorrow, 'tired', '새 날'), true);
  assert.equal(care(s, 'water', tomorrow), true);
  assert.equal(s.coins, 45);
});

test('local midnight releases the one daily care award and ad cap, without resetting balance or XP', () => {
  const before = new Date(2026, 11, 31, 23, 59, 59, 990);
  const after = new Date(before.getTime() + 10);
  assert.equal(dateKey(before), today);
  assert.equal(dateKey(after), tomorrow);
  const s = fresh(dateKey(before));
  for (const when of [before, after]) {
    const date = dateKey(when);
    rollDay(s, date);
    saveEntry(s, date, 'happy', '오늘의 기록');
    for (const key of Object.keys(actions)) care(s, key, date);
    for (let i = 0; i < 4; i++) rewardAd(s, date);
  }
  assert.deepEqual([s.coins, s.runXp, s.coinDate, s.adDate, s.adCount], [70, 28, tomorrow, tomorrow, 3]);
  assert.deepEqual(Object.keys(s.coinDays), [tomorrow]);
});

test('purchases check balance, unknown IDs and ownership; placement needs ownership', () => {
  const s = fresh(today);
  const item = ITEMS[0];
  s.coins = item.price - 1;
  for (const id of [item.id, 'missing']) {
    assert.equal(buyItem(s, id), false);
    assert.equal(toggleItem(s, id), false);
  }
  assert.equal(s.coins, item.price - 1);
  s.coins += 1;
  assert.equal(buyItem(s, item.id), true);
  assert.equal(buyItem(s, item.id), false);
  assert.deepEqual([s.coins, s.items, s.placed], [0, [item.id], {}]);
});

test('room slots replace, toggle off and reload without losing either owned item', () => {
  const s = fresh(today);
  const [first, second] = ITEMS.filter(({slot}) => slot === ITEMS[0].slot);
  assert.ok(second);
  s.coins = first.price + second.price;
  for (const item of [first, second]) {
    assert.equal(buyItem(s, item.id), true);
    assert.equal(toggleItem(s, item.id), true);
  }
  assert.deepEqual(s.placed, { [first.slot]: second.id });
  const restored = restore(JSON.stringify(s));
  assert.deepEqual(restored.items, [first.id, second.id]);
  assert.deepEqual(restored.placed, s.placed);
  assert.equal(toggleItem(restored, second.id), true);
  assert.deepEqual(restored.placed, {});
});

test('v2 diary migrates to v7, including route, forms, streak, care and memo', () => {
  const s = fresh(today);
  const prev = shiftDay(today, -1);
  s.v = 2;
  Object.assign(s, {
    name: '별콩', xp: 350, route: 'cat', form: 'cat2', unlocked: ['egg', 'blob', 'cat1', 'cat2'],
    streak: 9, lastCare: today, aff: 82, pets: 1, decor: ['rug'],
    days: {
      [prev]: { memo: '어제', mood: 'tired', rewarded: true, care: ['water'] },
      [today]: { memo: '오늘', mood: 'soso', rewarded: true, care: ['walk', 'pet'] },
    },
  });
  for (const key of ['coins', 'items', 'placed', 'coinDate', 'coinDays', 'adDate', 'adCount']) delete s[key];
  const r = restore(JSON.stringify(s));
  for (const key of Object.keys(s).filter(key => !['v', 'form', 'unlocked', 'xp', 'runXp', 'totalXp', 'runStages', 'generation'].includes(key))) {
    assert.deepEqual(r[key], s[key], key);
  }
  assert.equal(r.form, 'cat3');
  assert.equal(r.totalXp, 350);
  assert.deepEqual(r.runStages, ['blob', 'cat1', 'cat2', 'cat3']);
  assert.deepEqual(r.unlocked, [...s.unlocked, 'cat3']);
  assert.deepEqual([r.v, r.coins, r.items, r.placed], [7, 0, [], {}]);
  assert.equal(saveEntry(r, today, 'soso', '오늘 조금 수정'), true);
  assert.equal(care(r, 'pet', today), false);
  assert.deepEqual([r.coins, r.runXp], [0, 350]);
  assert.equal(care(r, 'rest', today), false);
  assert.deepEqual(r.days[today].care, ['walk', 'pet']);
  assert.equal(care(r, 'rest', tomorrow), true);
  assert.deepEqual([r.coins, r.runXp], [2, 354]);
});

test('v1 paid mood may gain coins for its first actual memo without re-granting XP', () => {
  const s = restore(JSON.stringify({
    ...fresh(today), v: 1, xp: 45, moodDate: today, mood: 'happy', done: { water: true },
    unlocked: ['egg', 'blob'], form: 'blob', lastCare: today,
  }));
  assert.equal(s.coins, 0);
  assert.equal(care(s, 'water', today), false);
  assert.equal(saveEntry(s, today, 'soso', '값진 하루'), true);
  assert.equal(saveEntry(s, today, 'soso', '같은 날 수정'), true);
  assert.deepEqual([s.coins, s.runXp, s.form], [3, 45, 'blob']);
});

test('corrupt shop or diary leaves original device progress untouched', async () => {
  const s = fresh(today);
  for (const corrupt of [{ coins: -1 }, { adCount: 4 }, { placed: { [ITEMS[0].slot]: ITEMS[0].id } }, { days: [] }]) {
    const raw = JSON.stringify({ ...s, ...corrupt });
    assert.throws(() => restore(raw), /Invalid/);
    const data = new Map([['harupet.state.v1', raw]]);
    const store = createStore({
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => { data.set(key, value); },
    });
    const memory = await store.load();
    assert.equal(memory.coins, 0);
    assert.equal(memory.notify, true);
    assert.equal(await store.save(memory), false);
    assert.equal(data.get('harupet.state.v1'), raw);
  }
});

test('catalog has exactly three unique products per location at bounded prices', () => {
  assert.equal(ITEMS.length, 18);
  assert.equal(new Set(ITEMS.map(({id}) => id)).size, 18);
  assert.deepEqual(Object.keys(SLOTS), ['rail', 'sill', 'wall', 'nook', 'corner', 'mat']);
  for (const slot of Object.keys(SLOTS)) assert.equal(ITEMS.filter(item => item.slot === slot).length, 3);
  for (const item of ITEMS) {
    assert.ok(item.name && item.description && item.glyph.length && Object.hasOwn(SLOTS, item.slot));
    assert.ok(Number.isInteger(item.price) && item.price >= 20 && item.price <= 60);
  }
});

test('v6 and v7 preserve several paid care records without another reward until local midnight', () => {
  const paid = ['water', 'walk', 'rest'];
  for (const v of [6, 7]) {
    const prior = {
      ...fresh(today), v, xp: 16, runXp: 16,
      runStages: ['blob'], form: 'blob', unlocked: ['egg', 'blob'], coins: 6,
      lastCare: today, streak: 2,
      days: { [today]: { memo: '지난 규칙으로 남긴 기록', mood: 'happy', rewarded: true, care: paid } },
      coinDays: { [today]: { entry: true, care: paid } },
    };
    const s = restore(JSON.stringify(prior));
    assert.deepEqual(s.days[today].care, paid);
    assert.deepEqual(s.coinDays[today].care, paid);
    for (const id of Object.keys(actions)) assert.equal(care(s, id, today), false);
    assert.deepEqual([s.coins, s.runXp, s.streak], [6, 16, 2]);
    assert.equal(care(s, 'pet', tomorrow), true);
    assert.equal(care(s, 'water', tomorrow), false);
    assert.deepEqual([s.coins, s.runXp, s.streak], [8, 20, 3]);
    assert.deepEqual(s.days[today].care, paid);
    assert.deepEqual(s.days[tomorrow].care, ['pet']);
  }
});
