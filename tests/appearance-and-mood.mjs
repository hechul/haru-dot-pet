/**
 * 실제 `dist` 번들을 정적 파일로 띄워 확인하는 E2E.
 * ① 도감에서 다른 펫으로 바꾸면 홈 방이 그 펫으로 다시 그려지고, 새로고침 뒤에도 유지된다.
 * ② 기분 모아보기의 달력 날짜·이번 달 요약·선택한 날 기록이 감정마다 다른 색을 쓴다.
 * SDK 호스트(Storage)는 Toss 앱이 답하는 방식으로 페이지 안에서 흉내 낸다.
 */
import assert from 'node:assert/strict';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright-core';
import { fresh, shiftDay, today } from '../src/state.js';

const ROOT = new URL('../dist/', import.meta.url).pathname;
const HOST = '127.0.0.1';
const PORT = Number(process.env.E2E_PORT || 4199);
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.json': 'application/json',
};
const server = createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^\/+/, '');
  const file = join(ROOT, path === '' ? 'index.html' : path);
  if (!file.startsWith(ROOT) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end('not found'); return; }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => server.listen(PORT, HOST, resolve));
const url = `http://${HOST}:${PORT}/`;

const HOST_STUB = (seed) => {
  window.__appsInTossConstants = {
    operationalEnvironment: 'toss', tossAppVersion: '5.270.0', platformOS: 'ios',
    deploymentId: '01a26009-3cb1-767e-b263-777a1cd87ba3',
  };
  // sessionStorage 는 한 탭 안에서 새로고침 뒤에도 남는다(Toss 앱의 기기 저장과 같은 역할).
  const saved = sessionStorage.getItem('__tossStore');
  const store = saved ? JSON.parse(saved) : { ...seed };
  sessionStorage.setItem('__tossStore', JSON.stringify(store));
  const persist = () => sessionStorage.setItem('__tossStore', JSON.stringify(store));
  window.__toss = { store };
  const METHODS = ['getStorageItem', 'setStorageItem', 'removeStorageItem', 'clearStorage',
    'getStorageItems', 'setStorageItems', 'getTossShareLink', 'share'];
  window.ReactNativeWebView = {
    postMessage(raw) {
      const msg = JSON.parse(raw);
      const emitter = (window.nativeEmitterMap || {})[msg.bridgeId];
      if (!emitter) return;
      if (msg.type !== 'bridge') { emitter.emit('hydrate', { bridgeMethods: METHODS, nativeInitialState: {} }); return; }
      const { method, eventId, args } = msg.body;
      const reply = (data) => emitter.emit(`${method}-${eventId}`, data, false);
      switch (method) {
        case 'getStorageItem': return reply(store[args[0].key] ?? null);
        case 'setStorageItem': store[args[0].key] = args[0].value; persist(); return reply(undefined);
        case 'removeStorageItem': delete store[args[0].key]; persist(); return reply(undefined);
        case 'clearStorage': Object.keys(store).forEach((k) => delete store[k]); persist(); return reply(undefined);
        case 'getStorageItems': return reply(args[0].keys.map((k) => store[k] ?? null));
        case 'setStorageItems': args[0].items.forEach((it) => { store[it.key] = it.value; }); persist(); return reply(undefined);
        case 'getTossShareLink': return reply({ shareLink: 'https://toss.im/_deeplink?path=' });
        case 'share': return reply(undefined);
        default: return reply(undefined);
      }
    },
  };
  // 캔버스에 실제로 그려진 펫 PNG 이름을 읽어, 그림이 바뀌었는지 확인한다.
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
    draw.call(this, source, ...args);
    if (source instanceof HTMLImageElement) {
      const name = new URL(source.src).pathname.split('/').at(-1);
      if (!/^room/.test(name)) this.canvas.dataset.paintedPet = name;
    }
  };
};

const stamp = today();
const day = (n) => shiftDay(stamp, -n);
const profile = {
  ...fresh(stamp),
  runXp: 100, totalXp: 1260, runStages: ['blob', 'cat1'], generation: 3,
  route: 'cat', form: 'cat1', coins: 87, streak: 4, lastCare: day(1),
  unlocked: ['egg', 'blob', 'cat1', 'cat2', 'cat3', 'cat4', 'dog1', 'dog2', 'dog3', 'rabbit1', 'rabbit2', 'fox1'],
  days: {
    [day(1)]: { memo: '창문을 열었더니 햇살이 좋아서 한참 서 있었다.', mood: 'happy', rewarded: true, care: ['walk'] },
    [day(2)]: { memo: '퇴근길에 편의점 앞에서 고양이를 만났다.', mood: 'tired', rewarded: true, care: [] },
    [day(3)]: { memo: '늦은 산책에서 작은 잎을 보았다.', mood: 'soso', rewarded: true, care: ['rest'] },
    [day(4)]: { memo: '버스가 그냥 지나가 버렸다.', mood: 'angry', rewarded: true, care: [] },
  },
  coinDays: {},
};

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
const log = [];
let failures = 0;
const check = (name, fn) => {
  try { fn(); log.push('PASS ' + name); } catch (error) { failures++; log.push('FAIL ' + name + ' :: ' + error.message); }
};

