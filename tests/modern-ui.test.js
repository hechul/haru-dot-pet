import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ROOM_THEMES } from '../src/room-themes.js';

const src = new URL('../src/', import.meta.url);
const style = readFileSync(new URL('style.css', src), 'utf8');

const luminance = (hex) => hex.match(/../g).map((pair) => Number.parseInt(pair, 16) / 255)
  .map(s => s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4)
  .reduce((sum, channel, i) => sum + channel * [.2126, .7152, .0722][i], 0);
const contrast = (a, b) => {
  const x = luminance(a);
  const y = luminance(b);
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
};

for (const { id } of ROOM_THEMES) {
  test(id + ' palette keeps copy, links, and buttons accessible', () => {
    const selector = 'main[data-theme="' + id + '"] {';
    const index = style.indexOf(selector);
    assert.notEqual(index, -1, selector + ' has a palette');
    const declarations = style.slice(index + selector.length).split('}')[0];
    const colors = Object.fromEntries([...declarations.matchAll(/--([a-z-]+):\s*#([\da-f]{6})\s*;/gi)]
      .map(([, name, hex]) => [name, hex]));
    const substrates = ['page', 'page-tail', 'surface', 'surface-soft', 'sheet'];
    const pairs = [
      ...substrates.flatMap((bg) => ['ink', 'muted', 'muted-on-soft'].map((fg) => [fg, bg])),
      ...['page', 'page-tail', 'surface', 'sheet', 'accent-soft'].map((bg) => ['accent-ink', bg]),
      ['accent', 'surface'], ['on-accent', 'accent'], ['danger-ink', 'danger-soft'],
    ];
    for (const [fg, bg] of pairs) {
      assert.ok(colors[fg] && colors[bg], id + ': missing hex token for ' + fg + ' or ' + bg);
      const ratio = contrast(colors[fg], colors[bg]);
      // Body, buttons and even secondary text exceed the strongest requested threshold.
      assert.ok(ratio >= 4.5, id + ': ' + fg + ' on ' + bg + ' is ' + ratio.toFixed(2));
    }
  });
}

test('app styles use the local sans stack without standalone serif or remote fonts', () => {
  assert.match(style, /--font-ui:[^;]*Pretendard[^;]*sans-serif/i);
  for (const file of readdirSync(src).filter(name => name.endsWith('.css'))) {
    const css = readFileSync(new URL(file, src), 'utf8');
    assert.doesNotMatch(css, /(?:^|[^\w-])serif(?![\w-])|Noto Serif|@font-face|url\(\s*['"]?(?:https?:)?\/\//im, file);
  }
});

test('only the page background and the room seam use gradients', () => {
  for (const file of readdirSync(src).filter(name => name.endsWith('.css'))) {
    const css = readFileSync(new URL(file, src), 'utf8');
    const gradients = [...css.matchAll(/gradient\([^;\n]+/g)].map(m => m[0]);
    assert.deepEqual(gradients, file === 'style.css' ? [
      'gradient(var(--page), var(--page-tail)) no-repeat 0 0 / 100% 100svh',
    ] : [], file);
  }
});

test('the room fades into the page instead of ending on a hard edge', () => {
  // 방 그림은 위·아래를 알파로 풀어 아래 내용과 한 장면처럼 잇는다.
  assert.equal([...style.matchAll(/mask-image: linear-gradient\(/g)].length, 2);
  assert.match(style, /-webkit-mask-image: linear-gradient\(/);
  assert.match(style, /#000 0,\s*#000 88%/);
  assert.match(style, /transparent 100%/);
  assert.doesNotMatch(style, /\.room-scene \{[^}]*background: var\(--stage-glow\);/);
});
