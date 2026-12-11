import { ITEMS, SLOTS } from './shop-catalog.js';

export const COIN_NAME = '별조각';
export const JOURNAL_COINS = 3;
export const CARE_COINS = 1;
export const AD_COINS = 10;
export const AD_LIMIT = 3;
export const CARE_KEYS = ['water', 'walk', 'rest', 'pet'];

const byId = new Map(ITEMS.map((item) => [item.id, item]));
export const findItem = (id) => byId.get(id);
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const amount = (value) => Number.isSafeInteger(value) && value >= 0;
const distinct = (list) => new Set(list).size === list.length;

export function freshEconomy(date) {
  return { coins: 0, items: [], placed: {}, coinDate: date, coinDays: {}, adDate: date, adCount: 0 };
}

function dayLedger(s, date) {
  return (s.coinDays[date] ??= { entry: false, care: [] });
}

export function rollEconomy(s, date) {
  if (date > s.coinDate) {
    s.coinDate = date;
    s.coinDays = {};
  }
  if (date > s.adDate) {
    s.adDate = date;
    s.adCount = 0;
  }
}

export function grantDailyCoins(s, date, action) {
  if (date !== s.coinDate) return false;
  if (action !== 'entry' && !CARE_KEYS.includes(action)) return false;
  const ledger = dayLedger(s, date);
  if (action === 'entry') {
    if (ledger.entry) return false;
    ledger.entry = true;
  } else {
    if (ledger.care.includes(action)) return false;
    ledger.care.push(action);
  }
  s.coins = Math.min(Number.MAX_SAFE_INTEGER, s.coins + (action === 'entry' ? JOURNAL_COINS : CARE_COINS));
  return true;
}

export function adsUsed(s, date) {
  if (date < s.adDate || date < s.doneDate) return AD_LIMIT;
  return date === s.adDate ? s.adCount : 0;
}

/** Only use after the SDK has confirmed a reward for this show. */
export function addAdCoins(s, date) {
  if (adsUsed(s, date) >= AD_LIMIT) return false;
  rollEconomy(s, date);
  s.adCount++;
  s.coins = Math.min(Number.MAX_SAFE_INTEGER, s.coins + AD_COINS);
  return true;
}

export function buyItem(s, id) {
  const item = findItem(id);
  if (!item || s.items.includes(id) || s.coins < item.price) return false;
  s.coins -= item.price;
  s.items = [...s.items, id];
  return true;
}

export function toggleItem(s, id) {
  const item = findItem(id);
  if (!item || !s.items.includes(id)) return false;
  const placed = { ...s.placed };
  if (placed[item.slot] === id) delete placed[item.slot];
  else placed[item.slot] = id;
  s.placed = placed;
  return true;
}

export function restoreEconomy(s, d, validDate) {
  if (d.v !== 3) {
    // Keep progress as-is. Don't issue points for rows or care already recorded
    // before the update. A legacy mood-only row may still earn its first memo reward.
    const row = s.days[s.doneDate];
    if (row) s.coinDays[s.doneDate] = { entry: !!row.memo, care: [...row.care] };
    return;
  }
  if (
    !amount(d.coins) || !Array.isArray(d.items) || !distinct(d.items) ||
    !d.items.every((id) => byId.has(id)) || !object(d.placed) ||
    !validDate(d.coinDate) || d.coinDate !== s.doneDate || !object(d.coinDays) ||
    !validDate(d.adDate) || d.adDate > s.doneDate || !amount(d.adCount) || d.adCount > AD_LIMIT
  ) throw Error('Invalid shop progress');

  const placed = {};
  for (const [slot, id] of Object.entries(d.placed)) {
    if (!Object.hasOwn(SLOTS, slot) || findItem(id)?.slot !== slot || !d.items.includes(id))
      throw Error('Invalid room arrangement');
    placed[slot] = id;
  }
  const coinDays = {};
  for (const [date, row] of Object.entries(d.coinDays)) {
    if (
      date !== d.coinDate || !object(row) || typeof row.entry !== 'boolean' ||
      !Array.isArray(row.care) || !distinct(row.care) || !row.care.every((id) => CARE_KEYS.includes(id))
    ) throw Error('Invalid coin history');
    coinDays[date] = { entry: row.entry, care: [...row.care] };
  }
  // The source journal also protects older rows if ledger flags are missing.
  const todayRow = s.days[s.doneDate];
  if (todayRow) {
    const ledger = (coinDays[d.coinDate] ??= { entry: false, care: [] });
    ledger.entry ||= !!todayRow.memo;
    ledger.care = [...new Set([...ledger.care, ...todayRow.care])];
  }
  Object.assign(s, { coins: d.coins, items: [...d.items], placed, coinDate: d.coinDate, coinDays, adDate: d.adDate, adCount: d.adCount });
}
