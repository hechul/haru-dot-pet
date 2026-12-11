import test from 'node:test';
import assert from 'node:assert/strict';
import {
  fresh,
  care,
  saveEntry,
  chooseRoute,
  restore,
  rollDay,
  journalStats,
  goal,
  monthDays,
  monthStart,
  shiftDay,
  actions,
} from '../src/state.js';
import { createStore } from '../src/storage.js';
import { Pixel } from '../src/pixel.js';

const date = '2028-02-28';
const next = shiftDay(date, 1);
const note = (s, d = date) => saveEntry(s, d, 'soso', '작은 잎을 보았다.');
const fullDay = (s, d) => {
  note(s, d);
  for (const key of Object.keys(actions)) care(s, key, d);
};

test('first day earns 14 at most including repeated pet taps', () => {
  const s = fresh(date);
  for (let i = 0; i < 20; i++) fullDay(s, date);
  assert.deepEqual([s.runXp, s.form, s.days[date].care.length], [14, 'egg', 1]);
});
test('the egg hatches on the first reward crossing 15 XP', () => {
  const s = fresh(date);
  note(s, date);
  care(s, 'water', date);
  care(s, 'walk', date);
  assert.equal(s.runXp, 14);
  assert.equal(s.form, 'egg');
  assert.equal(care(s, 'rest', date), false);
  assert.ok(care(s, 'rest', next));
  assert.equal(s.runXp, 18);
  assert.equal(s.form, 'blob');
  assert.deepEqual(s.runStages, ['blob']);
});
test('rejects empty, nontext, overlong and unselected mood before creating entry', () => {
  const s = fresh(date);
  for (const [m, t] of [
    ['happy', '  '],
    ['tired', null],
    ['', '글'],
    ['angry', '가'.repeat(101)],
  ])
    assert.equal(saveEntry(s, date, m, t), false);
  assert.deepEqual([s.runXp, s.days], [0, {}]);
});
test('one real memo gives ten; trim, edit and reopen keep text literally', () => {
  let s = fresh(date);
  assert.ok(saveEntry(s, date, 'happy', '  한 줄  '));
  assert.equal(s.days[date].memo, '한 줄');
  s = restore(JSON.stringify(s));
  assert.ok(saveEntry(s, date, 'angry', '<script>허구</script>'));
  assert.equal(s.runXp, 10);
  assert.equal(s.days[date].memo, '<script>허구</script>');
});
test('every care choice can pay 4 XP, but never a second choice on the same day', () => {
  for (const first of Object.keys(actions)) {
    const s = fresh(date);
    assert.ok(care(s, first, date));
    for (const blocked of Object.keys(actions)) assert.equal(care(s, blocked, date), false);
    assert.deepEqual([journalStats(s, date).count, s.runXp, s.days[date].care], [0, 4, [first]]);
  }
});
test('past day is read only after rollover, including after reload', () => {
  const s = fresh(date);
  fullDay(s, date);
  note(s, next);
  const r = restore(JSON.stringify(s));
  assert.equal(saveEntry(r, date, 'happy', '수정'), false);
  assert.equal(care(r, 'pet', date), false);
  assert.equal(rollDay(r, date), false);
  assert.equal(r.runXp, 24);
  assert.equal(r.days[date].care.length, 1);
});
test('route selection at 45 keeps baby until 100', () => {
  const s = fresh(date);
  s.runXp = 43;
  s.form = 'blob';
  s.unlocked.push('blob');
  s.runStages.push('blob');
  assert.equal(chooseRoute(s, 'dog'), false);
  care(s, 'water', date);
  assert.ok(chooseRoute(s, 'dog'));
  assert.equal(chooseRoute(s, 'cat'), false);
  assert.equal(s.form, 'blob');
  s.runXp = 97;
  care(s, 'walk', date);
  assert.equal(s.form, 'blob');
});
for (const route of ['cat', 'dog'])
  test(route + ' only unlocks selected stages at exact thresholds', () => {
    const s = fresh(date);
    s.route = route;
    s.form = 'blob';
    s.unlocked.push('blob');
    s.runStages.push('blob');
    [100, 190, 320, 480].forEach((threshold, i) => {
      s.runXp = threshold - 4;
      assert.ok(!s.unlocked.includes(route + (i + 1)));
      care(s, Object.keys(actions)[i], shiftDay(date, i));
      assert.equal(s.form, route + (i + 1));
      assert.equal(s.runXp, threshold);
    });
    assert.equal(s.unlocked.length, 6);
    assert.deepEqual(goal(s), { label: '모든 성장 완료', percent: 100, days: 0, targetXp: null });
  });
