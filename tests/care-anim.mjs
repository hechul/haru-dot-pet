/**
 * 돌보기 반응 애니메이션 브라우저 검증.
 * - 쉬기: 캔버스가 rest 포즈로 바뀌고, 애니메이션이 끝난 뒤에도(Zzz 유지) 쉬는 모습이 남는다.
 * - 물 마시기/산책/쓰다듬기: 각 동작의 애니메이션 상태가 실제로 붙었다가 끝난다.
 * - 돌보기 버튼 4개가 도트 아이콘 이미지를 쓴다.
 */
import assert from 'node:assert/strict';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';

const ROOT = new URL('../dist/', import.meta.url).pathname;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  const file = join(ROOT, p === '' ? 'index.html' : p);
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(4195, '127.0.0.1', r));
const url = 'http://127.0.0.1:4195/';

const HOST_STUB = () => {
  window.__appsInTossConstants = { operationalEnvironment: 'toss', tossAppVersion: '5.270.0', platformOS: 'ios', deploymentId: '01a2650f-46e9-7880-a6f7-b45275f0887f' };
  const store = JSON.parse(sessionStorage.getItem('__tossStore') || '{}');
  const persist = () => sessionStorage.setItem('__tossStore', JSON.stringify(store));
  const METHODS = ['getStorageItem', 'setStorageItem', 'removeStorageItem', 'clearStorage', 'getStorageItems', 'setStorageItems', 'getTossShareLink', 'share'];
  window.ReactNativeWebView = {
    postMessage(raw) {
      const msg = JSON.parse(raw);
      const emitter = (window.nativeEmitterMap || {})[msg.bridgeId];
      if (!emitter) return;
      if (msg.type !== 'bridge') return emitter.emit('hydrate', { bridgeMethods: METHODS, nativeInitialState: {} });
      const { method, eventId, args } = msg.body;
      const reply = (d) => emitter.emit(`${method}-${eventId}`, d, false);
      if (method === 'getStorageItem') return reply(store[args[0].key] ?? null);
      if (method === 'setStorageItem') { store[args[0].key] = args[0].value; persist(); return reply(undefined); }
      if (method === 'getTossShareLink') return reply({ shareLink: 'https://toss.im/_deeplink' });
      return reply(undefined);
    },
  };
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/workspace/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell',
  args: ['--no-sandbox'],
});
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.addInitScript(HOST_STUB);

const dayKey = (o) => new Date(Date.now() - o * 86400000).toLocaleDateString('sv-SE');
const today = dayKey(0);
const base = {
  v: 7,
  name: '몽글이',
  runXp: 96,
  totalXp: 338,
  runStages: ['blob', 'rabbit1', 'rabbit2'],
  generation: 2,
  start: dayKey(20),
  doneDate: today,
  route: 'rabbit',
  form: 'rabbit3',
  unlocked: ['egg', 'blob', 'rabbit1', 'rabbit2', 'rabbit3'],
  streak: 6,
  lastCare: dayKey(1),
  aff: 70,
  pets: 3,
  decor: [],
  notify: true,
  days: { [today]: { memo: '', mood: null, rewarded: false, care: [] } },
  coins: 87,
  items: [],
  placed: {},
  coinDate: today,
  coinDays: { [today]: { entry: false, care: [] } },
  adDate: today,
  adCount: 1,
  theme: 'sunset',
  themes: ['sunset', 'cream', 'night', 'forest'],
};

async function load() {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '오늘의 일기' }).waitFor();
  await page.evaluate(({ state }) => sessionStorage.setItem('__tossStore', JSON.stringify({ 'harupet.state.v1': JSON.stringify(state) })), { state: base });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '오늘의 일기' }).waitFor();
  await page.waitForTimeout(600);
}
const dataset = () => page.evaluate(() => ({ ...document.querySelector('.room .scene canvas').dataset }));

