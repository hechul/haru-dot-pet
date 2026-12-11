import { Pixel, PET_BLOB_XP, PET_ROUTE_XP, PET_ROUTES, PET_STAGE_XP } from './pixel.js';
import { freshEconomy, rollEconomy, grantDailyCoins, addAdCoins, restoreEconomy, restoreThemes } from './economy.js';

export const moods = { happy: '기뻐요', soso: '평온해요', tired: '지쳤어요', angry: '속상해요' };
export const actions = { water: '물 마시기', walk: '산책', rest: '쉬기', pet: '쓰다듬기' };
export const forms = Pixel.FORMS;
export const limit = 100;
export const ENTRY_XP = 10;
export const CARE_XP = 4;
export const DAILY_MAX_XP = ENTRY_XP + CARE_XP;
export const STATE_VERSION = 7;
const routeIds = PET_ROUTES.map(({ id }) => id);
const allowedRoutes = new Set(routeIds);
const routeStages = (route) => PET_STAGE_XP.map((_, i) => route + (i + 1));
const lastStage = (route) => route + PET_STAGE_XP.length;
const runCandidates = (route) => ['blob', ...(route ? routeStages(route) : [])];

export function dateKey(d) {
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
}
export const today = () => dateKey(new Date());
function localDate(key) {
  return new Date(key + 'T12:00:00');
}
function validDate(key) {
  return typeof key === 'string' && /^\d{4}-\d\d-\d\d$/.test(key) && dateKey(localDate(key)) === key;
}
export function shiftDay(key, count) {
  const day = localDate(key);
  day.setDate(day.getDate() + count);
  return dateKey(day);
}
export function monthStart(key, delta = 0) {
  const day = localDate(key);
  return dateKey(new Date(day.getFullYear(), day.getMonth() + delta, 1, 12));
}
export function monthDays(key) {
  const first = monthStart(key);
  const end = monthStart(key, 1);
  const days = Array(localDate(first).getDay()).fill(null);
  for (let day = first; day < end; day = shiftDay(day, 1)) days.push(day);
  return days;
}

export function fresh(date = today()) {
  return {
    v: STATE_VERSION,
    name: '몽글이',
    runXp: 0,
    totalXp: 0,
    runStages: [],
    generation: 1,
    start: date,
    doneDate: date,
    route: null,
    form: 'egg',
    unlocked: ['egg'],
    streak: 0,
    lastCare: null,
    aff: 10,
    pets: 0,
    decor: [],
    notify: true,
    days: {},
    ...freshEconomy(date),
  };
}
function page(s, date) {
  return (s.days[date] ??= { memo: '', mood: null, rewarded: false, care: [] });
}
export function rollDay(s, date) {
  if (date <= s.doneDate) return false;
  if (s.lastCare !== shiftDay(date, -1)) s.streak = 0;
  s.doneDate = date;
  s.pets = 0;
  rollEconomy(s, date);
  return true;
}
export function currentRunForm(s) {
  return s.runStages.at(-1) ?? 'egg';
}

export function completedRoutes(s) {
  return routeIds.filter((route) => s.unlocked.includes(lastStage(route)));
}

export function canStartNewRun(s) {
  return Boolean(s.route && currentRunForm(s) === lastStage(s.route) && s.generation < Number.MAX_SAFE_INTEGER);
}

export function startNewRun(s) {
  if (!canStartNewRun(s)) return false;
  // Diary/care/coin/ad daily ledgers and lifetime collection are shared by every egg.
  s.runXp = 0;
  s.runStages = [];
  s.route = null;
  s.form = 'egg';
  s.generation++;
  return true;
}

function recordEligibleStages(s) {
  // Choosing a friend after stockpiling XP can grant several stages at once.
  // Keep the original wear mode for this whole transition.
  const wasWearingCurrentRun = s.form === currentRunForm(s);
  for (const id of runCandidates(s.route)) {
    if (s.runXp < forms[id].xp || s.runStages.includes(id)) continue;
    s.runStages.push(id);
    if (!s.unlocked.includes(id)) s.unlocked.push(id);
    if (wasWearingCurrentRun) s.form = id;
  }
}

