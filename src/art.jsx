import React, { useEffect, useRef } from 'react';
import { Pixel } from './pixel.js';
import { drawPlacedItems } from './shop-catalog.js';
import { DEFAULT_THEME, themeArt } from './room-themes.js';
import { markReaction, reactionFrame } from './pet-reactions.js';
import { careFrame, markCare, restIdleFrame } from './care-motion.js';

// Each row is a row of square pixels. Digit 2 uses the contrasting highlight.
const glyphs = {
  lock: ['0011100', '0100010', '0100010', '1111111', '1110111', '1110111', '1111111'],
  happy: ['00111100', '01111110', '11211211', '11111111', '11011011', '01100110', '00111100'],
  soso: ['00111100', '01111110', '11211211', '11111111', '11122111', '01111110', '00111100'],
  tired: ['00111100', '01111110', '12211221', '11111111', '11102111', '01111110', '00111100'],
  angry: ['00111100', '01111110', '12111121', '11211211', '11122111', '01211210', '00111100'],
  water: ['0001000', '0011100', '0011100', '0111110', '1121111', '1121111', '0111110'],
  walk: ['0000011', '0000111', '0011110', '0111210', '0112100', '0011000', '0110000'],
  rest: ['0011100', '0110000', '1100000', '1100000', '1100010', '0111110', '0011100'],
  pet: ['0110110', '1211121', '1111111', '0111110', '0011100', '0001000'],
  calendar: ['0100010', '1111111', '1000001', '1111111', '1020201', '1020201', '1111111'],
  settings: ['0011100', '0111110', '1100011', '1102011', '1100011', '0111110', '0011100'],
  book: ['1110111', '1211121', '1211121', '1211121', '1111111', '0001000'],
  shop: ['0011100', '0100010', '1111111', '1200011', '1200021', '1222221', '1111111'],
  pen: ['0000011', '0000121', '0001110', '0011100', '0111000', '0110000', '1100000'],
  jar: ['0011100', '0012100', '0111110', '1102011', '1022201', '1102011', '0111110'],
  postcard: ['11111111', '12211121', '11121111', '12112111', '11111111'],
  photo: ['1111111', '1222221', '1221221', '1211121', '1111111', '1222221', '1111111'],
};
export const tones = { happy: '#d39a43', soso: '#78987a', tired: '#9688ad', angry: '#cb806a' };
export function Glyph({ id, size = 22 }) {
  const rows = glyphs[id];
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges">
      {rows.flatMap((row, y) =>
        Array.from(row, (v, x) =>
          v === '0' ? null : (
            <rect
              key={x + ',' + y}
              x={x}
              y={y}
              width="1"
              height="1"
              fill={v === '2' ? (tones[id] ? '#534039' : '#dfb76e') : tones[id] || 'currentColor'}
            />
          ),
        ),
      )}
    </svg>
  );
}
const images = new Map();
function imageFor(id) {
  const name = (id === 'blob' ? 'baby' : id) + '.png';
  if (!__DIARY_ART__.includes(name)) return null;
  if (!images.has(name)) {
    const image = new Image();
    image.src = '/art/diary/' + name;
    images.set(name, image);
  }
  return images.get(name);
}
function paintStars(ctx, stars) {
  if (!stars.length) return;
  ctx.save();
  for (const { x, y, large, opacity } of stars) {
    ctx.globalAlpha = opacity;
    ctx.fillStyle = '#b7814a';
    ctx.fillRect(x - 2, y, 5, 1);
    ctx.fillRect(x, y - 2, 1, 5);
    ctx.fillStyle = '#ffe4a2';
    ctx.fillRect(x - 1, y, 3, 1);
    ctx.fillRect(x, y - 1, 1, 3);
    ctx.fillStyle = '#fff0c1';
    ctx.fillRect(x, y, 1, 1);
    if (large) {
      ctx.fillStyle = '#efca83';
      ctx.fillRect(x + 3, y - 2, 1, 1);
    }
  }
  ctx.restore();
}

function paintEmptyRoom(ctx) {
  for (const [ink, x, y, w, h] of [
    ['#f5dfbd', 0, 0, 192, 94], ['#d5ac80', 0, 94, 192, 50],
    ['#a97952', 0, 92, 192, 2], ['#b2835c', 46, 13, 97, 49],
    ['#dfbb90', 48, 15, 93, 45], ['#e9dfbf', 51, 18, 87, 39],
    ['#b48c63', 94, 18, 3, 39], ['#b48c63', 51, 35, 87, 3], ['#a97952', 44, 62, 100, 4],
  ]) {
    ctx.fillStyle = ink;
    ctx.fillRect(x, y, w, h);
  }
  ctx.fillStyle = '#bd9168';
  for (let y = 103; y < 144; y += 10) ctx.fillRect(0, y, 192, 1);
}

