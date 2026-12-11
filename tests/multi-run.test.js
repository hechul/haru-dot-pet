import test from 'node:test';
import assert from 'node:assert/strict';
import {
  actions, canStartNewRun, care, chooseRoute, completedRoutes, currentRunForm, forms, fresh,
  goal, restore, rewardAd, saveEntry, shiftDay, startNewRun,
} from '../src/state.js';
import { applyTheme, buyItem, buyTheme, chooseRoomItem } from '../src/economy.js';
import { feedbackFor, feedbackSnapshot } from '../src/feedback.js';
import { ROOM_THEMES } from '../src/room-themes.js';
import { ITEMS } from '../src/shop-catalog.js';
import { createStore } from '../src/storage.js';

const day = '2026-12-11';
const nextDay = shiftDay(day, 1);
const routes = ['cat', 'dog', 'rabbit', 'fox', 'dragon'];
const allStages = (route) => ['blob', ...[1, 2, 3, 4].map(stage => route + stage)];
const thresholds = [100, 190, 320, 480];
function finish(s, route) {
  s.runXp = 480;
  assert.ok(chooseRoute(s, route));
  return s;
}
function oldVersion(s, version, xp) {
  const { runXp, runStages, generation, ...snapshot } = s;
  return { ...snapshot, v: version, xp };
}

test('a new egg is explicit, guarded by current-run completion, and only resets growth fields', () => {
  const s = fresh(day);
  assert.deepEqual([s.v, s.generation, s.runXp, currentRunForm(s)], [7, 1, 0, 'egg']);
  assert.equal(startNewRun(s), false);
  s.runXp = 476;
  assert.ok(chooseRoute(s, 'dog'));
  assert.equal(currentRunForm(s), 'dog3');
  assert.equal(canStartNewRun(s), false);
  care(s, 'water', day);
  assert.equal(s.runXp, 480);
  assert.ok(canStartNewRun(s));
  assert.deepEqual(completedRoutes(s), ['dog']);
  const baseline = structuredClone(s);
  const before = feedbackSnapshot(s);
  assert.ok(startNewRun(s));
  assert.deepEqual(s, { ...baseline, generation: 2, runXp: 0, runStages: [], route: null, form: 'egg' });
  assert.deepEqual(feedbackFor(before, s, 'new-run'), { delta: { xp: 0, coins: 0 }, milestone: null });
  assert.equal(startNewRun(s), false);
  assert.deepEqual(completedRoutes(s), ['dog']);
  assert.deepEqual(restore(JSON.stringify(s)), s);
  assert.equal(goal(s).targetXp, 15);
});

test('replaying a previously collected route earns every stage again without duplicating the collection', () => {
  const s = finish(fresh(day), 'rabbit');
  assert.ok(startNewRun(s));
  s.runXp = 45;
  assert.ok(chooseRoute(s, 'rabbit'));
  assert.deepEqual(s.runStages, ['blob']);
  assert.equal(s.form, 'blob');
  assert.equal(goal(s).targetXp, 100);
  assert.equal(canStartNewRun(s), false);
  thresholds.forEach((xp, i) => {
    const current = 'rabbit' + (i + 1);
    s.runXp = xp - 4;
    const before = feedbackSnapshot(s);
    assert.ok(care(s, 'water', shiftDay(day, i)));
    assert.equal(s.runXp, xp);
    assert.equal(currentRunForm(s), current);
    assert.equal(s.form, current);
    assert.equal(s.unlocked.filter(id => id === current).length, 1);
    assert.deepEqual(feedbackFor(before, s, 'care').milestone, { kind: 'evolve', form: current });
  });
  assert.deepEqual(s.runStages, allStages('rabbit'));
  assert.ok(canStartNewRun(s));
  assert.deepEqual(completedRoutes(s), ['rabbit']);
});