test('legacy progress and earlier forms survive without granting or inventing old entries', () => {
  const s = restore(
    JSON.stringify({
      ...fresh(date),
      v: 1,
      form: 'dog3',
      name: '별콩',
      xp: 117,
      route: 'dog',
      unlocked: ['egg', 'blob', 'cat1', 'dog1', 'dog3'],
      done: { walk: true, pet: true },
      mood: 'tired',
      moodDate: date,
      streak: 7,
      lastCare: date,
    }),
  );
  assert.deepEqual([s.runXp, s.form, s.name, s.streak], [117, 'dog3', '별콩', 7]);
  assert.equal(journalStats(s, date).count, 0);
  assert.equal(s.unlocked.length, 5);
  assert.ok(s.unlocked.includes('cat1'));
  assert.equal(care(s, 'walk', date), false);
  note(s);
  assert.equal(s.runXp, 117);
  assert.equal(care(s, 'rest', date), false);
  assert.ok(care(s, 'rest', next));
  assert.equal(s.runXp, 121);
  assert.equal(s.form, 'dog3');
});
test('local calendar crosses leap days and years with month padding', () => {
  const feb = monthDays(date).filter(Boolean);
  assert.equal(feb.length, 29);
  assert.equal(feb.at(-1), next);
  assert.equal(shiftDay(next, 1), '2028-03-01');
  assert.equal(monthDays('2027-02-15').filter(Boolean).length, 28);
  assert.equal(monthStart('2027-12-31', 1), '2028-01-01');
  assert.equal(monthStart('2028-01-01', -1), '2027-12-01');
});
test('real diary streak and visible keepsakes across month and gap', () => {
  const s = fresh(date);
  note(s);
  note(s, next);
  note(s, shiftDay(next, 1));
  assert.deepEqual(journalStats(s, shiftDay(next, 1)), {
    count: 3,
    streak: 3,
    postcard: true,
    jar: true,
    photo: true,
  });
  assert.equal(journalStats(s, shiftDay(next, 2)).streak, 3);
  assert.equal(journalStats(s, shiftDay(next, 3)).streak, 0);
  note(s, shiftDay(next, 4));
  assert.equal(journalStats(s, shiftDay(next, 4)).streak, 1);
});
test('read/parsing errors protect original values; missing notification is on', async () => {
  for (const raw of ['{', '{"v":99}', new Error('read failed')]) {
    const keys = [];
    const store = createStore({
      getItem(k) {
        if (k.includes('notify')) return null;
        if (raw instanceof Error) throw raw;
        return raw;
      },
      setItem: (k) => keys.push(k),
    });
    const s = await store.load();
    assert.equal(s.notify, true);
    assert.equal(await store.save(s), false);
    assert.deepEqual(keys, ['harupet.notify.v1']);
  }
});
test('stalled read cannot clobber late state', async () => {
  let done;
  const keys = [];
  const store = createStore(
    {
      getItem: (k) =>
        k.includes('state')
          ? new Promise((resolve) => {
              done = resolve;
            })
          : '0',
      setItem: (k) => keys.push(k),
    },
    8,
  );
  const s = await store.load();
  done(JSON.stringify(fresh(date)));
  assert.equal(s.notify, false);
  await store.save(s);
  assert.deepEqual(keys, ['harupet.notify.v1']);
});
test('failed writes permit retry and rapid snapshots remain ordered', async () => {
  const values = [];
  let fail = true;
  const store = createStore({
    getItem: () => null,
    async setItem(k, v) {
      if (!k.includes('state')) return;
      if (fail) {
        fail = false;
        throw Error('disk full');
      }
      values.push(JSON.parse(v).runXp);
    },
  });
  const s = await store.load();
  assert.equal(await store.save(s), false);
  note(s, s.doneDate);
  const first = store.save(s);
  care(s, 'rest', s.doneDate);
  await Promise.all([first, store.save(s)]);
  assert.deepEqual(values, [10, 14]);
});
test('all 22 fallback forms differ, with distinct tap and blink frames', () => {
  const img = (id, opts) => JSON.stringify(Pixel.petSprite(id, opts).d);
  assert.equal(new Set(Object.keys(Pixel.FORMS).map((id) => img(id))).size, 22);
  assert.notEqual(img('cat2', { eyes: 'blink' }), img('cat2'));
  assert.notEqual(img('dog2', { pat: true }), img('dog2'));
});

import { sendPetNews } from '../src/share.js';
test('share uses the app deep link and sends the returned URL', async () => {
  let sent;
  const result = await sendPetNews('펫 소식', {
    makeLink: (path) => {
      assert.equal(path, 'intoss://haru-dot-pet');
      return 'https://example.invalid/pet';
    },
    sendMessage: ({ message }) => {
      sent = message;
    },
  });
  assert.equal(result.via, 'toss');
  assert.equal(sent, '펫 소식\nhttps://example.invalid/pet');
});
test('share failure falls back in order to deep link, clipboard, then manual text', async () => {
  const calls = [];
  const fail = (k) => () => {
    calls.push(k);
    throw Error(k);
  };
  const deps = { makeLink: fail('link'), sendMessage: fail('send'), copy: (text) => calls.push(text) };
  assert.equal((await sendPetNews('펫', deps)).via, 'clipboard');
  assert.deepEqual(calls, ['link', 'send', '펫\nintoss://haru-dot-pet']);
  deps.copy = fail('copy');
  assert.deepEqual(await sendPetNews('펫', deps), { via: 'manual', text: '펫\nintoss://haru-dot-pet' });
});
test('legacy advanced form stays selected when a lower missing stage unlocks', () => {
  const s = restore(
    JSON.stringify({
      ...fresh(date),
      v: 1,
      xp: 98,
      route: 'cat',
      form: 'cat3',
      unlocked: ['egg', 'blob', 'cat3'],
    }),
  );
  assert.ok(s.unlocked.includes('cat1')); // historical reconciliation
  assert.deepEqual(s.runStages, ['blob']);
  care(s, 'pet', date);
  assert.ok(s.runStages.includes('cat1')); // newly earned in the current egg
  assert.equal(s.form, 'cat3');
});

test('growth reports the current milestone and no target after the last stage', () => {
  const state = fresh(date);
  assert.equal(goal(state).targetXp, 15);
  Object.assign(state, { runXp: 60, form: 'blob', runStages: ['blob'], unlocked: ['egg', 'blob'] });
  assert.equal(goal(state).targetXp, 45);
  assert.equal(goal(state).percent, 100);
  assert.ok(chooseRoute(state, 'cat'));
  assert.equal(goal(state).targetXp, 100);
  assert.equal(goal(state).percent, 60);
  assert.equal(state.form, 'blob');
  Object.assign(state, { runXp: 480, runStages: ['blob', 'cat1', 'cat2', 'cat3', 'cat4'] });
  assert.equal(goal(state).targetXp, null);
});
