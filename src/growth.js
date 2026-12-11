import { PET_BLOB_XP, PET_ROUTE_XP, PET_ROUTES, PET_STAGE_XP } from './pixel.js';
import { CARE_XP, DAILY_MAX_XP, ENTRY_XP, forms, goal, shiftDay, today } from './state.js';

export const ROUTES = PET_ROUTES;
export const startingForms = ['egg', 'blob'];
const usualDays = ['약 1주', '약 11일~2주', '약 3주', '약 4주'];
const REFERENCE_PACE = ENTRY_XP + 3 * CARE_XP;

export function growthMilestones(s) {
  const choices = [
    { id: 'egg', label: forms.egg.name, xp: forms.egg.xp, time: '처음부터' },
    { id: 'blob', label: forms.blob.name, xp: PET_BLOB_XP, time: '첫날~2일 차' },
    { id: 'route', label: '새 친구 만나기', xp: PET_ROUTE_XP, time: '약 3일 차' },
    ...PET_STAGE_XP.map((xp, i) => {
      const id = s.route ? s.route + (i + 1) : 'stage' + (i + 1);
      const label = forms[id] ? (i + 1) + '단계 · ' + forms[id].name : (i + 1) + '단계';
      return { id, label, xp, time: usualDays[i] };
    }),
  ];
  const reached = ({ id }) => id === 'egg' || (id === 'route' ? Boolean(s.route) : s.runStages.includes(id));
  const nextId = choices.find((step) => !reached(step))?.id;
  return choices.map((step) => ({ ...step, reached: reached(step), next: step.id === nextId }));
}

export function growthProgress(s, date = today()) {
  const target = goal(s).targetXp;
  const remainingXp = target === null ? 0 : Math.max(0, Math.ceil(target - s.runXp));
  if (!remainingXp) return { remainingXp: 0, estimatedDays: null, minDays: 0, pace: null, paceLabel: '' };

  // Include skipped days, but never count the current incomplete day or days before adoption.
  let sampleDays = 0, sampleXp = 0;
  for (let offset = 1; offset <= 7; offset++) {
    const day = shiftDay(date, -offset);
    if (day < s.start) break;
    sampleDays++;
    const row = s.days[day];
    if (row) sampleXp += Math.min(DAILY_MAX_XP, (row.rewarded && row.memo ? ENTRY_XP : 0) + CARE_XP * row.care.length);
  }
  const hasRecentPace = sampleDays >= 3 && sampleXp > 0;
  const pace = hasRecentPace ? sampleXp / sampleDays : REFERENCE_PACE;
  return {
    remainingXp,
    estimatedDays: Math.ceil(remainingXp / pace),
    minDays: Math.ceil(remainingXp / DAILY_MAX_XP),
    pace,
    paceLabel: hasRecentPace ? '최근 ' + sampleDays + '일 활동 기준' : '매일 기록 한 번과 돌보기 세 번 기준',
  };
}
