import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const src = new URL('../src/', import.meta.url);
const style = readFileSync(new URL('style.css', src), 'utf8');
const colors = Object.fromEntries([...style.matchAll(/--([a-z-]+):\s*#([\da-f]{6})\s*;/gi)]
  .map(([, name, hex]) => [name, hex]));

const luminance = (hex) => hex.match(/../g).map((pair) => Number.parseInt(pair, 16) / 255)
  .map(s => s <= .04045 ? s / 12.92 : ((s + .055) / 1.055) ** 2.4)
  .reduce((sum, channel, i) => sum + channel * [.2126, .7152, .0722][i], 0);
const contrast = (foreground, background) => {
  const a = luminance(colors[foreground]);
  const b = luminance(colors[background]);
  return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
};

test('all shared reading and action token pairs meet 4.5:1 contrast', () => {
  for (const [ink, surface] of [
    ['ink', 'surface'], ['ink', 'page'], ['ink', 'surface-soft'],
    ['muted', 'surface'], ['muted-on-soft', 'surface-soft'], ['muted-on-soft', 'page'],
    ['accent', 'surface'], ['surface', 'accent'], ['accent-ink', 'accent-soft'],
    ['danger-ink', 'danger-soft'],
  ]) {
    assert.ok(contrast(ink, surface) >= 4.5, ink + ' on ' + surface);
  }
});

test('app styles use the local sans stack, with no standalone serif, remote font, or gradient', () => {
  assert.match(style, /--font-ui:[^;]*Pretendard[^;]*sans-serif/i);
  for (const file of readdirSync(src).filter(name => name.endsWith('.css'))) {
    const css = readFileSync(new URL(file, src), 'utf8');
    assert.doesNotMatch(css, /(?:^|[^\w-])serif(?![\w-])|Noto Serif|@font-face|gradient\(/im, file);
  }
});