export function Scene({
  form, mood, stats, reaction, placed, theme = DEFAULT_THEME,
  portrait = false, decorative = false, care = '', carePulse = null,
}) {
  const canvas = useRef(null);
  const reactionClock = useRef({ serial: reaction, since: null });
  const careClock = useRef({ serial: null, action: '', since: null, until: null });
  useEffect(() => {
    if (portrait) return;
    reactionClock.current = markReaction(reactionClock.current, reaction, performance.now());
  }, [reaction, portrait]);
  useEffect(() => {
    if (portrait || !carePulse) return;
    careClock.current = markCare(careClock.current, carePulse.serial, carePulse.action, performance.now());
  }, [carePulse, portrait]);
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const roomImage = portrait ? null : imageFor(themeArt(theme));
    const petImage = imageFor(form);
    let lastPaint = -Infinity;
    let frame;
    function paint(now) {
      try {
        drawFrame(now);
      } catch {
        // 한 프레임이 실패해도 다음 프레임을 이어 그려, 캔버스가 이전 펫에 멈춰 있지 않게 한다.
        if (!portrait) frame = requestAnimationFrame(paint);
      }
    }
    function drawFrame(now) {
      const since = reactionClock.current.since;
      const reactionMotion = reactionFrame(portrait || since === null ? Infinity : now - since, reduced.matches);
      const state = portrait ? null : careClock.current;
      const careMotion = portrait ? null : careFrame(state?.action, state?.since == null ? Infinity : now - state.since, reduced.matches);
      const resting = !portrait && !careMotion?.active && care === 'rest' && form !== 'egg';
      const idleRest = resting ? restIdleFrame(now) : null;
      const motionCare = careMotion?.active ? careMotion : idleRest;
      const transient = Boolean(careMotion?.active);
      const active = reactionMotion.active || transient;
      const wasActive = ctx.canvas.dataset.reacting === 'true';
      const minFrameDelay = transient && !reduced.matches ? 16
        : idleRest && !reduced.matches ? 120
          : active && !reduced.matches ? 32
            : 100;
      if (
        (petImage && !petImage.complete) ||
        (active === wasActive && now - lastPaint < minFrameDelay)
      ) {
        frame = requestAnimationFrame(paint);
        return;
      }
      lastPaint = now;
      const t = reduced.matches || portrait ? 0 : now;
      if (active !== wasActive) {
        if (active) ctx.canvas.dataset.reacting = 'true';
        else delete ctx.canvas.dataset.reacting;
      }
      const showRest = Boolean(motionCare && motionCare.action === 'rest');
      ctx.canvas.dataset.care = motionCare?.action || '';
      ctx.canvas.dataset.resting = showRest ? 'true' : '';
      const restImage = showRest ? imageFor((form === 'blob' ? 'baby' : form) + '-rest') : null;
      const spriteImage = restImage?.naturalWidth ? restImage : petImage;
      const bob = t && !active ? Math.floor(t / 750) % 2 : 0;
      const dx = motionCare?.dx || 0;
      const dy = motionCare?.dy || 0;
      const squash = motionCare?.squash || 1;
      const tilt = motionCare?.tilt || 0;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      if (!portrait) {
        if (roomImage?.naturalWidth) ctx.drawImage(roomImage, 0, 0, 192, 144);
        else paintEmptyRoom(ctx);
        const moodLight = { happy: '#ffcb5529', soso: '#819e7529', tired: '#5a589a35', angry: '#859eb43d' }[
          mood
        ];
        if (moodLight) {
          const light = ctx.createLinearGradient(0, 72, 0, 144);
          light.addColorStop(0, 'transparent');
          light.addColorStop(1, moodLight);
          ctx.fillStyle = light;
          ctx.fillRect(0, 72, 192, 72);
        }
        for (const [key, x, y] of [
          ['postcard', 24, 65],
          ['jar', 147, 103],
          ['photo', 151, 42],
        ]) {
          if (!stats?.[key]) continue;
          glyphs[key].forEach((row, dy2) =>
            Array.from(row).forEach((v, dx2) => {
              if (v !== '0') {
                ctx.fillStyle = v === '1' ? '#95714e' : '#ffe4a2';
                ctx.fillRect(x + dx2 * 2, y + dy2 * 2, 2, 2);
              }
            }),
          );
        }
        if (placed) drawPlacedItems(ctx, placed);
      }
      // --- 그림자 ---
      if (!portrait) {
        ctx.fillStyle = '#704d393d';
        const wide = showRest ? 82 : form === 'egg' ? 26 : form === 'blob' ? 32 : 42;
        const lift = reactionMotion.lift || 0;
        const shadowWidth = wide - lift;
        const shadowLeft = 96 - Math.floor(shadowWidth / 2) + dx;
        [7, 3, 0, 0, 3, 7].forEach((inset, row) => {
          ctx.fillRect(shadowLeft + inset + row, 120 + row, shadowWidth - inset * 2, 1);
        });
      }
      // --- 펫 ---
      const x = portrait ? 0 : 64 + dx;
      const y = portrait ? 0 : 66 - reactionMotion.lift - dy - bob;
      ctx.save();
      if (!portrait && motionCare?.flip) {
        ctx.translate(192, 0);
        ctx.scale(-1, 1);
      }
      if (!portrait && (squash !== 1 || tilt)) {
        ctx.translate(96, 124 - reactionMotion.lift);
        if (tilt) ctx.rotate(tilt);
        if (squash !== 1) ctx.scale(1, squash);
        ctx.translate(-96, -124 + reactionMotion.lift);
      }
      if (spriteImage?.naturalWidth) ctx.drawImage(spriteImage, x, y, 64, 64);
      else if (!showRest)
        Pixel.petSprite(form, {
          eyes: active ? 'happy' : t && t % 3300 < 160 ? 'blink' : mood === 'tired' ? 'sleepy' : 'open',
          tail: Math.floor(t / 330) % 3,
          ear: bob,
          pat: active,
          bob,
        }).paint(ctx, x, portrait ? 3 : y - 7, 1.6);
      else ctx.drawImage(petImage, x, y, 64, 64);
      ctx.restore();
      // --- 돌보기 이펙트 ---
      if (motionCare?.bowl || (!motionCare?.active && care === 'water' && form !== 'egg')) {
        drawBowl(ctx, 72, 113);
      }
      for (const print of motionCare?.prints || []) drawPrint(ctx, print);
      for (const note of motionCare?.notes || []) drawNote(ctx, note);
      for (const dropItem of motionCare?.drops || []) drawDrop(ctx, dropItem.x + dx, dropItem.y, dropItem.opacity);
      for (const heart of motionCare?.hearts || []) drawHeart(ctx, heart.x + dx, heart.y, heart.opacity);
      for (const z of motionCare?.zzz || []) drawZzz(ctx, z.x + dx, z.y, z.size, z.opacity);
      if (!portrait) paintStars(ctx, reactionMotion.stars);
      if (!portrait && !motionCare?.active && (reactionMotion.active || mood)) {
        const face = glyphs[reactionMotion.active ? 'pet' : mood];
        const bubbleX = x + 64 + (motionCare?.flip ? -14 : 0);
        const bubbleY = 78 - dy;
        ctx.fillStyle = '#fff5d9';
        ctx.fillRect(bubbleX, bubbleY, 14, 12);
        ctx.fillRect(bubbleX + 2, bubbleY + 12, 3, 2);
        face.forEach((row, dy2) =>
          Array.from(row).forEach((v, dx2) => {
            if (v !== '0') {
              ctx.fillStyle = v === '2' ? '#644735' : reactionMotion.active ? '#de967d' : tones[mood];
              ctx.fillRect(bubbleX + 3 + dx2, bubbleY + 3 + dy2, 1, 1);
            }
          }),
        );
      }
      if (!portrait) frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [form, mood, stats?.postcard, stats?.photo, stats?.jar, placed, theme, portrait, care, carePulse]);
  return (
    <canvas
      ref={canvas}
      width={portrait ? 64 : 192}
      height={portrait ? 64 : 144}
      data-room-theme={portrait ? undefined : theme}
      data-room-items={portrait ? undefined : Object.values(placed || {}).join(' ')}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : Pixel.FORMS[form].name + (portrait ? '' : '의 방')}
    />
  );
}

