import { Pixel } from "./pixel.js";

function ymd(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
export function today() { return ymd(new Date()); }
export function dayDiff(a, b) {
  var A = new Date(a + 'T00:00:00'), B = new Date(b + 'T00:00:00');
  return Math.round((B - A) / 86400000);
}

export function fresh(date = today()) {
  return {
    v: 1, name: '몽글이', start: date, xp: 0, aff: 10,
    mood: null, moodDate: null, form: 'egg', route: null,
    unlocked: ['egg'], decor: [],
    doneDate: date, done: {},
    streak: 0, lastCare: null,
    notify: true, pets: 0, seenRoute: false
  };
}

const xpGain = { water: 8, walk: 12, rest: 10, pet: 6 };
const affection = { water: 5, walk: 7, rest: 5, pet: 1.2 };
const moods = ['happy', 'soso', 'tired', 'angry'];

export function rollDay(state, date) {
  if (date <= state.doneDate) return false;
  if (dayDiff(state.lastCare, date) === 1) {
    state.streak += 1;
  } else {
    state.streak = 0;
    state.aff = Math.max(0, state.aff - 3);
  }
  state.doneDate = date;
  state.done = {};
  state.pets = 0;
  state.mood = null;
  return true;
}

export function care(state, key) {
  if (!Object.hasOwn(xpGain, key)) return false;
  if (key === 'pet' ? state.pets >= 12 : state.done[key]) return false;
  if (!state.done[key]) state.xp += xpGain[key];
  if (key === 'pet') state.pets++;
  state.done[key] = true;
  state.aff = Math.min(100, state.aff + affection[key]);
  state.lastCare = state.doneDate;
  state.streak = Math.max(1, state.streak);
  return true;
}

export function recordMood(state, mood, date) {
  if (!moods.includes(mood)) return false;
  state.mood = mood;
  if (state.moodDate >= date) return false;
  state.moodDate = date;
  state.xp += 4;
  state.aff = Math.min(100, state.aff + 3);
  return true;
}

export function unlockRewards(state) {
  const newly = Object.keys(Pixel.FORMS).filter(id =>
    Pixel.FORMS[id].xp <= state.xp && !state.unlocked.includes(id));
  const newDecor = Pixel.DECOR.filter(item =>
    item.xp <= state.xp && !state.decor.includes(item.id));
  state.unlocked.push(...newly);
  state.decor.push(...newDecor.map(item => item.id));
  return { newly, newDecor };
}

export function progress(value, route) {
  const xp = Number.isFinite(value) ? Math.max(0, value) : 0;
  const forms = Object.values(Pixel.FORMS)
    .filter(f => f.route === 'origin' || f.route === (route || 'cat'))
    .sort((a, b) => a.xp - b.xp);
  const index = forms.findIndex(form => form.xp > xp);
  if (index < 0) return { target: null, remaining: 0, percent: 100 };
  const next = forms[index];
  const prev = forms[index - 1]?.xp ?? 0;
  return {
    target: !route && next.route !== 'origin' ? '고양이/강아지' : next.name,
    remaining: next.xp - xp,
    percent: 100 * (xp - prev) / (next.xp - prev)
  };
}

export function restore(raw) {
  const state = fresh();
  if (!raw) return state;
  const data = JSON.parse(raw);
  if (!data || data.v !== 1) return state;
  for (const key of ['xp', 'aff', 'pets', 'streak']) {
    if (Number.isFinite(data[key])) state[key] = Math.max(0, data[key]);
  }
  state.aff = Math.min(100, state.aff);
  state.pets = Math.min(12, Math.floor(state.pets));
  for (const key of ['start', 'doneDate', 'moodDate', 'lastCare']) {
    if (typeof data[key] === 'string' && /^\d{4}-\d\d-\d\d$/.test(data[key]) &&
        Number.isFinite(dayDiff(data[key], today()))) state[key] = data[key];
  }
  if (typeof data.name === 'string' && data.name.trim()) state.name = data.name.trim().slice(0, 8);
  if (moods.includes(data.mood)) state.mood = data.mood;
  if (['cat', 'dog'].includes(data.route)) state.route = data.route;
  state.seenRoute = data.seenRoute === true;
  for (const key of Object.keys(xpGain)) {
    if (data.done?.[key] === true) state.done[key] = true;
  }
  if (Array.isArray(data.unlocked)) {
    for (const id of data.unlocked) {
      if (Object.hasOwn(Pixel.FORMS, id) && !state.unlocked.includes(id)) state.unlocked.push(id);
    }
  }
  unlockRewards(state);
  if (state.unlocked.includes(data.form)) state.form = data.form;
  return state;
}
