import React, { useEffect, useRef } from 'react';
import { Pixel } from './pixel.js';
import { drawPlacedItems } from './shop-catalog.js';
import { DEFAULT_THEME, themeArt } from './room-themes.js';
import { markReaction, reactionFrame } from './pet-reactions.js';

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

export function Scene({ form, mood, stats, reaction, placed, theme = DEFAULT_THEME, portrait = false, decorative = false }) {
  const canvas = useRef(null);
  const reactionClock = useRef({ serial: reaction, since: null });
  useEffect(() => {
    if (portrait) return;
    reactionClock.current = markReaction(reactionClock.current, reaction, performance.now());
  }, [reaction, portrait]);
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const roomImage = portrait ? null : imageFor(themeArt(theme));
    const petImage = imageFor(form);
    let lastPaint = -Infinity;
    let frame;
    function paint(now) {
      const since = reactionClock.current.since;
      const motion = reactionFrame(portrait || since === null ? Infinity : now - since, reduced.matches);
      const wasActive = ctx.canvas.dataset.reacting === 'true';
      const minFrameDelay = motion.active && !reduced.matches ? 32 : 100;
      if (
        (roomImage && !roomImage.complete) ||
        (petImage && !petImage.complete) ||
        (motion.active === wasActive && now - lastPaint < minFrameDelay)
      ) {
        frame = requestAnimationFrame(paint);
        return;
      }
      lastPaint = now;
      const t = reduced.matches || portrait ? 0 : now;
      const active = motion.active;
      if (active !== wasActive) {
        if (active) ctx.canvas.dataset.reacting = 'true';
        else delete ctx.canvas.dataset.reacting;
      }
      const bob = t && !active ? Math.floor(t / 750) % 2 : 0;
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
          glyphs[key].forEach((row, dy) =>
            Array.from(row).forEach((v, dx) => {
              if (v !== '0') {
                ctx.fillStyle = v === '1' ? '#95714e' : '#ffe4a2';
                ctx.fillRect(x + dx * 2, y + dy * 2, 2, 2);
              }
            }),
          );
        }
        if (placed) drawPlacedItems(ctx, placed);
        ctx.fillStyle = '#704d393d';
        const shadowWidth = (form === 'egg' ? 26 : form === 'blob' ? 32 : 42) - motion.lift;
        const shadowLeft = 99 - Math.floor(shadowWidth / 2);
        [7, 3, 0, 0, 3, 7].forEach((inset, row) => {
          ctx.fillRect(shadowLeft + inset + row, 124 + row, shadowWidth - inset * 2, 1);
        });
      }
      const x = portrait ? 0 : 64;
      const y = portrait ? 0 : 70 - motion.lift;
      if (motion.tilt) {
        ctx.save();
        ctx.translate(96, 127 - motion.lift);
        ctx.rotate(motion.tilt);
        ctx.translate(-96, -127 + motion.lift);
      }
      if (petImage?.naturalWidth) ctx.drawImage(petImage, x, y - bob, 64, 64);
      else
        Pixel.petSprite(form, {
          eyes: active ? 'happy' : t && t % 3300 < 160 ? 'blink' : mood === 'tired' ? 'sleepy' : 'open',
          tail: Math.floor(t / 330) % 3,
          ear: bob,
          pat: active,
          bob,
        }).paint(ctx, x, portrait ? 3 : y - 7, 1.6);
      if (motion.tilt) ctx.restore();
      if (!portrait) paintStars(ctx, motion.stars);
      if (!portrait && (active || mood)) {
        const face = glyphs[active ? 'pet' : mood];
        const bubbleX = x + 64;
        const bubbleY = 78;
        ctx.fillStyle = '#fff5d9';
        ctx.fillRect(bubbleX, bubbleY, 14, 12);
        ctx.fillRect(bubbleX + 2, bubbleY + 12, 3, 2);
        face.forEach((row, dy) =>
          Array.from(row).forEach((v, dx) => {
            if (v !== '0') {
              ctx.fillStyle = v === '2' ? '#644735' : active ? '#de967d' : tones[mood];
              ctx.fillRect(bubbleX + 3 + dx, bubbleY + 3 + dy, 1, 1);
            }
          }),
        );
      }
      if (!portrait) frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [form, mood, stats?.postcard, stats?.photo, stats?.jar, placed, theme, portrait]);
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