function gain(s, xp) {
  s.totalXp = Math.max(s.totalXp, s.runXp) + xp;
  s.runXp += xp;
  recordEligibleStages(s);
}

export function chooseRoute(s, route) {
  if (s.runXp < PET_ROUTE_XP || s.route || !allowedRoutes.has(route)) return false;
  s.route = route;
  recordEligibleStages(s);
  return true;
}
export function saveEntry(s, date, mood, text) {
  if (typeof text !== 'string') return false;
  const memo = text.trim();
  if (!validDate(date) || date < s.doneDate || !Object.hasOwn(moods, mood) || !memo || memo.length > limit)
    return false;
  rollDay(s, date);
  const row = page(s, date);
  row.memo = memo;
  row.mood = mood;
  grantDailyCoins(s, date, 'entry');
  if (!row.rewarded) {
    row.rewarded = true;
    gain(s, ENTRY_XP);
  }
  return true;
}
export function care(s, key, date = today()) {
  if (!validDate(date) || date < s.doneDate || !Object.hasOwn(actions, key)) return false;
  rollDay(s, date);
  // Older saves can have several choices. Keep all of them, but do not pay
  // again on any date that already has activity or a paid care ledger entry.
  if (s.days[date]?.care.length || s.coinDays[date]?.care.length) return false;
  const row = page(s, date);
  row.care.push(key);
  grantDailyCoins(s, date, key);
  if (s.lastCare !== date) {
    s.streak = s.lastCare === shiftDay(date, -1) ? s.streak + 1 : 1;
    s.lastCare = date;
  }
  if (key === 'pet') s.pets++;
  s.aff = Math.min(100, s.aff + 2);
  gain(s, CARE_XP);
  return true;
}
export function rewardAd(s, date = today()) {
  if (!validDate(date) || date < s.doneDate) return false;
  rollDay(s, date);
  return addAdCoins(s, date);
}
export function journalStats(s, date = today()) {
  let day = s.days[date]?.memo ? date : shiftDay(date, -1);
  let streak = 0;
  while (s.days[day]?.memo) {
    streak++;
    day = shiftDay(day, -1);
  }
  const count = Object.values(s.days).filter((row) => row.memo).length;
  return { count, streak, postcard: count >= 1, jar: count >= 3, photo: streak >= 3 };
}
export function goal(s) {
  const options = [
    { id: 'blob', xp: PET_BLOB_XP },
    ...(s.route
      ? PET_STAGE_XP.map((xp, i) => ({ id: s.route + (i + 1), xp }))
      : [{ id: 'route', xp: PET_ROUTE_XP }]),
  ];
  const next = options.find((o) => !s.runStages.includes(o.id));
  if (!next) return { label: '모든 성장 완료', percent: 100, days: 0, targetXp: null };
  return {
    label: next.id === 'route' ? '새 친구 만나기' : forms[next.id].name,
    targetXp: next.xp,
    percent: Math.min(100, (100 * s.runXp) / next.xp),
    days: Math.max(0, Math.ceil((next.xp - s.runXp) / DAILY_MAX_XP)),
  };
}

function reconcileHistoricalGrowth(s) {
  // The v5 migration must still use the historical thresholds, not the new egg curve.
  const stages = [
    ['egg', 0], ['blob', 10],
    ...(s.route ? [70, 140, 240, 380].map((xp, i) => [s.route + (i + 1), xp]) : []),
  ];
  const previousLatest = stages.findLast(([id]) => s.unlocked.includes(id))?.[0];
  for (const [id, threshold] of stages) {
    if (s.runXp >= threshold && !s.unlocked.includes(id)) s.unlocked.push(id);
  }
  if (s.form === previousLatest) s.form = stages.findLast(([id]) => s.unlocked.includes(id))[0];
}

function migrateToRuns(s) {
  const final = s.route && lastStage(s.route);
  const grandfatherFinal = final && (s.runXp >= 380 || s.unlocked.includes(final));
  for (const id of runCandidates(s.route)) {
    if (!grandfatherFinal && s.runXp < forms[id].xp) continue;
    s.runStages.push(id);
    if (!s.unlocked.includes(id)) s.unlocked.push(id);
  }
}

