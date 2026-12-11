/**
 * Store captures for the `하루몽글` build: 390px review shots and three
 * 636×1048 store screenshots cut from the real dist/ render (390 CSS px @2x).
 */
import { createReadStream, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';

const ROOT = new URL('../dist/', import.meta.url).pathname;
const OUT = process.env.OUT_DIR || '/workspace/downloads/haru-monggeul-20261211';
const RAW = join(OUT, 'raw');
mkdirSync(RAW, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  const file = join(ROOT, p === '' ? 'index.html' : p);
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(4192, '127.0.0.1', r));
const url = 'http://127.0.0.1:4192/';

const HOST_STUB = () => {
  window.__appsInTossConstants = { operationalEnvironment: 'toss', tossAppVersion: '5.270.0', platformOS: 'ios', deploymentId: '01a263ed-8a49-7e2f-9bed-6cc33f5758b2' };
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

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
const page = await context.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.addInitScript(HOST_STUB);
const settle = (ms = 900) => page.waitForTimeout(ms);

// Seed a grown cat with a decorated room and a few notes behind it.
const seed = async () => page.evaluate(() => {
  const key = 'harupet.state.v1';
  const store = JSON.parse(sessionStorage.getItem('__tossStore') || '{}');
  const state = store[key] ? JSON.parse(store[key]) : {};
  const days = { ...(state.days || {}) };
  const moods = ['happy', 'soso', 'tired', 'angry'];
  const memos = [
    '아침 창문을 열었더니 햇살이 좋아서 한참 서 있었어.',
    '퇴근길에 편의점 앞에서 고양이를 만났다.',
    '오랜만에 친구랑 통화하고 마음이 놓였다.',
    '책상 정리를 하고 새 화분을 들였다.',
    '늦은 산책에서 작은 잎을 보았다.',
    '따뜻한 차를 마시며 노래를 들었다.',
    '오늘은 아무것도 안 하기로 했다.',
    '창가에 앉아 구름을 오래 바라봤다.',
    '냉장고를 비우고 장을 봤다.',
    '일찍 자려고 했는데 결국 늦었다.',
    '친구가 보낸 사진이 오래 웃겼다.',
    '방을 바꾸고 싶어서 사진을 모았다.',
  ];
  for (let i = 1; i <= 12; i++) {
    const d = new Date(Date.now() - i * 86400000);
    const k = d.toLocaleDateString('sv-SE');
    days[k] = { memo: memos[i - 1], mood: moods[i % 4], rewarded: true, care: i % 2 ? ['water', 'walk'] : ['rest'] };
  }
  const items = ['button-pot', 'amber-candle', 'cloud-cushion', 'patch-rug', 'leaf-planter', 'moon-clock', 'acorn-frame', 'umbrella-stand', 'star-garland', 'reading-lamp', 'pocket-bookshelf'];
  const today = new Date().toLocaleDateString('sv-SE');
  days[today] = { memo: '아침에 창문 열었더니 햇살이 좋아서 한참 서 있었어.', mood: 'happy', rewarded: true, care: ['water', 'walk', 'rest', 'pet'] };
  const yesterday = new Date(Date.now() - 86400000).toLocaleDateString('sv-SE');
  store[key] = JSON.stringify({
    v: 3, name: '몽글이', doneDate: today, lastCare: yesterday, pets: 2, decor: [], notify: true,
    ...state,
    xp: 236, route: 'cat', form: 'cat3', aff: 88, unlocked: ['egg', 'blob', 'cat1', 'cat2', 'cat3'],
    days, start: '2026-11-26', streak: 13,
    coins: 87, items, placed: { rail: 'star-garland', wall: 'moon-clock', mat: 'patch-rug', corner: 'leaf-planter', nook: 'pocket-bookshelf', sill: 'amber-candle' },
    coinDate: today, coinDays: { [today]: { entry: true, care: ['water', 'walk', 'rest', 'pet'] } },
    adDate: today, adCount: 2,
  });
  sessionStorage.setItem('__tossStore', JSON.stringify(store));
});

await page.goto(url, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /오늘의 일기/ }).waitFor();
await page.evaluate(() => sessionStorage.removeItem('__tossStore'));
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: /오늘의 일기/ }).waitFor();
await seed();
await page.reload({ waitUntil: 'networkidle' });
await page.getByRole('button', { name: /오늘의 일기/ }).waitFor();
await settle();

const title = await page.title();
const brand = await page.locator('header.mast strong').innerText();
console.log('title', JSON.stringify(title), 'brand', JSON.stringify(brand.replace(/\s+/g, ' ').trim()));

const shotFull = async (name) => {
  await settle();
  const path = join(RAW, name);
  await page.screenshot({ path });
  const metrics = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, iw: innerWidth, h: document.documentElement.scrollHeight }));
  console.log(name, JSON.stringify(metrics));
  return path;
};

// 1) home (header + today's one line + room)
await shotFull('home-390.png');
await page.screenshot({ path: join(RAW, 'home-full-390.png'), fullPage: true });
const at = async (sel) => (await page.locator(sel).count())
  ? page.locator(sel).first().evaluate((el) => { const b = el.getBoundingClientRect(); return { top: b.top + window.scrollY, bottom: b.bottom + window.scrollY }; })
  : null;
console.log('offsets home', JSON.stringify({ room: await at('.roomwrap, .scene') }));
// 2) shop tab
await page.getByRole('button', { name: '상점', exact: true }).click();
await shotFull('shop-390.png');
await page.screenshot({ path: join(RAW, 'shop-full-390.png'), fullPage: true });
console.log('offsets shop', JSON.stringify({ intro: await at('.shop-intro'), grid: await at('.shop-grid') }));
// 3) room, scrolled to the room card
await page.getByRole('button', { name: /오늘의 일기/ }).click();
await settle(400);
const roomTop = await page.locator('.roomwrap, .room-card, .scene').first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
await page.evaluate((y) => window.scrollTo(0, y - 120), roomTop);
await shotFull('room-390.png');
await page.screenshot({ path: join(RAW, 'room-full-390.png'), fullPage: true });
const roomHeading = await page.locator('h1, h2').filter({ hasText: '몽글이의 방' }).first().evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
const shelf = await at('.ad-shelf'); const memo = await at('blockquote');
console.log('roomTop', roomTop, 'heading', roomHeading, 'shelf', JSON.stringify(shelf), 'memo', JSON.stringify(memo));
console.log('roomHeadingText', await page.locator('main > *').allInnerTexts().then(t => t.length));
console.log('errors', JSON.stringify(errors));

await context.close();
await browser.close();
server.close();
