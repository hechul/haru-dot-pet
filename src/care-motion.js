/**
 * 돌보기 반응 애니메이션 프레임 계산 (192x144 방 캔버스 좌표계).
 * Scene이 매 프레임 이 값을 받아 펫 포즈와 픽셀 이펙트를 그린다.
 */
export const CARE_MS = Object.freeze({
  water: 2800,
  walk: 3400,
  rest: 3200,
  pet: 2600,
});

const STILL = Object.freeze({
  active: false,
  action: '',
  dx: 0,
  dy: 0,
  squash: 1,
  tilt: 0,
  flip: false,
  bowl: false,
  drops: Object.freeze([]),
  prints: Object.freeze([]),
  hearts: Object.freeze([]),
  zzz: Object.freeze([]),
  notes: Object.freeze([]),
});

export function careDuration(action) {
  return CARE_MS[action === 'restIdle' ? 'rest' : action] || 0;
}

export function markCare(previous, serial, action, now) {
  if (previous.serial === serial) return previous;
  const duration = careDuration(action);
  return {
    serial,
    action: duration ? action : '',
    since: duration && Number.isFinite(serial) ? now : null,
    until: duration && Number.isFinite(serial) ? now + duration : null,
  };
}

/** 진행도 0~1을 살짝 부드럽게 (픽셀 애니메이션은 계단식 그대로 사용) */
function easeInOut(p) {
  return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
}

function rise(from, until, elapsed) {
  if (elapsed < from || elapsed >= until) return null;
  return (elapsed - from) / (until - from);
}

function drop(x, y, from, until, elapsed, driftX, kind = 'drop') {
  const p = rise(from, until, elapsed);
  if (p === null) return [];
  return [{
    x: x + Math.round(driftX * p),
    y: y + Math.round(6 * p),
    kind,
    opacity: p < 0.72 ? 1 : p < 0.9 ? 0.6 : 0.3,
  }];
}

export function careFrame(action, elapsed, reduced = false) {
  const duration = careDuration(action);
  if (!duration || !Number.isFinite(elapsed) || elapsed < 0 || elapsed >= duration) return STILL;
  if (reduced) {
    return {
      ...STILL,
      active: true,
      action,
      bowl: action === 'water',
      hearts: action === 'pet' ? [{ x: 96, y: 78, kind: 'heart', opacity: 1 }] : [],
      zzz: action === 'rest' || action === 'restIdle'
        ? [{ x: 97, y: 96, size: 4, kind: 'z', opacity: 1 }]
        : [],
    };
  }

  if (action === 'rest' || action === 'restIdle') {
    // 천천히 숨쉬는 리듬 (2.4초 주기)
    const breath = Math.sin(elapsed / 1200 * Math.PI);
    const zzz = [0, 1].flatMap((i) => {
      const cycle = ((elapsed / 1400) + i * 0.5) % 1;
      if (cycle > 0.92) return [];
      return [{
        x: 95 + Math.round(cycle * 11) + i * 3,
        y: 98 - Math.round(cycle * 13),
        size: 3 + (i % 2),
        kind: 'z',
        opacity: cycle < 0.72 ? 1 : cycle < 0.88 ? 0.55 : 0.28,
      }];
    });
    return {
      ...STILL,
      active: true,
      action: 'rest',
      squash: 1 - (breath + 1) * 0.012,
      zzz,
    };
  }

  if (action === 'water') {
    const intro = Math.min(1, elapsed / 260);
    const sip = Math.sin(elapsed / 240);
    const head = Math.round((sip + 1) * 1.8 * intro);
    const drops = [
      ...drop(88, 102, 200, 640, elapsed, -4),
      ...drop(85, 104, 900, 1340, elapsed, -5),
      ...drop(90, 102, 1620, 2060, elapsed, -3),
      ...drop(86, 104, 2300, 2680, elapsed, -4),
    ];
    return {
      ...STILL,
      active: true,
      action: 'water',
      bowl: true,
      dx: -2,
      dy: head,
      tilt: -0.035 * intro,
      drops,
    };
  }

  if (action === 'walk') {
    // 좌우로 통통 — 190px 폭 안에서 22px 이동
    const swing = Math.sin(elapsed / 420);
    const dx = Math.round(swing * 17);
    const flip = Math.cos(elapsed / 420) < 0;
    const step = Math.abs(Math.sin(elapsed / 210));
    const prints = [0, 1, 2].flatMap((i) => {
      const p = rise(300 + i * 640, 1500 + i * 640, elapsed);
      if (p === null) return [];
      return [{
        x: Math.round(96 - swing * 17 + (i % 2 ? 9 : -11)),
        y: 125,
        kind: 'print',
        opacity: 0.95 - p * 0.45,
      }];
    });
    const notes = [0, 1].flatMap((i) => {
      const p = rise(500 + i * 900, 1500 + i * 900, elapsed);
      if (p === null) return [];
      return [{
        x: 96 + Math.round(p * 16) + i * 6,
        y: 76 - Math.round(p * 14),
        kind: 'note',
        opacity: p < 0.7 ? 1 : 0.5,
      }];
    });
    return {
      ...STILL,
      active: true,
      action: 'walk',
      dx,
      dy: step > 0.6 ? 1 : 0,
      flip,
      prints,
      notes,
    };
  }

  // 쓰다듬기 — 기분 좋게 흔들리고 하트가 피어오른다
  const wiggle = Math.sin(elapsed / 150) * easeInOut(Math.min(1, elapsed / 400));
  const hearts = [0, 1, 2, 3].flatMap((i) => {
    const p = rise(200 + i * 420, 1300 + i * 420, elapsed);
    if (p === null) return [];
    return [{
      x: 96 + (i % 2 ? 12 : -12) + Math.round(Math.sin((p + i) * 4) * 3),
      y: 88 - Math.round(p * 22),
      kind: 'heart',
      opacity: p < 0.68 ? 1 : p < 0.88 ? 0.6 : 0.3,
    }];
  });
  return {
    ...STILL,
    active: true,
    action: 'pet',
    tilt: (wiggle * 2.4 * Math.PI) / 180,
    squash: 1 + Math.abs(wiggle) * 0.02,
    hearts,
  };
}

/** 오늘 고른 돌보기가 '쉬기'면 하루 종일 쉬는 모습을 유지한다. */
export function restIdleFrame(elapsed) {
  return careFrame('restIdle', elapsed % CARE_MS.rest);
}
