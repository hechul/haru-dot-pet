import { COIN_NAME } from './economy.js';
import { describeReward } from './feedback.js';
import { limit, moods } from './state.js';

const hasMood = (mood) => Object.hasOwn(moods, mood ?? '');
const rewardAmount = (value) => Number.isSafeInteger(value) && value > 0 ? value : 0;

export function journalDraft(row) {
  return {
    mood: hasMood(row?.mood) ? row.mood : '',
    text: typeof row?.memo === 'string' ? row.memo : '',
  };
}

export function journalSaveReason(draft, row, disabled = false) {
  if (disabled) return '기기 날짜를 확인해 주세요.';
  if (!hasMood(draft.mood)) return '기분을 골라 주세요';
  const memo = draft.text.trim();
  if (!memo) return '한 줄을 적어 주세요';
  if (memo.length > limit) return `${limit}자까지 적을 수 있어요.`;
  if (memo === row?.memo && draft.mood === row?.mood) return '바뀐 내용이 없어요.';
  return null;
}

export function journalDisplay(row) {
  const draft = journalDraft(row);
  return {
    editing: !draft.text.trim(),
    draft,
    reward: { xp: 0, coins: 0 },
    saveId: 0,
    storage: null,
  };
}

export function journalTransition(state, action) {
  switch (action.type) {
    case 'edit':
      return { ...state, editing: true, draft: journalDraft(action.row) };
    case 'cancel':
      return { ...state, editing: false, draft: journalDraft(action.row) };
    case 'mood':
      return { ...state, draft: { ...state.draft, mood: action.value } };
    case 'text':
      return { ...state, draft: { ...state.draft, text: action.value } };
    case 'saved':
      if (!state.editing || action.id <= state.saveId) return state;
      return {
        ...state,
        editing: false,
        saveId: action.id,
        storage: 'pending',
        draft: { ...state.draft, text: state.draft.text.trim() },
        // A normal edit has zero delta. Keep the earlier badge without paying it twice.
        reward: {
          xp: state.reward.xp + rewardAmount(action.delta?.xp),
          coins: state.reward.coins + rewardAmount(action.delta?.coins),
        },
      };
    case 'persisted':
      if (action.id !== state.saveId || state.storage !== 'pending') return state;
      return { ...state, storage: action.saved === true ? 'device' : 'memory' };
    default:
      return state;
  }
}

export function journalRewardText({ xp, coins }) {
  return describeReward({ xp: rewardAmount(xp), coins: rewardAmount(coins) }, COIN_NAME);
}
