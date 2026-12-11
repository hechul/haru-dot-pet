import React, { useEffect, useRef } from 'react';
import { Pixel } from './pixel.js';

// Each row is a row of square pixels. Digit 2 uses the contrasting highlight.
const glyphs = {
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
  const img = images.get(name);
  return img.complete && img.naturalWidth ? img : null;
}
export function Scene({ form, mood, stats, reaction, portrait = false }) {
  const canvas = useRef(null);
  useEffect(() => {
    const ctx = canvas.current.getContext('2d');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const bg = document.createElement('canvas');
    bg.width = 96;
    bg.height = 64;
    Pixel.roomSurface(['rug']).paint(bg.getContext('2d'), 0, 0, 1);
    const since = performance.now();
    let lastPaint = -Infinity;
    let frame;
    function paint(now) {
      if (now - lastPaint < 100) {
        frame = requestAnimationFrame(paint);
        return;
      }
      lastPaint = now;
      const t = reduced.matches || portrait ? 0 : now;
      const active = reaction && now - since < 1000;
      const bob = t ? Math.floor(t / 750) % 2 : 0;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      if (!portrait) {
        ctx.drawImage(imageFor('room') || bg, 0, 0, 192, 144);
        ctx.fillStyle =
          { happy: '#ffcb551c', soso: '#819e751f', tired: '#5a589a35', angry: '#859eb43d' }[mood] ||
          '#ffd89916';
        ctx.fillRect(0, 0, 192, 144);
        for (const [key, x, y] of [
          ['postcard', 24, 65],
          ['jar', 147, 103],
          ['photo', 46, 54],
        ]) {
          if (!stats[key]) continue;
          glyphs[key].forEach((row, dy) =>
            Array.from(row).forEach((v, dx) => {
              if (v !== '0') {
                ctx.fillStyle = v === '1' ? '#95714e' : '#ffe4a2';
                ctx.fillRect(x + dx * 2, y + dy * 2, 2, 2);
              }
            }),
          );
        }
        ctx.fillStyle = '#704d393d';
        for (let dy = 0; dy < 6; dy++) {
          const inset = [8, 3, 0, 0, 3, 8][dy];
          ctx.fillRect(84 + inset + dy, 120 + dy, 41 - inset * 2, 1);
        }
      }
      const x = portrait ? 0 : 64,
        y = portrait ? 0 : 59 - bob - (active && t ? 2 : 0);
      const pet = imageFor(form);
      if (pet) ctx.drawImage(pet, x, y, 64, 64);
      else
        Pixel.petSprite(form, {
          eyes: active ? 'happy' : t && t % 3300 < 160 ? 'blink' : mood === 'tired' ? 'sleepy' : 'open',
          tail: Math.floor(t / 330) % 3,
          ear: bob,
          pat: active,
          bob,
        }).paint(ctx, x, y + 3, 1.6);
      if (!portrait && (active || mood)) {
        const face = glyphs[active ? 'pet' : mood];
        ctx.fillStyle = '#fff5d9';
        ctx.fillRect(x + 47, y + 8, 14, 12);
        ctx.fillRect(x + 49, y + 20, 3, 2);
        face.forEach((row, dy) =>
          Array.from(row).forEach((v, dx) => {
            if (v !== '0') {
              ctx.fillStyle = v === '2' ? '#644735' : active ? '#de967d' : tones[mood];
              ctx.fillRect(x + 50 + dx, y + 11 + dy, 1, 1);
            }
          }),
        );
      }
      if (!portrait || (__DIARY_ART__.includes((form === 'blob' ? 'baby' : form) + '.png') && !pet))
        frame = requestAnimationFrame(paint);
    }
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [form, mood, stats?.postcard, stats?.photo, stats?.jar, reaction, portrait]);
  return (
    <canvas
      ref={canvas}
      width={portrait ? 64 : 192}
      height={portrait ? 64 : 144}
      aria-label={Pixel.FORMS[form].name + (portrait ? '' : '의 방')}
    />
  );
}