const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
const page = await context.newPage();
page.setDefaultTimeout(8000);
const issues = [];
page.on('pageerror', (error) => issues.push('pageerror: ' + error.message));
page.on('console', (m) => { if (['warning', 'error'].includes(m.type())) issues.push(m.type() + ': ' + m.text()); });
page.on('response', (r) => { if (r.status() >= 400) issues.push('http ' + r.status() + ' ' + r.url()); });
await page.addInitScript(HOST_STUB, { 'harupet.state.v1': JSON.stringify(profile), 'harupet.notify.v1': '1' });
await page.goto(url, { waitUntil: 'networkidle' });
await page.locator('.room .scene').waitFor();
await page.waitForTimeout(400);

const room = () => page.evaluate(() => ({
  meta: document.querySelector('.room-meta')?.innerText,
  label: document.querySelector('.room .scene canvas')?.getAttribute('aria-label'),
  painted: document.querySelector('.room .scene canvas')?.dataset.paintedPet,
  saved: JSON.parse(JSON.parse(sessionStorage.getItem('__tossStore'))['harupet.state.v1']).form,
}));

async function switchPet(id, route, label) {
  await page.getByRole('button', { name: /도감/ }).click();
  const dex = page.getByRole('dialog', { name: '진화 도감' });
  await dex.waitFor();
  const group = dex.locator(`details[data-route-id="${route}"]`);
  if ((await group.getAttribute('open')) === null) await group.locator('summary').click();
  const tile = dex.locator(`[data-form="${id}"]`);
  await tile.scrollIntoViewIfNeeded();
  await tile.click();
  await page.locator('.app-toast').getByText(label + ' 모습으로 바꿨어요.').waitFor();
  await page.waitForTimeout(350);
}

// --- ① 도감에서 바꾼 모습이 홈 방에 그려진다 ---
const before = await room();
check('처음 방은 저장된 아기냥', () => {
  assert.equal(before.painted, 'cat1.png');
  assert.match(before.meta, /아기냥/);
});

await switchPet('dog2', 'dog', '시바멍');
const afterDog = await room();
check('도감에서 시바멍 선택 → 방에 시바멍이 그려짐', () => {
  assert.equal(afterDog.painted, 'dog2.png');
  assert.equal(afterDog.label, '시바멍의 방');
  assert.match(afterDog.meta, /시바멍/);
  assert.equal(afterDog.saved, 'dog2');
});

await switchPet('rabbit2', 'rabbit', '당근토');
const afterRabbit = await room();
check('이어서 당근토 선택 → 방 그림도 당근토로 바뀜', () => {
  assert.equal(afterRabbit.painted, 'rabbit2.png');
  assert.match(afterRabbit.meta, /당근토/);
  assert.equal(afterRabbit.saved, 'rabbit2');
});
const shot = (name) => process.env.REVIEW_DIR
  ? page.screenshot({ path: join(process.env.REVIEW_DIR, name + '.png') }) : Promise.resolve();
await shot('02-dex-switch-room-390');

// 도감을 다시 열면 지금 입은 모습을 먼저 알려 준다.
await page.getByRole('button', { name: /도감/ }).click();
const dex = page.getByRole('dialog', { name: '진화 도감' });
await dex.waitFor();
const dexHeader = await dex.locator('.dex-run-line').innerText();
const dexGrowing = await dex.locator('.dex-growing-line').count()
  ? await dex.locator('.dex-growing-line').innerText() : '';
const openGroups = await dex.locator('details[open]').evaluateAll((nodes) => nodes.map((n) => n.dataset.routeId));
check('도감 머리말·그룹이 지금 모습을 가리킴', () => {
  assert.match(dexHeader, /지금 모습\s*·\s*당근토/);
  assert.match(dexGrowing, /키우는 중\s*·\s*아기냥/);
  assert.ok(openGroups.includes('rabbit'), 'worn pet group closed: ' + openGroups.join(','));
  assert.ok(openGroups.includes('cat'), 'growing group closed: ' + openGroups.join(','));
});
await page.waitForTimeout(200);
await shot('05-dex-worn-390');
await page.keyboard.press('Escape');

await page.reload({ waitUntil: 'networkidle' });
await page.locator('.room .scene').waitFor();
await page.waitForTimeout(500);
const afterReload = await room();
check('새로고침 뒤에도 당근토 유지', () => {
  assert.equal(afterReload.painted, 'rabbit2.png');
  assert.equal(afterReload.saved, 'rabbit2');
});

