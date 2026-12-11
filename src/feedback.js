// Presentation only. All XP, coins and unlocks come from the existing game state.
export const REWARD_CHIP_MS = 1200;

export function feedbackSnapshot({ xp, coins, unlocked, route }) {
  return { xp, coins, unlocked: new Set(unlocked), route };
}

export function feedbackFor(before, after, source) {
  const delta = { xp: Math.max(0, after.xp - before.xp), coins: Math.max(0, after.coins - before.coins) };
  const opened = after.unlocked.filter((id) => !before.unlocked.has(id));
  let milestone = null;
  if (source === 'route' && !before.route && after.route) {
    const form = after.form.startsWith(after.route) ? after.form : after.route + '1';
    milestone = { kind: 'friend', form, firstForm: after.route + '1' };
  } else if ((source === 'care' || source === 'journal') && opened.length) {
    milestone = { kind: 'evolve', form: opened.at(-1) };
  }
  return { delta, milestone };
}

export function stackRewardChip(previous, delta, now) {
  if (!(delta.xp > 0 || delta.coins > 0)) return previous;
  const active = previous && previous.until > now ? previous : { xp: 0, coins: 0 };
  return { xp: active.xp + delta.xp, coins: active.coins + delta.coins, until: now + REWARD_CHIP_MS };
}

export function describeReward({ xp, coins }, currencyName) {
  return [xp > 0 ? '+' + xp + ' XP' : '', coins > 0 ? currencyName + ' +' + coins : ''].filter(Boolean).join(' · ');
}