test('wearing a legacy appearance changes neither progress nor genuine new-run evolution feedback', () => {
  const s = finish(fresh(day), 'dragon');
  assert.ok(startNewRun(s));
  const beforeWear = feedbackSnapshot(s);
  s.form = 'dragon4';
  assert.equal(currentRunForm(s), 'egg');
  assert.deepEqual(feedbackFor(beforeWear, s, 'appearance'), { delta: { xp: 0, coins: 0 }, milestone: null });
  s.runXp = 14;
  const beforeHatch = feedbackSnapshot(s);
  assert.ok(care(s, 'water', day));
  assert.equal(currentRunForm(s), 'blob');
  assert.equal(s.form, 'dragon4');
  assert.deepEqual(feedbackFor(beforeHatch, s, 'care').milestone, { kind: 'evolve', form: 'blob' });

  s.runXp = 45;
  const beforeRoute = feedbackSnapshot(s);
  assert.ok(chooseRoute(s, 'dragon'));
  // The welcome illustration tracks the active egg, not the equipped old dragon.
  assert.deepEqual(feedbackFor(beforeRoute, s, 'route').milestone, { kind: 'friend', form: 'dragon1', firstForm: 'dragon1' });
  s.runXp = 98;
  assert.ok(care(s, 'walk', nextDay));
  assert.equal(currentRunForm(s), 'dragon1');
  assert.equal(s.form, 'dragon4');
  const restored = restore(JSON.stringify(s));
  assert.deepEqual(restored, s);
  assert.equal(goal(restored).targetXp, 190);
});

test('choosing a friend late grants all eligible stages without overwriting a prior appearance', () => {
  const s = finish(fresh(day), 'cat');
  assert.ok(startNewRun(s));
  s.runXp = 240;
  s.runStages.push('blob');
  s.form = 'cat1'; // Owned appearance, not this egg's active form.
  const before = feedbackSnapshot(s);
  assert.ok(chooseRoute(s, 'cat'));
  assert.deepEqual(s.runStages, ['blob', 'cat1', 'cat2']);
  assert.equal(currentRunForm(s), 'cat2');
  assert.equal(s.form, 'cat1');
  assert.deepEqual(feedbackFor(before, s, 'route').milestone, { kind: 'friend', form: 'cat2', firstForm: 'cat1' });
});

test('starting a new egg preserves the room, themes, pet name, diary, streak and all same-day reward ledgers', () => {
  const s = fresh(day);
  Object.assign(s, { name: '별몽', coins: 200, notify: false });
  const theme = ROOM_THEMES[1];
  const item = ITEMS.find(({slot}) => slot === 'sill');
  assert.ok(buyTheme(s, theme.id));
  assert.ok(applyTheme(s, theme.id));
  assert.ok(buyItem(s, item.id));
  assert.ok(chooseRoomItem(s, item.slot, item.id));
  assert.ok(care(s, 'water', day));
  assert.ok(saveEntry(s, day, 'soso', '따뜻한 날'));
  finish(s, 'fox');
  assert.ok(saveEntry(s, nextDay, 'happy', '함께 쓰는 날'));
  assert.ok(care(s, 'walk', nextDay));
  for (const id of Object.keys(actions)) assert.equal(care(s, id, nextDay), false);
  for (let i = 0; i < 3; i++) assert.ok(rewardAd(s, nextDay));
  const previous = structuredClone(s);
  assert.ok(startNewRun(s));
  assert.deepEqual(s, { ...previous, generation: 2, runXp: 0, runStages: [], route: null, form: 'egg' });
  assert.equal(saveEntry(s, nextDay, 'happy', '같은 날 조금 고침'), true);
  for (const id of Object.keys(actions)) assert.equal(care(s, id, nextDay), false);
  assert.equal(rewardAd(s, nextDay), false);
  assert.equal(s.runXp, 0);
  assert.equal(s.coins, previous.coins);
  assert.equal(s.streak, 2);
  const tomorrow = shiftDay(nextDay, 1);
  assert.ok(saveEntry(s, tomorrow, 'happy', '새로운 날'));
  assert.ok(care(s, 'water', tomorrow));
  assert.ok(rewardAd(s, tomorrow));
  assert.equal(s.runXp, 14);
  assert.equal(s.coins, previous.coins + 15);
  assert.equal(s.streak, 3);
});

test('every route can finish; completion order is stable across separate eggs and old forms are wearable', () => {
  const s = fresh(day);
  for (const route of [...routes].reverse()) {
    finish(s, route);
    assert.equal(currentRunForm(s), route + '4');
    assert.ok(startNewRun(s));
  }
  assert.equal(s.generation, 6);
  assert.equal(s.unlocked.length, Object.keys(forms).length);
  assert.deepEqual(completedRoutes(s), routes);
  s.form = 'cat2';
  assert.equal(restore(JSON.stringify(s)).form, 'cat2');
  assert.equal(currentRunForm(s), 'egg');
  assert.equal(canStartNewRun(s), false);
});