/* --- 돌보기 픽셀 이펙트 --- */
function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function stamp(ctx, x, y, rows, palette) {
  ctx.fillStyle = palette['#'] || '#4a3228';
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '.') continue;
      const color = palette[ch];
      if (color) { ctx.fillStyle = color; ctx.fillRect(x + i, y + j, 1, 1); }
    }
  });
}

function stampOutlined(ctx, x, y, rows, palette, ink = '#4a3228') {
  ctx.fillStyle = ink;
  for (let j = -1; j <= rows.length; j++) {
    for (let i = -1; i <= rows[0].length; i++) {
      let near = false;
      for (let dj = -1; dj <= 1 && !near; dj++) {
        for (let di = -1; di <= 1 && !near; di++) {
          const r = rows[j + dj];
          if (r && r[i + di] && r[i + di] !== '.') near = true;
        }
      }
      if (near) ctx.fillRect(x + i, y + j, 1, 1);
    }
  }
  stamp(ctx, x, y, rows, palette);
}

const Z_ROWS = ['#####', '...##', '..##.', '.##..', '#####'];
const HEART_ROWS = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];
const DROP_ROWS = ['..#..', '.###.', '#####', '#####', '.###.', '..#..'];
const PRINT_ROWS = ['..#...#..', '..#...#..', '..#####..', '.#######.', '.#######.'];
const BOWL_ROWS = [
  '..################..',
  '.#wwwwwwwwwwwwwwww#.',
  '.#wwwwwwwwwwwwwwww#.',
  '.#lllllllllllllllll#',
  '.#cccccccccccccccc#.',
  '..#cccccccccccccc#..',
  '..#cccccccccccccc#..',
  '...##############...',
];
const BOWL_PALETTE = { '#': '#4a3228', w: '#6fb2c4', l: '#b8e4ec', c: '#f0d9b2' };
const Z_PALETTE = { '#': '#fff8e6' };
const HEART_PALETTE = { '#': '#f2a89b' };
const DROP_PALETTE = { '#': '#7fc2d2' };
const PRINT_PALETTE = { '#': '#7a4d2c' };

