import { PET_BLOB_XP, PET_ROUTE_XP, PET_ROUTES, PET_STAGE_XP } from './pixel.js';
import { forms, goal } from './state.js';

export const ROUTES = PET_ROUTES;
export const startingForms = ['egg', 'blob'];
export function growthMilestones(s) {
  const choices = [
    { id: 'egg', label: forms.egg.name, xp: forms.egg.xp },
    { id: 'blob', label: forms.blob.name, xp: PET_BLOB_XP },
    { id: 'route', label: '새 친구 만나기', xp: PET_ROUTE_XP },
    ...PET_STAGE_XP.map((xp, i) => {
      const id = s.route ? s.route + (i + 1) : 'stage' + (i + 1);
      const label = forms[id] ? (i + 1) + '단계 · ' + forms[id].name : (i + 1) + '단계';
      return { id, label, xp };
    }),
  ];
  const reached = ({ id }) => id === 'egg' || (id === 'route' ? Boolean(s.route) : s.runStages.includes(id));
  const nextId = choices.find((step) => !reached(step))?.id;
  return choices.map((step) => ({ ...step, reached: reached(step), next: step.id === nextId }));
}

export function growthProgress(s) {
  const target = goal(s).targetXp;
  return { remainingXp: target === null ? 0 : Math.max(0, Math.ceil(target - s.runXp)) };
}