// 1) 도트 아이콘
await load();
const icons = await page.locator('.care-icon-img').evaluateAll((imgs) => imgs.map((i) => [i.getAttribute('src'), i.naturalWidth, i.naturalHeight, getComputedStyle(i).imageRendering]));
assert.equal(icons.length, 4, 'four care icons');
assert.deepEqual(icons.map(([src]) => src), ['/art/care/water.png', '/art/care/walk.png', '/art/care/rest.png', '/art/care/pet.png']);
assert.ok(icons.every(([, w, h]) => w === 32 && h === 32), 'icons load at 32px');
assert.deepEqual(await page.locator('.care-panel .care button svg').count(), 0);

// 2) 쉬기 — 애니메이션 + 하루 유지
await load();
await page.getByRole('button', { name: '쉬기', exact: true }).click();
await page.waitForFunction(() => document.querySelector('.room .scene canvas').dataset.care === 'rest', null, { timeout: 3000 });
let now = await dataset();
assert.equal(now.resting, 'true', 'resting pose while the rest animation plays');
await page.waitForTimeout(3600);
now = await dataset();
assert.equal(now.care, 'rest', 'rest animation still shows the rest pose after it finishes');
assert.equal(now.resting, 'true', 'pet keeps resting for the rest of the day');
assert.deepEqual(await page.evaluate(() => {
  const s = JSON.parse(JSON.parse(sessionStorage.getItem('__tossStore'))['harupet.state.v1']);
  return s.days[Object.keys(s.days).sort().at(-1)].care;
}), ['rest']);

// 3) 물 마시기 — 그릇과 물방울이 붙었다가 끝난다
await load();
await page.getByRole('button', { name: '물 마시기', exact: true }).click();
await page.waitForFunction(() => document.querySelector('.room .scene canvas').dataset.care === 'water', null, { timeout: 3000 });
await page.waitForFunction(() => document.querySelector('.room .scene canvas').dataset.care === '', null, { timeout: 5000 });
assert.ok(errors.length === 0, 'no console errors: ' + errors.join(' | '));

// 4) 산책 — 좌우로 움직이는 프레임이 그려진다 (캔버스 픽셀 열 이동 확인)
await load();
const columns = () => page.evaluate(() => {
  const canvas = document.querySelector('.room .scene canvas');
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0);
  // 펫이 있는 줄(바닥 위 y=115)에서 어두운 픽셀의 무게중심
  const data = ctx.getImageData(0, 112, 192, 12).data;
  let sum = 0;
  let count = 0;
  for (let y = 0; y < 12; y++) {
    for (let x = 0; x < 192; x++) {
      const i = (y * 192 + x) * 4;
      const lum = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
      if (lum < 150) { sum += x; count++; }
    }
  }
  return count ? Math.round(sum / count) : null;
});
const still = await columns();
await page.getByRole('button', { name: '산책', exact: true }).click();
await page.waitForFunction(() => document.querySelector('.room .scene canvas').dataset.care === 'walk', null, { timeout: 3000 });
const positions = new Set();
for (let i = 0; i < 8; i++) {
  positions.add(await columns());
  await page.waitForTimeout(180);
}
assert.ok(positions.size >= 2, 'walk moves the pet between frames: ' + [...positions].join(','));
assert.ok(still !== null, 'pet pixels detected on the floor row');

// 5) 쓰다듬기 — 하트 이펙트가 있는 프레임
await load();
await page.getByRole('button', { name: '쓰다듬기', exact: true }).click();
await page.waitForFunction(() => document.querySelector('.room .scene canvas').dataset.care === 'pet', null, { timeout: 3000 });
await page.waitForTimeout(500);
const pinkPixels = await page.evaluate(() => {
  const canvas = document.querySelector('.room .scene canvas');
  const copy = document.createElement('canvas');
  copy.width = canvas.width;
  copy.height = canvas.height;
  const ctx = copy.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0);
  const data = ctx.getImageData(0, 64, 128, 60).data;
  let pink = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 225 && data[i + 1] > 140 && data[i + 1] < 200 && data[i + 2] > 130 && data[i + 2] < 200) pink++;
  }
  return pink;
});
assert.ok(pinkPixels > 30, 'hearts are drawn above the pet: ' + pinkPixels + 'px');
await page.waitForFunction(() => document.querySelector('.room .scene canvas').dataset.care === '', null, { timeout: 5000 });

assert.deepEqual(errors, []);
await browser.close();
server.close();
console.log('care animation checks passed');
