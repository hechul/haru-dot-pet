export const REACTION_MS = 1200;

const STILL = Object.freeze({ active: false, lift: 0, tilt: 0, stars: [] });
const beats = [
  [0, 0, 0],
  [78, 5, -3],
  [155, 7, -2],
  [283, 1, 2],
  [350, 0, 0],
  [463, 3, 2],
  [553, 1, -1],
  [678, 0, 0],
];
const sparks = [
  { x: 61, y: 91, from: 48, until: 730, drift: -2, large: true },
  { x: 123, y: 72, from: 146, until: 1004, drift: 3, large: true },
  { x: 135, y: 105, from: 285, until: 1135, drift: 4, large: false },
];
const staticSparks = sparks.map(({ x, y, large }) => ({ x, y, large, opacity: 1 }));

export function markReaction(previous, serial, now) {
  if (previous.serial === serial) return previous;
  return { serial, since: Number.isFinite(serial) && serial > 0 ? now : null };
}

export function reactionFrame(elapsed, reduced = false) {
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed >= REACTION_MS) return STILL;
  if (reduced) return { active: true, lift: 0, tilt: 0, stars: staticSparks };
  let lift = 0;
  let tilt = 0;
  const next = beats.findIndex(([time]) => time > elapsed);
  if (next > 0) {
    const [from, oldLift, oldTilt] = beats[next - 1];
    const [until, newLift, newTilt] = beats[next];
    const p = (elapsed - from) / (until - from);
    const ease = p * p * (3 - 2 * p);
    lift = Math.round(oldLift + (newLift - oldLift) * ease);
    tilt = Math.round((oldTilt + (newTilt - oldTilt) * ease) * 2) / 2;
  }
  const stars = sparks.flatMap(({ x, y, from, until, drift, large }) => {
    if (elapsed < from || elapsed >= until) return [];
    const p = (elapsed - from) / (until - from);
    return [{
      x: x + Math.round(drift * p),
      y: y - Math.round(8 * p),
      large,
      opacity: p < 0.7 ? 1 : p < 0.86 ? 0.68 : 0.38,
    }];
  });
  return { active: true, lift, tilt: (tilt * Math.PI) / 180, stars };
}
