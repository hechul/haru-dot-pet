/**
 * v9 390px review captures: room↔content seam, pixel care icons, care reaction
 * animations (rest/water/walk/pet) and the renewed pet sprites.
 * Seeds saved data through the Toss storage bridge stub and writes shots under
 * downloads/haru-monggeul-v9/.
 */
import { createReadStream, existsSync, statSync, mkdirSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';

const ROOT = new URL('../dist/', import.meta.url).pathname;
const OUT = process.env.OUT_DIR || '/workspace/downloads/haru-monggeul-v9';
mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };
const server = createServer((req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  const file = join(ROOT, p === '' ? 'index.html' : p);
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(4197, '127.0.0.1', r));
const url = 'http://127.0.0.1:4197/';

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
const errors = [];
const dayKey = (offset) => new Date(Date.now() - offset * 86400000).toLocaleDateString('sv-SE');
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
  days: {
    [dayKey(1)]: { memo: '창가에서 따뜻한 차를 마셨다.', mood: 'soso', rewarded: true, care: ['water'] },
    [dayKey(2)]: { memo: '오랜만에 친구와 통화했다.', mood: 'happy', rewarded: true, care: ['walk'] },
    [today]: { memo: '', mood: null, rewarded: false, care: [] },
  },
  coins: 87,
  items: ['patch-rug', 'mini-cactus'],
  placed: { mat: 'patch-rug', sill: 'mini-cactus' },
  coinDate: today,
  coinDays: { [today]: { entry: false, care: [] } },
  adDate: today,
  adCount: 1,
  theme: 'sunset',
  themes: ['sunset', 'cream', 'night', 'forest'],
};

const report = {};
async function open(width = 390, height = 844) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.addInitScript(HOST_STUB);
  return { context, page };
}
const settle = (page, ms = 700) => page.waitForTimeout(ms);
async function load(page, overrides = {}) {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '오늘의 일기' }).waitFor();
  await page.evaluate(({ state }) => sessionStorage.setItem('__tossStore', JSON.stringify({ 'harupet.state.v1': JSON.stringify(state) })), { state: { ...base, ...overrides } });
  await page.reload({ waitUntil: 'networkidle' });
  await page.getByRole('button', { name: '오늘의 일기' }).waitFor();
  await settle(page, 900);
}
const shot = async (page, name) => {
  await page.screenshot({ path: join(OUT, name) });
  console.log('shot', name);
};
const dataset = (page) => page.evaluate(() => ({ ...document.querySelector('.room .scene canvas').dataset }));

// 1) 첫 화면 — 방과 아래가 이어지고, 픽셀 아이콘, 새 토끼
{
  const { context, page } = await open();
  await load(page);
  await shot(page, 'home-sunset-390.png');
  await page.screenshot({ path: join(OUT, 'home-sunset-390-full.png'), fullPage: true });
  report.home = {
    dataset: await dataset(page),
    careIcons: await page.locator('.care-icon-img').evaluateAll((imgs) => imgs.map((i) => ({ src: i.getAttribute('src'), w: i.width, h: i.height, natural: i.naturalWidth }))),
    seam: await page.evaluate(() => {
      const scene = document.querySelector('.room-scene');
      const caption = document.querySelector('.caption');
      const room = document.querySelector('.room');
      const box = (el) => (el ? el.getBoundingClientRect() : null);
      const mask = getComputedStyle(document.querySelector('.room-scene .scene canvas')).maskImage;
      return {
        scene: box(scene), caption: box(caption), room: box(room),
        mask: mask.slice(0, 90),
        sceneBackground: getComputedStyle(scene).backgroundColor,
      };
    }),
  };
  await context.close();
}

// 2) 쉬기 — 눕고 Zzz, 시간이 지나도 유지
{
  const { context, page } = await open();
  await load(page);
  await page.getByRole('button', { name: '쉬기', exact: true }).click();
  await settle(page, 1300);
  await shot(page, 'care-rest-anim-390.png');
  report.rest = { during: await dataset(page) };
  await settle(page, 3400);
  await shot(page, 'care-rest-idle-390.png');
  report.rest.after = await dataset(page);
  report.rest.stored = await page.evaluate(() => {
    const s = JSON.parse(JSON.parse(sessionStorage.getItem('__tossStore'))['harupet.state.v1']);
    return s.days[Object.keys(s.days).sort().at(-1)].care;
  });
  await context.close();
}

// 3) 쓰다듬기 — 하트와 흔들림
{
  const { context, page } = await open();
  await load(page);
  await page.getByRole('button', { name: '쓰다듬기', exact: true }).click();
  await settle(page, 900);
  await shot(page, 'care-pet-anim-390.png');
  report.pet = { during: await dataset(page) };
  await settle(page, 2400);
  report.pet.after = await dataset(page);
  await context.close();
}

// 4) 물 마시기 — 그릇과 물방울
{
  const { context, page } = await open();
  await load(page);
  await page.getByRole('button', { name: '물 마시기', exact: true }).click();
  await settle(page, 1100);
  await shot(page, 'care-water-anim-390.png');
  report.water = { during: await dataset(page) };
  await context.close();
}

// 5) 산책 — 좌우로 걷기
{
  const { context, page } = await open();
  await load(page);
  await page.getByRole('button', { name: '산책', exact: true }).click();
  await settle(page, 1000);
  await shot(page, 'care-walk-anim-390.png');
  report.walk = { during: await dataset(page) };
  await context.close();
}

// 6) 도감 — 새 펫 22종
{
  const { context, page } = await open();
  await load(page, {
    unlocked: ['egg', 'blob', 'rabbit1', 'rabbit2', 'rabbit3', 'cat1', 'cat2', 'dog1', 'fox1', 'fox2', 'dragon1'],
  });
  await page.getByRole('button', { name: /도감/ }).click();
  await settle(page, 800);
  await shot(page, 'pets-check-390.png');
  await page.screenshot({ path: join(OUT, 'pets-check-390-full.png'), fullPage: true });
  await context.close();
}

// 7) 네 테마의 방 연결 확인
for (const theme of ['cream', 'night', 'forest']) {
  const { context, page } = await open();
  await load(page, { theme });
  await shot(page, 'home-' + theme + '-390.png');
  await context.close();
}

// 8) 320 / 430 폭
for (const width of [320, 430]) {
  const { context, page } = await open(width, 800);
  await load(page);
  await shot(page, 'home-' + width + '.png');
  await context.close();
}

// 9) 성장 가이드 · 상점 (아이콘·아트 회귀 확인)
{
  const { context, page } = await open();
  await load(page);
  await page.getByRole('button', { name: '모아보기' }).click();
  await page.getByRole('button', { name: '성장 가이드' }).click();
  await settle(page, 700);
  await shot(page, 'growth-guide-390.png');
  await page.getByRole('button', { name: '상점' }).click();
  await settle(page, 700);
  await shot(page, 'shop-390.png');
  await context.close();
}

report.errors = errors;
writeFileSync(join(OUT, 'CAPTURE.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
await browser.close();
server.close();