function validateRunSnapshot(d) {
  const candidates = runCandidates(allowedRoutes.has(d.route) ? d.route : null);
  if (
    !Number.isSafeInteger(d.generation) || d.generation < 1 ||
    (d.route !== null && !allowedRoutes.has(d.route)) ||
    !Array.isArray(d.unlocked) || !d.unlocked.includes('egg') ||
    !d.unlocked.every((id) => typeof id === 'string' && Object.hasOwn(forms, id)) ||
    new Set(d.unlocked).size !== d.unlocked.length || !d.unlocked.includes(d.form) ||
    !Array.isArray(d.runStages) ||
    !d.runStages.every((id, i) => id === candidates[i] && d.unlocked.includes(id))
  ) throw Error('Invalid saved run');
}

export function restore(raw) {
  return restoreSnapshot(raw).state;
}

export function restoreSnapshot(raw) {
  if (raw === null || raw === undefined) return { state: fresh(), upgraded: false };
  const d = JSON.parse(raw);
  if (!Number.isInteger(d?.v) || d.v < 1 || d.v > STATE_VERSION || !validDate(d.doneDate))
    throw Error('Invalid saved progress');
  const legacyRun = d.v < STATE_VERSION;
  const runXp = legacyRun ? d.xp : d.runXp;
  const hasTotal = !legacyRun && Object.hasOwn(d, 'totalXp');
  const storedTotal = hasTotal ? d.totalXp : runXp;
  if (!Number.isFinite(runXp) || runXp < 0 || !Number.isFinite(storedTotal) || storedTotal < 0)
    throw Error('Invalid saved progress');
  if (!legacyRun) validateRunSnapshot(d);
  // Earlier eggs did not record a lifetime counter. Only count XP we still know.
  const totalXp = Math.max(runXp, storedTotal);
  const s = fresh(d.doneDate);
  Object.assign(s, {
    runXp,
    totalXp,
    name: typeof d.name === 'string' && d.name.trim() ? d.name.slice(0, 8) : s.name,
    start: validDate(d.start) ? d.start : s.start,
    route: allowedRoutes.has(d.route) ? d.route : null,
  });
  for (const k of ['aff', 'pets', 'streak']) if (Number.isFinite(d[k])) s[k] = d[k];
  s.lastCare = validDate(d.lastCare) ? d.lastCare : null;
  s.decor = Array.isArray(d.decor) ? d.decor.filter((x) => typeof x === 'string') : [];
  s.unlocked = [...new Set(['egg', ...(Array.isArray(d.unlocked) ? d.unlocked : []), d.form].filter((id) => Object.hasOwn(forms, id)))];
  if (s.unlocked.includes(d.form)) s.form = d.form;
  if (d.v === 1) {
    const row = page(s, s.doneDate);
    row.care = Object.keys(actions).filter((k) => d.done?.[k] === true);
    // The old mood award has already been paid. Let the first real memo fill this page.
    row.rewarded = d.moodDate === s.doneDate;
    if (row.rewarded && Object.hasOwn(moods, d.mood)) row.mood = d.mood;
  } else {
    if (!d.days || typeof d.days !== 'object' || Array.isArray(d.days)) throw Error('Invalid journal');
    for (const [key, row] of Object.entries(d.days)) {
      if (
        !validDate(key) ||
        typeof row?.memo !== 'string' ||
        typeof row.rewarded !== 'boolean' ||
        (row.mood !== null && !Object.hasOwn(moods, row.mood)) ||
        !Array.isArray(row.care)
      )
        throw Error('Invalid journal entry');
      s.days[key] = {
        memo: row.memo,
        mood: row.mood,
        rewarded: row.rewarded || !!row.memo,
        care: [...new Set(row.care.filter((k) => Object.hasOwn(actions, k)))],
      };
    }
  }
  restoreEconomy(s, d, validDate);
  restoreThemes(s, d);
  if (legacyRun) {
    if (d.v < 5) reconcileHistoricalGrowth(s);
    migrateToRuns(s);
  } else {
    s.generation = d.generation;
    s.runStages = [...d.runStages];
  }
  return { state: s, upgraded: legacyRun || !hasTotal || totalXp !== storedTotal };
}