test('v6 at 240 XP keeps equipped old cat3 but only credits through stage two of its new curve', () => {
  const original = {
    ...oldVersion(fresh(day), 6, 240), route: 'cat', form: 'cat3',
    unlocked: ['egg', 'blob', 'cat1', 'cat2', 'cat3'],
  };
  const s = restore(JSON.stringify(original));
  assert.equal(s.runXp, 240);
  assert.equal(s.form, 'cat3');
  assert.deepEqual(s.unlocked, original.unlocked);
  assert.deepEqual(s.runStages, ['blob', 'cat1', 'cat2']);
  assert.equal(currentRunForm(s), 'cat2');
  assert.equal(goal(s).targetXp, 320);
  assert.equal(canStartNewRun(s), false);
  assert.ok(!Object.hasOwn(s, 'xp'));
});

test('v6 valid previously completed routes are grandfathered even if below the new 480 XP target', () => {
  for (const [xp, ownedFinal] of [[380, false], [379, true]]) {
    const original = {
      ...oldVersion(fresh(day), 6, xp), route: 'dog', form: 'cat3',
      unlocked: ['egg', 'blob', 'dog1', 'dog2', 'dog3', 'cat3', ...(ownedFinal ? ['dog4'] : [])],
    };
    const s = restore(JSON.stringify(original));
    assert.equal(s.runXp, xp);
    assert.equal(s.form, 'cat3');
    assert.equal(currentRunForm(s), 'dog4');
    assert.deepEqual(s.runStages, allStages('dog'));
    assert.ok(s.unlocked.includes('dog4'));
    assert.ok(canStartNewRun(s));
    assert.deepEqual(completedRoutes(s), ['dog']);
    assert.deepEqual(restore(JSON.stringify(s)), s);
    assert.ok(startNewRun(s));
  }
  const noRoute = { ...oldVersion(fresh(day), 6, 600), form: 'dog4', unlocked: ['egg', 'dog4'] };
  const s = restore(JSON.stringify(noRoute));
  assert.equal(s.form, 'dog4');
  assert.equal(s.route, null);
  assert.deepEqual(s.runStages, ['blob']);
  assert.equal(canStartNewRun(s), false);
});

test('v1–4 historical reconciliation still credits the 240 XP stage three before current-run recalibration', () => {
  for (const version of [1, 2, 3, 4]) {
    const old = {
      ...oldVersion(fresh(day), version, 240), route: 'fox', form: 'fox1', unlocked: ['egg', 'blob', 'fox1'],
      done: { walk: true }, mood: 'happy', moodDate: day,
    };
    const s = restore(JSON.stringify(old));
    assert.deepEqual(s.unlocked, ['egg', 'blob', 'fox1', 'fox2', 'fox3']);
    assert.equal(s.form, 'fox3');
    assert.deepEqual(s.runStages, ['blob', 'fox1', 'fox2']);
    assert.equal(goal(s).targetXp, 320);
  }
});

test('invalid v7 run data is isolated without rewriting the only saved copy', async () => {
  const s = fresh(day);
  for (const fields of [
    { runXp: -1 }, { generation: 0 }, { route: 'alien' },
    { runStages: ['egg'] }, { runStages: ['blob'] }, { unlocked: ['egg', 'egg'] },
    { form: 'cat1' }, { route: 'dog', unlocked: ['egg', 'blob', 'dog2'], runStages: ['blob', 'dog2'] },
  ]) {
    const raw = JSON.stringify({ ...s, ...fields });
    assert.throws(() => restore(raw), /Invalid saved/);
    let attempted = false;
    const store = createStore({
      getItem: key => key === 'harupet.state.v1' ? raw : null,
      setItem: key => { if (key === 'harupet.state.v1') attempted = true; },
    });
    const fallback = await store.load();
    assert.equal(fallback.generation, 1);
    assert.equal(await store.save(fallback), false);
    assert.equal(attempted, false);
  }
});