function drawZzz(ctx, x, y, size, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  stamp(ctx, x + 1, y + 1, Z_ROWS, { '#': '#7d5a44' });
  stamp(ctx, x, y, Z_ROWS, Z_PALETTE);
  void size;
  ctx.restore();
}

function drawHeart(ctx, x, y, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  stampOutlined(ctx, x, y, HEART_ROWS, HEART_PALETTE, '#b9705f');
  px(ctx, x + 2, y + 1, 2, 1, '#ffd9cf');
  ctx.restore();
}

function drawDrop(ctx, x, y, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  stampOutlined(ctx, x, y, DROP_ROWS, DROP_PALETTE, '#4c7f8c');
  px(ctx, x + 2, y + 2, 1, 1, '#e2f4f8');
  ctx.restore();
}

function drawNote(ctx, x, y, opacity) {
  ctx.save();
  ctx.globalAlpha = opacity;
  px(ctx, x + 3, y, 1, 5, '#8a6448');
  px(ctx, x + 4, y, 2, 1, '#8a6448');
  px(ctx, x + 5, y + 1, 1, 2, '#8a6448');
  px(ctx, x + 1, y + 4, 3, 2, '#e0b06a');
  ctx.restore();
}

function drawPrint(ctx, print) {
  ctx.save();
  ctx.globalAlpha = print.opacity;
  stamp(ctx, print.x, print.y, PRINT_ROWS, PRINT_PALETTE);
  ctx.restore();
}

const BOWL2_ROWS = [
  '...##########...',
  '.##wwwwwwwwww##.',
  '.#wllllllllllw#.',
  '.#wwwwwwwwwwww #.'.replace(' ', ''),
  '.#cccccccccccc#.',
  '..#cccccccccc#..',
  '...#cccccccc#...',
  '....########....',
];
const BOWL2_PALETTE = { '#': '#46281a', w: '#5fa8bd', l: '#b8e4ec', c: '#c9794f' };

function drawBowl(ctx, x, y) {
  // 물그릇 — 둥근 사발에 물이 담긴 모습
  stamp(ctx, x, y, BOWL2_ROWS, BOWL2_PALETTE);
  px(ctx, x + 3, y + 7, 10, 1, '#8f5030');
  px(ctx, x + 4, y + 1, 3, 1, '#e8f7fa');
  px(ctx, x + 2, y + 4, 2, 1, '#e8b98a');
}
