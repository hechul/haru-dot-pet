import test from 'node:test';
import assert from 'node:assert/strict';
import { journalDisplay, journalDraft, journalRewardText, journalSaveReason, journalTransition } from '../src/journal-display.js';

const written = { mood: 'happy', memo: '산책하며 봄을 보았어요.', rewarded: true, care: [] };
const next = (state, type, data = {}) => journalTransition(state, { type, ...data });

test('an empty journal starts as a form while a restored entry starts collapsed without inventing rewards', () => {
  assert.equal(journalDisplay(undefined).editing, true);
  assert.equal(journalDisplay({ mood: 'soso', memo: '  ' }).editing, true);
  const restored = journalDisplay(written);
  assert.equal(restored.editing, false);
  assert.deepEqual(restored.draft, { mood: 'happy', text: written.memo });
  assert.equal(journalRewardText(restored.reward), '');
});

test('save reasons check mood before trimmed text and leave unchanged edits disabled', () => {
  assert.equal(journalSaveReason({ mood: '', text: '' }), '기분을 골라 주세요');
  assert.equal(journalSaveReason({ mood: 'constructor', text: '안녕' }), '기분을 골라 주세요');
  assert.equal(journalSaveReason({ mood: 'happy', text: '  \n ' }), '한 줄을 적어 주세요');
  assert.equal(journalSaveReason(journalDraft(written), written), '바뀐 내용이 없어요.');
  assert.equal(journalSaveReason({ mood: 'happy', text: ' ' + written.memo + ' ' }, written), '바뀐 내용이 없어요.');
  assert.equal(journalSaveReason({ mood: 'soso', text: written.memo }, written), null);
  assert.equal(journalSaveReason({ mood: 'soso', text: '가'.repeat(101) }), '100자까지 적을 수 있어요.');
  assert.equal(journalSaveReason(journalDraft(written), written, true), '기기 날짜를 확인해 주세요.');
});

test('edit starts from the saved memo and cancel drops both unsaved mood and text', () => {
  const restored = journalDisplay(written);
  let draft = next(restored, 'edit', { row: written });
  assert.equal(draft.editing, true);
  assert.deepEqual(draft.draft, journalDraft(written));
  draft = next(draft, 'mood', { value: 'angry' });
  draft = next(draft, 'text', { value: '이것은 임시 문구예요.' });
  assert.equal(journalSaveReason(draft.draft, written), null);
  assert.deepEqual(next(draft, 'cancel', { row: written }), restored);
  assert.equal(written.mood, 'happy');
  assert.equal(written.memo, '산책하며 봄을 보았어요.');
});

test('an applied first save collapses, showing only actual positive rewards; edits do not duplicate its badge', () => {
  let state = next(journalDisplay(), 'mood', { value: 'happy' });
  state = next(state, 'text', { value: '  ' + written.memo + '\n' });
  state = next(state, 'saved', { id: 1, delta: { xp: 10, coins: 3 } });
  assert.equal(state.editing, false);
  assert.equal(state.draft.text, written.memo);
  assert.equal(journalRewardText(state.reward), '+10 XP · 별조각 +3');
  assert.deepEqual(next(state, 'saved', { id: 1, delta: { xp: 10, coins: 3 } }), state);
  state = next(state, 'persisted', { id: 1, saved: true });
  assert.equal(state.storage, 'device');
  state = next(state, 'edit', { row: written });
  state = next(state, 'text', { value: '새로운 한 줄이에요.' });
  state = next(state, 'saved', { id: 2, delta: { xp: 0, coins: 0 } });
  assert.equal(journalRewardText(state.reward), '+10 XP · 별조각 +3');
  assert.equal(state.storage, 'pending');
});

test('only the latest persistence result may mark a summary as device-saved or local-only', () => {
  let state = next(journalDisplay(), 'saved', { id: 1, delta: { xp: 0, coins: 3 } });
  state = next(state, 'edit', { row: written });
  state = next(state, 'saved', { id: 2, delta: { xp: -50, coins: NaN } });
  state = next(state, 'persisted', { id: 2, saved: false });
  const stale = next(state, 'persisted', { id: 1, saved: true });
  assert.equal(stale.storage, 'memory');
  assert.equal(stale.editing, false);
  assert.equal(stale.draft.text, written.memo);
  assert.equal(journalRewardText(stale.reward), '별조각 +3');
  assert.equal(journalRewardText({ xp: 10, coins: 0 }), '+10 XP');
  assert.equal(journalRewardText({ xp: -2, coins: '3' }), '');
});