// --- ② 기분 모아보기의 감정별 색 ---
await page.getByRole('button', { name: '기록 모아보기' }).click();
await page.getByRole('heading', { name: '기록 모아보기' }).waitFor();
await page.locator(`.calendar button[aria-label^="${day(3)}"]`).click();
const colors = await page.evaluate(() => {
  const read = (el) => getComputedStyle(el).backgroundColor;
  const days = [...document.querySelectorAll('.calendar button[data-mood]')];
  const perMood = Object.fromEntries(days.map((el) => [el.dataset.mood, read(el)]));
  const chips = Object.fromEntries([...document.querySelectorAll('.mood-summary > span')]
    .map((el) => [el.dataset.mood, read(el)]));
  return {
    perMood, chips,
    paper: document.querySelector('.paper')?.dataset.mood,
    paperColor: read(document.querySelector('.paper')),
    summaryText: document.querySelector('.mood-summary')?.innerText,
    todayCell: read(document.querySelector('.calendar button[aria-current="date"]')),
  };
});
check('달력 날짜가 감정마다 다른 색', () => {
  const values = ['happy', 'soso', 'tired', 'angry'].map((mood) => colors.perMood[mood]);
  assert.equal(values.filter(Boolean).length, 4, 'not every mood day was painted: ' + JSON.stringify(colors.perMood));
  assert.equal(new Set(values).size, 4, 'mood colours repeat: ' + values.join(' / '));
  for (const value of values) assert.notEqual(value, 'rgba(0, 0, 0, 0)');
});
check('이번 달 요약 칩이 같은 감정 색을 쓴다', () => {
  for (const mood of ['happy', 'soso', 'tired', 'angry']) {
    assert.equal(colors.chips[mood], colors.perMood[mood], mood + ' chip ≠ day tile');
  }
  assert.match(colors.summaryText, /기뻐요\s*1/);
  assert.match(colors.summaryText, /평온해요\s*1/);
  assert.match(colors.summaryText, /지쳤어요\s*1/);
  assert.match(colors.summaryText, /속상해요\s*1/);
});
check('선택한 날 기록도 그 감정 색으로 칠해짐', () => {
  assert.equal(colors.paper, 'soso');
  assert.equal(colors.paperColor, colors.perMood.soso);
});
await shot('01-archive-mood-colors-390');

// 날짜를 골라도 그 날의 기분 색으로 바뀐다.
await page.locator(`.calendar button[aria-label^="${day(1)}"]`).click();
const happyPaper = await page.evaluate(() => {
  const paper = document.querySelector('.paper');
  return { mood: paper.dataset.mood, color: getComputedStyle(paper).backgroundColor,
    day: getComputedStyle(document.querySelector('.calendar button[aria-label^="' + paper.querySelector('time').dateTime + '"]')).backgroundColor };
});
check('날짜를 고르면 그 감정 색으로 기록 카드가 바뀐다', () => {
  assert.equal(happyPaper.mood, 'happy');
  assert.equal(happyPaper.color, happyPaper.day);
});

// --- 오늘 화면의 기분 칩도 감정 색 ---
await page.getByRole('button', { name: '오늘의 일기' }).click();
await page.locator('.today-journal').waitFor();
const editButton = page.getByRole('button', { name: '수정', exact: true });
if (await editButton.count()) await editButton.click();
await page.locator('.moods').waitFor();
await page.getByRole('button', { name: '기뻐요', exact: true }).click();
const chipColor = await page.evaluate(() => ({
  pressed: [...document.querySelectorAll('.moods button[aria-pressed="true"]')]
    .map((el) => [el.dataset.mood, getComputedStyle(el).backgroundColor]),
  others: [...document.querySelectorAll('.moods button[data-mood]:not([aria-pressed="true"])')]
    .map((el) => getComputedStyle(el).backgroundColor),
}));
check('고른 기분 칩만 그 감정 색으로 칠해짐', () => {
  assert.deepEqual(chipColor.pressed.map(([mood]) => mood), ['happy']);
  assert.equal(chipColor.pressed[0][1], colors.perMood.happy);
  for (const value of chipColor.others) assert.equal(value, 'rgba(0, 0, 0, 0)');
});
await page.locator('.moods').scrollIntoViewIfNeeded();
await shot('03-mood-chips-390');

// 주제를 바꿔도 감정 색은 서로 구분된다.
const night = await (async () => {
  await page.evaluate(() => {
    document.documentElement.dataset.theme = 'night';
    document.querySelector('main').dataset.theme = 'night';
  });
  await page.getByRole('button', { name: '기록 모아보기' }).click();
  await page.getByRole('heading', { name: '기록 모아보기' }).waitFor();
  await page.locator(`.calendar button[aria-label^="${day(1)}"]`).click();
  await page.waitForTimeout(150);
  return page.evaluate(() => [...document.querySelectorAll('.calendar button[data-mood]')]
    .reduce((acc, el) => ({ ...acc, [el.dataset.mood]: getComputedStyle(el).backgroundColor }), {}));
})();
await shot('04-archive-night-390');
check('밤하늘 주제에서도 감정 색이 서로 다름', () => {
  assert.equal(new Set(Object.values(night)).size, 4, JSON.stringify(night));
});

const errors = issues.filter((issue) => !issue.startsWith('warning:'));
check('콘솔 오류·실패 요청 없음', () => assert.deepEqual(errors, []));
await context.close();
await browser.close();
server.close();
console.log(log.join('\n'));
console.log(`\n${log.filter((line) => line.startsWith('PASS')).length} passed, ${failures} failed`);
if (failures) process.exit(1);
