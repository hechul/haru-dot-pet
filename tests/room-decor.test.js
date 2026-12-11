import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { care, chooseRoute, fresh, restore, rewardAd, saveEntry, shiftDay } from '../src/state.js';
import { applyTheme, buyItem, buyTheme, chooseRoomItem } from '../src/economy.js';
import { DEFAULT_THEME, ROOM_THEMES } from '../src/room-themes.js';
import { ITEMS } from '../src/shop-catalog.js';
import { createStore } from '../src/storage.js';

const day = '2026-12-11';
const stateKey = 'harupet.state.v1';

test('four room themes start with only the original free theme and bounded, unique paid options', () => {
  const s = fresh(day);
  assert.equal(s.theme, DEFAULT_THEME);
  assert.deepEqual(s.themes, [DEFAULT_THEME]);
  assert.deepEqual(s.placed, {});
  assert.equal(ROOM_THEMES.length, 4);
  assert.equal(new Set(ROOM_THEMES.map(t => t.art)).size, 4);
  assert.equal(ROOM_THEMES[0].price, 0);
  for (const theme of ROOM_THEMES.slice(1)) assert.ok(theme.price >= 40 && theme.price <= 60);
});

test('themes buy once at exact balance, apply separately, and go back to default for free', () => {
  const s = fresh(day);
  const theme = ROOM_THEMES[1];
  s.coins = theme.price - 1;
  assert.equal(buyTheme(s, theme.id), false);
  assert.equal(buyTheme(s, 'missing'), false);
  assert.equal(buyTheme(s, DEFAULT_THEME), false);
  assert.equal(applyTheme(s, theme.id), false);
  assert.equal(applyTheme(s, 'missing'), false);
  s.coins++;
  assert.ok(buyTheme(s, theme.id));
  assert.equal(s.coins, 0);
  assert.equal(s.theme, DEFAULT_THEME);
  assert.equal(buyTheme(s, theme.id), false);
  assert.ok(applyTheme(s, theme.id));
  assert.equal(applyTheme(s, theme.id), false);
  const r = restore(JSON.stringify(s));
  assert.deepEqual(r, s);
  assert.ok(applyTheme(r, DEFAULT_THEME));
  assert.equal(r.coins, 0);
  assert.equal(r.runXp, 0);
  assert.deepEqual(r.themes, [DEFAULT_THEME, theme.id]);
});

test('slot choice replaces one owned item, never removes ownership, leaves other slots and coins alone', () => {
  const s = fresh(day);
  const [first, second, third] = ITEMS.filter(i => i.slot === 'sill');
  const other = ITEMS.find(i => i.slot === 'wall');
  s.coins = 1000;
  for (const item of [first, second, other]) assert.ok(buyItem(s, item.id));
  const before = s.coins;
  assert.equal(chooseRoomItem(s, 'sill', third.id), false);
  assert.equal(chooseRoomItem(s, 'sill', other.id), false);
  assert.equal(chooseRoomItem(s, 'missing', null), false);
  assert.equal(chooseRoomItem(s, 'sill', null), false);
  assert.ok(chooseRoomItem(s, 'wall', other.id));
  assert.ok(chooseRoomItem(s, 'sill', first.id));
  assert.ok(chooseRoomItem(s, 'sill', second.id));
  assert.equal(chooseRoomItem(s, 'sill', second.id), false);
  assert.deepEqual(s.placed, { wall: other.id, sill: second.id });
  assert.ok(chooseRoomItem(s, 'sill', null));
  assert.deepEqual(restore(JSON.stringify(s)).placed, { wall: other.id });
  assert.deepEqual(s.items, [first.id, second.id, other.id]);
  assert.equal(s.coins, before);
});

test('v5 to v7 keeps purchased props and daily records while adding the default theme and run', async () => {
  const s = fresh(day);
  const next = shiftDay(day, 1);
  s.name = '별몽';
  s.runXp = 200;
  assert.ok(chooseRoute(s, 'rabbit'));
  assert.ok(saveEntry(s, day, 'happy', '따뜻한 기록'));
  assert.ok(care(s, 'water', day));
  assert.ok(saveEntry(s, next, 'tired', '그다음 날'));
  assert.ok(care(s, 'water', next));
  assert.ok(rewardAd(s, next));
  s.coins += 200;
  for (const slot of ['rail', 'mat']) {
    const item = ITEMS.find(i => i.slot === slot);
    assert.ok(buyItem(s, item.id));
    assert.ok(chooseRoomItem(s, slot, item.id));
  }
  s.form = 'rabbit1';
  const { theme: _theme, themes: _themes, generation, runXp, runStages, ...old } = s;
  old.v = 5;
  old.xp = runXp;
  const data = new Map([[stateKey, JSON.stringify(old)], ['harupet.notify.v1', '0']]);
  const storage = createStore({
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  });
  const migrated = await storage.load();
  const { xp, ...previous } = old;
  assert.deepEqual(migrated, { ...previous, v: 7, runXp: xp, runStages, generation, theme: DEFAULT_THEME, themes: [DEFAULT_THEME], notify: false });
  assert.equal(await storage.save(migrated), true);
  assert.equal(JSON.parse(data.get(stateKey)).v, 7);
  assert.deepEqual(await storage.load(), migrated);
  assert.equal(care(migrated, 'water', next), false);
  assert.equal(saveEntry(migrated, next, 'soso', '같은 날 다시 써요'), true);
  assert.equal(migrated.coins, old.coins);
  assert.equal(migrated.runXp, old.xp);
});

test('damaged v7 theme fields cannot overwrite the saved original', async () => {
  const s = fresh(day);
  for (const damaged of [{ themes: [] }, { themes: [DEFAULT_THEME, 'unknown'] }, { theme: 'night' }]) {
    const raw = JSON.stringify({ ...s, ...damaged });
    assert.throws(() => restore(raw), /Invalid room themes/);
    let attempted = false;
    const storage = createStore({
      getItem: (key) => key === stateKey ? raw : null,
      setItem: (key) => { if (key === stateKey) attempted = true; },
    });
    const recovered = await storage.load();
    assert.equal(recovered.theme, DEFAULT_THEME);
    assert.equal(await storage.save(recovered), false);
    assert.equal(attempted, false);
  }
});

test('app source does not use the retired Korean route wording', () => {
  const src = new URL('../src/', import.meta.url);
  for (const name of readdirSync(src).filter(n => /\.(?:[jt]sx?|css)$/.test(n))) {
    const code = readFileSync(new URL(name, src), 'utf8');
    assert.ok(!code.includes('\uAC08\uB798'), name);
  }
});
