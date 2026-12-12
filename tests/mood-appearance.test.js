import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ROOM_THEMES } from '../src/room-themes.js';
import { care, fresh, restoreSnapshot, saveEntry } from '../src/state.js';

const src = new URL('../src/', import.meta.url);
const read = (name) => readFileSync(new URL(name, src), 'utf8');
const style = read('style.css');
const archive = read('archive-ui.css');
const journal = read('journal-ui.css');
const growthUi = read('growth-ui.jsx');

const moodIds = ['happy', 'soso', 'tired', 'angry'];
const block = (id) => {
  const start = style.indexOf('main[data-theme="' + id + "\"] {");
  assert.ok(start > -1, 'missing theme block ' + id);
  return style.slice(start, style.indexOf('\n}', start));
};
const token = (id, mood) => block(id).match(new RegExp('--mood-' + mood + '-bg:\\s*([^;]+);'))?.[1].trim();

for (const { id } of ROOM_THEMES) {
  test(id + ' 테마는 감정마다 다른 색을 가진다', () => {
    const values = moodIds.map((mood) => token(id, mood));
    for (const [index, value] of values.entries()) {
      assert.ok(value, id + ' has no --mood-' + moodIds[index] + '-bg');
    }
    assert.equal(new Set(values).size, 4, id + ' mood colours repeat: ' + values.join(' / '));
  });
}

test('기분 마다 쓰는 색 이름이 한 곳에서 정해진다', () => {
  for (const mood of moodIds) {
    assert.match(style, new RegExp("\\[data-mood='" + mood + "'\\]\\s*\\{[^}]*--mood-bg:\\s*var\\(--mood-" + mood + '-bg'));
  }
});

test('기분 모아보기의 달력·요약·선택한 날이 모두 그 색을 쓴다', () => {
  assert.match(archive, /\.calendar button\[data-mood\]\s*\{[^}]*background:\s*var\(--mood-bg\)/);
  assert.match(archive, /\.mood-summary > span\s*\{[^}]*background:\s*var\(--mood-bg\)/);
  assert.match(archive, /\.paper\[data-mood\]\s*\{[^}]*background:\s*var\(--mood-bg\)/);
  // 밝은 기분 색 위의 글자는 주제와 무관하게 어두운 잉크를 쓴다.
  assert.match(archive, /\.calendar button\[data-mood\]\s*\{[^}]*color:\s*#/);
  assert.match(archive, /\.paper\[data-mood\]\s*\{[^}]*color:\s*#/);
});

test('오늘 화면에서 고른 기분 칩도 그 감정 색으로 칠한다', () => {
  assert.match(journal, /\.moods button\[data-mood\]\[aria-pressed='true'\]\s*\{[^}]*background:\s*var\(--mood-bg\)/);
});

test('도감은 지금 입은 모습과 키우는 중인 모습을 나눠 보여 준다', () => {
  assert.match(growthUi, /지금 모습 · <strong>\{worn\.name\}<\/strong>/);
  assert.match(growthUi, /키우는 중 · <strong>\{growing\.name\}<\/strong>/);
  // 지금 입은 모습의 갈래가 접혀 있으면 바꾼 펫이 안 보이므로 함께 펼친다.
  assert.match(growthUi, /open=\{group\.id === s\.route \|\| group\.id === wornRoute\?\.id\}/);
});

const day = '2026-12-12';
const worn = {
  ...fresh(day),
  runXp: 100, totalXp: 1260, runStages: ['blob', 'cat1'], generation: 3,
  route: 'cat', form: 'dog2',
  unlocked: ['egg', 'blob', 'cat1', 'cat2', 'dog1', 'dog2'],
};

test('도감에서 바꾼 모습은 저장하고 다시 읽어도 그대로다', () => {
  const saved = JSON.parse(JSON.stringify(worn));
  const { state, upgraded } = restoreSnapshot(JSON.stringify(saved));
  assert.equal(state.form, 'dog2');
  assert.equal(state.route, 'cat');
  assert.equal(upgraded, false);
});

test('다른 갈래의 모습을 입고 있어도 오늘 기록·돌보기가 그 모습을 되돌리지 않는다', () => {
  const state = structuredClone(worn);
  assert.equal(saveEntry(state, day, 'soso', '오늘의 한 줄'), true);
  assert.equal(care(state, 'walk', day), true);
  // 고양이 회차가 XP를 받아도 입고 있는 강아지 모습은 그대로다.
  assert.equal(state.runXp, 114);
  assert.deepEqual(state.runStages, ['blob', 'cat1']);
  assert.equal(state.form, 'dog2');
  assert.equal(restoreSnapshot(JSON.stringify(state)).state.form, 'dog2');
});

test('키우는 모습을 입고 있으면 진화한 단계가 그대로 반영된다', () => {
  const state = structuredClone({
    ...worn, form: 'blob', runXp: 96, runStages: ['blob'], unlocked: ['egg', 'blob', 'cat1', 'dog1', 'dog2'],
  });
  assert.equal(care(state, 'water', day), true);
  assert.equal(state.form, 'cat1');
  assert.equal(state.unlocked.includes('cat1'), true);
});
