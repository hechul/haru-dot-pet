import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { forms, fresh, shiftDay } from '../src/state.js';
import { ROUTES } from '../src/growth.js';
import { DEFAULT_THEME, ROOM_THEMES } from '../src/room-themes.js';
import { ITEMS, SHOP_PALETTE, SLOTS, SPRITES, roomItemPlacement } from '../src/shop-catalog.js';
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';

const artDir = new URL('../public/art/diary/', import.meta.url);
const artFiles = await readdir(artDir).catch((error) => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
const petArt = [
  'egg',
  'baby',
  'baby-rest',
  ...ROUTES.flatMap(({ id }) => [1, 2, 3, 4].flatMap((n) => [id + n, id + n + '-rest'])),
];
if (process.env.REQUIRE_DIARY_ART === '1') {
  const releasedArt = [...ROOM_THEMES.map(({art}) => art), ...petArt];
  assert.deepEqual(artFiles.toSorted(), releasedArt.map((id) => id + '.png').sort());
}

function spriteSamples(id) {
  const { x, y, mirrorAxis } = roomItemPlacement(id);
  return SPRITES[id].runs.flatMap((run) => {
    const rgb = SHOP_PALETTE[run.ink].slice(1).match(/.{2}/g).map((hex) => parseInt(hex, 16));
    const points = [
      { x: x + run.x * 2, y: y + run.y * 2, rgb },
      { x: x + (run.x + run.n) * 2 - 1, y: y + run.y * 2 + 1, rgb },
    ];
    return mirrorAxis === undefined ? points
      : [...points, ...points.map((pt) => ({ ...pt, x: 2 * mirrorAxis - 1 - pt.x }))];
  });
}

async function assertRoomPixels(page, points) {
  await page.waitForFunction((samples) => {
    const rendered = document.querySelector('.room .scene canvas');
    const copy = document.createElement('canvas');
    copy.width = rendered.width;
    copy.height = rendered.height;
    const ctx = copy.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(rendered, 0, 0);
    return samples.every(({ x, y, rgb }) => {
      const pixel = ctx.getImageData(x, y, 1, 1).data;
      return rgb.every((channel, i) => pixel[i] === channel);
    });
  }, points);
}

async function saveRoomCatalog(browser, frames, path) {
  const board = await browser.newPage({ viewport: { width: 1110, height: 900 } });
  const escape = (value) => value.replace(/[&<>]/g, (ink) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ink]);
  try {
    const rows = Object.entries(SLOTS).map(([slot, { label }]) => (
      '<section><h2>' + escape(label) + '</h2><div class="row">' +
      frames.filter((frame) => frame.slot === slot).map(({ name, png }) =>
        '<figure><img src="data:image/png;base64,' + png + '" alt=""><figcaption>' +
        escape(name) + '</figcaption></figure>',
      ).join('') + '</div></section>'
    )).join('');
    await board.setContent('<!doctype html><html lang="ko"><meta charset="utf-8"><style>' +
      '*{box-sizing:border-box}body{margin:0;padding:16px;background:#fff9ed;color:#383b33;font:15px system-ui,"Noto Sans CJK KR",sans-serif}' +
      'h1,h2,p,figure{margin:0}h1{font-size:25px;color:#385b4c}p{color:#655944;margin:4px 0 14px}' +
      'section{margin-top:12px}h2{font-size:15px;margin-bottom:5px;color:#385b4c}.row{display:grid;grid-template-columns:repeat(3,354px);gap:8px}' +
      'img{width:354px;height:auto;display:block;border-radius:7px}figcaption{text-align:center;padding:4px 0 2px;font-weight:650}' +
      '</style><h1>하루몽글 · 소품 배치 확인</h1><p>390px 화면에서 찍은 방 18컷 · 각 방에 소품 하나</p>' + rows);
    assert.equal(await board.locator('img').count(), 18);
    assert.deepEqual(await board.locator('img').evaluateAll((imgs) =>
      [...new Set(imgs.map(({ naturalWidth }) => naturalWidth))]), [354]);
    await mkdir(dirname(path), { recursive: true });
    await board.screenshot({ path, fullPage: true });
  } finally {
    await board.close();
  }
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
const host = '127.0.0.1';
const prod = await preview({ preview: { host, port: 4173, strictPort: true }, logLevel: 'error' });
const mock = await createServer({
  resolve: {
    alias: { '@apps-in-toss/web-framework': fileURLToPath(new URL('./sdk-fixture.js', import.meta.url)) },
  },
  optimizeDeps: { exclude: ['@apps-in-toss/web-framework'] },
  server: { host, port: 5173, strictPort: true, hmr: false },
  logLevel: 'error',
});
try {
  await mock.listen();
  for (const width of [320, 390, 430]) {
    for (const mocked of [false, true]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        reducedMotion: width === 320 ? 'reduce' : 'no-preference',
      });
      page.setDefaultTimeout(5000);
      const url = 'http://' + host + (mocked ? ':5173' : ':4173');
      const issues = [];
      page.on('pageerror', (e) => issues.push(e.message));
      page.on('console', (m) => {
        if (['warning', 'error'].includes(m.type())) issues.push(m.text());
      });
      page.on('request', (r) => {
        if (new URL(r.url()).origin !== url) issues.push(r.url());
      });
      page.on('response', (r) => {
        if (r.status() >= 400) issues.push(r.status() + ' ' + r.url());
      });
      const data = new Map();
      let sent;
      let allowShare = false;
      await page.exposeFunction('testRead', (key) => data.get(key) ?? null);
      await page.exposeFunction('testWrite', (key, value) => data.set(key, value) && undefined);
      await page.exposeFunction('testLink', (path) => {
        assert.equal(path, 'intoss://haru-dot-pet');
        if (!allowShare) throw Error('link unavailable');
        return 'https://example.invalid/test-link';
      });
      await page.exposeFunction('testShare', (message) => {
        sent = message;
        if (!allowShare) throw Error('share unavailable');
      });
      await page.addInitScript(() => {
        window.rewardFixture = { mode: new URL(location.href).searchParams.get('ad-fixture') || 'success', calls: [] };
        const drawImage = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
          drawImage.call(this, source, ...args);
          if (source instanceof HTMLImageElement) {
            const name = new URL(source.src).pathname.split('/').at(-1);
            const layer = /^room(?:-|\.)/.test(name) ? 'roomAsset' : 'petAsset';
            this.canvas.dataset[layer] = name;
            this.canvas.dataset.nearest = String(!this.imageSmoothingEnabled);
          }
        };
        Object.defineProperty(navigator, 'clipboard', {
          value: {
            async writeText(text) {
              if (!window.allowCopy) throw Error('clipboard denied');
              window.copied = text;
            },
          },
        });
      });
      const button = (name) => page.getByRole('button', { name, exact: true });
      const key = 'harupet.state.v1';
      const state = () => JSON.parse(data.get(key));
      const memo = page.getByRole('textbox', { name: '오늘의 한 줄' });
      const chosen = '늦은 산책에서 작은 잎을 보았다.';
      const screenshot = async (name, captureWidth = 390) => {
        if (!process.env.REVIEW_DIR || width !== captureWidth || !mocked) return;
        await mkdir(process.env.REVIEW_DIR, { recursive: true });
        await page.screenshot({ path: join(process.env.REVIEW_DIR, name + '.png') });
      };
      async function assertParagraphWrapping(paragraph) {
        const result = await paragraph.evaluate((el) => {
          const css = getComputedStyle(el);
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const range = document.createRange();
          const split = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            for (const match of node.textContent.matchAll(/\S+/g)) {
              range.setStart(node, match.index);
              range.setEnd(node, match.index + match[0].length);
              const lines = new Set([...range.getClientRects()].map((rect) => rect.top));
              if (lines.size > 1) split.push(match[0]);
            }
          }
          const probe = el.cloneNode(false);
          probe.textContent = 'LongNickname'.repeat(30);
          el.after(probe);
          const fits = probe.scrollWidth <= probe.clientWidth;
          probe.remove();
          return { css: [css.wordBreak, css.overflowWrap], split, fits };
        });
        assert.deepEqual(result, { css: ['keep-all', 'anywhere'], split: [], fits: true });
      }
      const ready = () => page.locator('.room .scene').waitFor();
      const summary = page.locator('[data-journal-summary]');
      const noOverflow = async () =>
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'horizontal overflow',
        );
      const textLineCount = (locator) => locator.evaluate((el) => {
        const text = document.createRange();
        text.selectNodeContents(el);
        return new Set(Array.from(text.getClientRects()).filter((rect) => rect.width > 0).map((rect) => rect.top)).size;
      });
      async function assertNoForecast(locator) {
        assert.doesNotMatch(await locator.innerText(), /예상 시기|약\s+\d+\s*(?:일|주)|\d+\s*일 차/);
      }
      async function assertFlatSurface(selector) {
        const shadows = await page.locator(selector).evaluateAll((nodes) =>
          nodes.map((el) => [el.className, getComputedStyle(el).boxShadow]));
        assert.ok(shadows.length > 0);
        for (const [name, shadow] of shadows) assert.equal(shadow, 'none', name + ' is a flat section');
      }
      const settle = () =>
        page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
      async function assertFirstScreen() {
        const layout = await page.evaluate(() => {
          const room = document.querySelector('.room');
          const growth = document.querySelector('.growth');
          const care = document.querySelector('.care-panel');
          const nav = document.querySelector('.bottom-tabs');
          const top = (node) => node.getBoundingClientRect().top;
          const bottom = (node) => node.getBoundingClientRect().bottom;
          return {
            ordered: room.nextElementSibling === growth && growth.nextElementSibling === care,
            bounds: [top(room), bottom(care), top(nav), bottom(nav), innerHeight],
            scrolled: scrollY,
            careButtons: care.querySelectorAll('button').length,
            adsAfterCare: !document.querySelector('.ad-shelf') || top(document.querySelector('.ad-shelf')) >= bottom(care),
            heights: [...care.querySelectorAll('button')].map(el => el.getBoundingClientRect().height),
          };
        });
        assert.ok(layout.ordered && layout.adsAfterCare, 'room, meter, care, then ads');
        assert.equal(layout.scrolled, 0, 'first view does not scroll');
        assert.equal(layout.careButtons, 4);
        assert.ok(layout.heights.every(height => height >= 44));
        assert.ok(layout.bounds[0] >= 0);
        assert.ok(layout.bounds[1] <= layout.bounds[2], 'care is above the bottom tabs without scrolling');
        assert.ok(Math.abs(layout.bounds[3] - layout.bounds[4]) < 1);
      }
      async function assertBottomTabs(lastSelector) {
        const max = await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight);
        for (const scroll of [0, Math.floor(max / 2), max]) {
          await page.evaluate((y) => window.scrollTo(0, y), scroll);
          await settle();
          const e = await page.evaluate((selector) => {
            const nav = document.querySelector('.bottom-tabs');
            const tabs = nav.getBoundingClientRect();
            return {
              position: getComputedStyle(nav).position, top: tabs.top, bottom: tabs.bottom, viewport: innerHeight,
              lastBottom: document.querySelector(selector).getBoundingClientRect().bottom,
              hittable: nav.contains(document.elementFromPoint(Math.floor(innerWidth / 2), Math.floor(innerHeight - 10))),
            };
          }, lastSelector);
          assert.equal(e.position, 'fixed');
          assert.ok(Math.abs(e.bottom - e.viewport) < 1 && e.hittable);
          if (scroll === max) assert.ok(e.lastBottom < e.top, 'end of tab is above the navigation');
        }
        await page.evaluate(() => window.scrollTo(0, 0));
      }
      await page.goto(url);
      await ready();
      await settle();
      await noOverflow();
      assert.equal(await page.title(), '하루몽글');
      assert.ok(await button('오늘 기록 저장').isDisabled());
      await page.getByText('기분을 골라 주세요', { exact:true }).waitFor();
      await page.getByText('15 XP에 알이 부화해요', {exact:true}).waitFor();
      const hatchEstimate = page.locator('.growth-estimate');
      assert.equal(await hatchEstimate.textContent(), '15 XP에 알이 부화해요');
      assert.equal(await textLineCount(hatchEstimate), 1, 'hatch copy fits on one line');
      await assertNoForecast(page.locator('.growth'));
      await assertFlatSurface('.room, .growth, .care-panel, .today-journal');
      await page.getByText('오늘 0 / 1', {exact:true}).waitFor();
      const ms = await page.locator('.growth-meter-fill').evaluate((el) => getComputedStyle(el).transitionDuration);
      assert.equal(ms, width === 320 ? '0s' : '0.3s');
      assert.equal(await page.locator('.growth-xp').innerText(), '0 / 15 XP');
      await assertFirstScreen();
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), '설정');
      assert.equal(await button('설정').evaluate((el) => getComputedStyle(el).outlineStyle), 'solid');
      await button('설정').evaluate((el) => el.blur());
      await assertBottomTabs('.today > :last-child');
      if (width === 320 || width === 390) {
        await page.setViewportSize({ width, height: 720 });
        await assertFirstScreen();
        await page.setViewportSize({ width, height: 844 });
      }
      const box = await button('오늘 기록 저장').boundingBox();
      assert.ok(box.height >= 44);
      const scene = page.locator('.scene canvas');
      assert.deepEqual(await scene.evaluate((el) => [el.width, el.height]), [192, 144]);
      for (const id of ['room', 'egg'].filter((id) => artFiles.includes(id + '.png'))) {
        await page.waitForFunction(
          (path) => performance.getEntriesByName(location.origin + path).some((r) => r.decodedBodySize > 0),
          '/art/diary/' + id + '.png',
        );
      }
      if (process.env.REQUIRE_DIARY_ART === '1') {
        await page
          .locator('.scene canvas[data-room-asset="room.png"][data-pet-asset="egg.png"][data-nearest="true"]')
          .waitFor();
      }
      const blankScene = page.locator('.room .scene canvas');
      assert.equal(await blankScene.getAttribute('data-room-items'), '');
      assert.equal(await blankScene.getAttribute('data-room-theme'), DEFAULT_THEME);
      await screenshot('haru-theme-empty-390');
      await screenshot('haru-mongle-ui-01-today-390');
      const preview = button('45 XP에 새 친구 만나기');
      assert.equal(await textLineCount(preview), 1, 'growth preview link fits on one line');
      if (width === 320 || width === 390) await screenshot('haru-mongle-growth-' + width, width);
      if (width === 390 && mocked) {
        const date = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
        const history = fresh(date);
        [
          ['soso', '창가에서 조용히 차를 마셨다.'],
          ['tired', '따뜻한 담요를 꺼냈다.'],
          ['angry', '책을 한 장만 읽고 쉬었다.'],
        ].forEach(([mood, memo], i) => {
          history.days[shiftDay(date, -i - 1)] = { mood, memo, rewarded: true, care: [] };
        });
        data.set(key, JSON.stringify(history));
        await page.reload();
        await ready();
      }
      const beforePreview = data.get(key);
      await preview.click();
      const previewDialog = page.getByRole('dialog', {name:'다섯 친구 미리보기'});
      assert.deepEqual(await previewDialog.locator('.route-card small').allTextContents(),
        ['고양이', '강아지', '토끼', '여우', '용']);
      assert.equal(await previewDialog.getByRole('radio').count(), 0);
      await assertParagraphWrapping(previewDialog.locator('p'));
      if (width === 390 && mocked && process.env.REVIEW_DIR && process.env.REQUIRE_DIARY_ART === '1') {
        await previewDialog.locator('.route-card canvas[data-pet-asset]').last().waitFor();
      }
      await screenshot('haru-mongle-route-preview-390');
      await previewDialog.getByRole('button', {name:'닫기'}).click();
      assert.equal(data.get(key), beforePreview);
      await button('꾸미기').click();
      const emptyDecor = page.getByRole('dialog', {name:'방 꾸미기'});
      assert.equal(await emptyDecor.getByRole('button', { name:'비우기' }).getAttribute('aria-pressed'), 'true');
      assert.equal(await emptyDecor.getByRole('list', { name:'창문 소품 선택' }).getByRole('listitem').count(), 4);
      await emptyDecor.getByRole('button', { name:'햇살 모빌 상점에서 보기' }).waitFor();
      await emptyDecor.getByRole('button', {name:'닫기'}).click();
      await button('기뻐요').click();
      await page.getByText('한 줄을 적어 주세요', {exact:true}).waitFor();
      assert.ok(await button('오늘 기록 저장').isDisabled());
      await memo.fill('  ');
      assert.ok(await button('오늘 기록 저장').isDisabled());
      await memo.fill(chosen);
      await button('기록 모아보기').click();
      await button('오늘의 일기').click();
      assert.equal(await memo.inputValue(), chosen);
      await memo.dispatchEvent('compositionstart');
      await memo.evaluate((el) => el.form.requestSubmit());
      assert.ok(await button('오늘 기록 저장').isEnabled());
      await memo.dispatchEvent('compositionend');
      await button('오늘 기록 저장').click();
      await page.getByText('오늘의 햇살을 한 장 간직할게.').waitFor();
      const firstHatch = page.getByRole('dialog', { name: '조금 더 자랐어요' });
      await summary.waitFor();
      assert.equal(await firstHatch.count(), 0);
      assert.equal(await page.locator('.growth-xp').innerText(), '10 / 15 XP');
      assert.match(await summary.innerText(), /늦은 산책에서 작은 잎을 보았다/);
      assert.equal(await summary.locator('[data-journal-reward]').innerText(), '+10 XP · 별조각 +3');
      assert.equal(await memo.count(), 0);
      await page.locator('.app-toast.is-visible').waitFor();
      await summary.evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await screenshot('haru-polish-journal-390');
      await summary.getByRole('button', {name:'수정', exact:true}).click();
      assert.equal(await memo.inputValue(), chosen);
      await memo.fill('저장하면 안 되는 초안');
      await button('취소').click();
      assert.match(await summary.innerText(), /늦은 산책에서 작은 잎을 보았다/);
      await page.evaluate(() => window.scrollTo(0, 0));
      await assertFirstScreen();
      const meter = page.getByRole('progressbar', { name: '성장 진행률' });
      const beforeCare = Number(await meter.getAttribute('value'));
      if (width === 390 && mocked && process.env.REVIEW_DIR)
        await page.locator('.app-toast.is-visible').waitFor({state:'hidden'});
      // Dispatch all four actions before another render. The mutable game state
      // must reject even clicks that reached the previous UI while it was enabled.
      await page.locator('.care-panel .care button').evaluateAll((buttons) => buttons.forEach((item) => item.click()));
      assert.equal(await page.locator('.growth-xp').innerText(), '14 / 15 XP');
      assert.ok(Number(await meter.getAttribute('value')) > beforeCare);
      assert.match(await page.locator('.care-reward').textContent(), /\+4 XP · 별조각 \+2/);
      await page.getByRole('heading', {name:'오늘 돌봄 완료'}).waitFor();
      await page.getByText('오늘 1 / 1', {exact:true}).waitFor();
      await page.getByText('오늘은 돌봤어요. 내일 다시 골라요.', {exact:true}).waitFor();
      assert.ok(await button('물 마시기 완료').locator('.care-check').isVisible());
      assert.equal(await page.locator('.care-panel .care .care-not-chosen[aria-disabled="true"]').count(), 3);
      for (const id of ['산책', '쉬기', '쓰다듬기']) {
        assert.ok(await button(id).isDisabled());
        assert.equal(await button(id).getAttribute('aria-disabled'), 'true');
        await button(id).dispatchEvent('click');
        assert.ok((await button(id).boundingBox()).height >= 44);
      }
      await button('펫 쓰다듬기').click();
      assert.equal(await page.locator('.growth-xp').innerText(), '14 / 15 XP');
      assert.equal(await firstHatch.count(), 0);
      await assertFirstScreen();
      if (mocked) {
        assert.deepEqual(state().days[state().doneDate].care, ['water']);
        assert.deepEqual([state().runXp, state().coins], [14, 5]);
      }
      await screenshot('haru-single-care-390');

      await summary.getByRole('button', {name:'수정', exact:true}).click();
      await memo.fill(chosen + ' 또 만나자.');
      await button('오늘 기록 수정').click();
      await summary.waitFor();
      assert.equal(await page.locator('.growth-xp').innerText(), '14 / 15 XP');
      const title = page.getByRole('heading', { name: '기록 모아보기' });
      await button('기록 모아보기').click();
      await title.waitFor();
      await assertBottomTabs('.archive .timeline:last-child');
      const stamp = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
      await button(stamp + ' 기뻐요').click();
      assert.equal(await page.locator('.paper p').textContent(), chosen + ' 또 만나자.');
      assert.match(await page.locator('.paper').innerText(), /물 마시기/);
      if (width === 390 && mocked && process.env.REVIEW_DIR) {
        await page.locator('.app-toast.is-visible').waitFor({ state:'hidden' });
        await page.locator('.paper').evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await settle();
        await screenshot('haru-mongle-ui-02-journal-timeline-390');
      }
      const dateCell = await page.locator('.calendar button').first().boundingBox();
      assert.ok(dateCell.width >= 44 && dateCell.height >= 44, 'each calendar date has a 44px target');
      await button('이전 달').click();
      await page.getByRole('heading', { name: '기록 없는 날' }).waitFor();
      await button('다음 달').click();
      await page.locator('.timeline').first().click();
      await noOverflow();
      await button('오늘의 일기').click();
      await button('도감').click();
      assert.equal(await page.locator('.dex button').count(), 22);
      if (process.env.REQUIRE_DIARY_ART === '1') {
        for (const id of petArt.filter((name) => !name.endsWith('-rest'))) {
          await page.locator('.dex canvas[data-pet-asset="' + id + '.png"][data-nearest="true"]').waitFor({state:'attached'});
        }
      }
      await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('dialog').count(), 0);
      await button('설정').click();
      const noticeSwitch = page.getByRole('switch', { name: '돌봄 알림 설정' });
      const track = noticeSwitch.locator('.switch-track');
      const trackColor = () => track.evaluate((el) => getComputedStyle(el).backgroundColor);
      assert.equal(await noticeSwitch.getAttribute('aria-checked'), 'true');
      assert.equal(await noticeSwitch.locator('small').innerText(), '켜짐');
      assert.match(await track.evaluate((el) => getComputedStyle(el).justifyContent), /^(?:flex-|flow-)?end$/);
      assert.ok((await noticeSwitch.boundingBox()).height >= 44);
      const enabledColor = await trackColor();
      await noticeSwitch.click();
      assert.equal(await noticeSwitch.getAttribute('aria-checked'), 'false');
      assert.equal(await noticeSwitch.locator('small').innerText(), '꺼짐');
      assert.notEqual(await trackColor(), enabledColor);
      await button('펫 소식 공유').click();
      const manual = page.getByRole('textbox', { name: '공유 문구' });
      assert.match(await manual.inputValue(), /intoss:\/\/haru-dot-pet/);
      assert.ok(!(await manual.inputValue()).includes(chosen));
      await page.keyboard.press('Escape');
      if (mocked) {
        assert.equal(state().runXp, 14);
        assert.equal(state().coins, 5);
        assert.equal(data.get('harupet.notify.v1'), '0');
        await page.reload();
        await ready();
        assert.match(await summary.innerText(), /또 만나자\./);
        assert.equal(await summary.locator('[data-journal-reward]').count(), 0);
        await button('설정').click();
        assert.equal(await page.getByRole('switch').getAttribute('aria-checked'), 'false');
        const prefs = page.getByRole('dialog', {name:'설정'});
        const petName = prefs.getByRole('textbox', {name:'펫 이름'});
        await petName.fill('별몽');
        await petName.press('Enter');
        await prefs.getByRole('status').getByText('저장했어요.', {exact:true}).waitFor();
        if (width === 390 && process.env.REVIEW_DIR) {
          await noticeSwitch.click();
          assert.equal(await noticeSwitch.getAttribute('aria-checked'), 'true');
          await screenshot('haru-mongle-settings-390');
          await noticeSwitch.click();
        }
        await page.evaluate(() => (window.allowCopy = true));
        await button('펫 소식 공유').click();
        await page.waitForFunction(() => window.copied?.includes('intoss://haru-dot-pet'));
        allowShare = true;
        await button('펫 소식 공유').click();
        await page.getByRole('status').filter({ hasText: '공유 창을 열었어요.' }).waitFor();
        assert.match(sent, /example.invalid/);
        await page.keyboard.press('Escape');
        const fixture = fresh(stamp);
        fixture.runXp = 14;
        data.set(key, JSON.stringify(fixture));
        await page.reload();
        await ready();
        await button('쉬기').click();
        await page.getByRole('dialog', { name: '조금 더 자랐어요' }).waitFor();
        await settle();
        if (process.env.REQUIRE_DIARY_ART === '1') {
          await page.locator('.evolve canvas[data-pet-asset="baby.png"][data-nearest="true"]').waitFor();
        }
        await page.locator('.evolve').evaluate(async (el) => {
          await Promise.all(el.getAnimations().map((animation) => animation.finished));
        });
        assert.equal(state().form, 'blob');
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '쉬기 완료');
        await button('도감').click();
        await page.locator('.dex button').first().click();
        assert.equal(state().form, 'egg');
        await page.locator('.app-toast').getByText('알 모습으로 바꿨어요.').waitFor();
        assert.equal(await page.getByRole('dialog').count(), 0);
        const legacy = {
          ...fresh(stamp),
          v: 1,
          xp: 350,
          form: 'cat3',
          unlocked: ['egg', 'blob', 'cat3', 'dog3'],
          route: 'cat',
          name: '별콩',
          streak: 5,
          lastCare: shiftDay(stamp, -1),
          done: { rest: true },
          moodDate: stamp,
          mood: 'tired',
        };
        data.set(key, JSON.stringify(legacy));
        await page.reload();
        await ready();
        await page.getByRole('heading', { name: '별콩의 방' }).waitFor();
        assert.ok(await button('쉬기 완료').isDisabled());
        assert.equal(await memo.inputValue(), '');
        await memo.fill('이전 펫과 새 기록');
        await button('오늘 기록 저장').click();
        assert.equal(state().runXp, 350);
        data.set(key, '{unreadable');
        await page.reload();
        await ready();
        await button('쉬기').click();
        await page.getByText('기기 저장을 확인할 수 없어요.', { exact: false }).waitFor();
        assert.equal(data.get(key), '{unreadable');
        const choosing = { ...fresh(stamp), runXp: 46, totalXp: 46, runStages: ['blob'], form: 'blob', unlocked: ['egg', 'blob'] };
        data.set(key, JSON.stringify({ ...choosing, runXp: 20, totalXp: 20 }));
        await page.reload();
        await ready();
        const friendPreview = page.locator('.growth-preview-action');
        assert.equal(await page.locator('.growth-xp').innerText(), '20 / 45 XP');
        assert.equal((await friendPreview.textContent()).trim(), '45 XP에 새 친구 만나기');
        assert.equal(await page.locator('.growth-estimate, .growth-preview-eta').count(), 0);
        const friendRow = await friendPreview.evaluate((el) => {
          const label = el.querySelector('button').getBoundingClientRect();
          const guide = el.nextElementSibling.getBoundingClientRect();
          return label.right < guide.left;
        });
        assert.equal(friendRow, true);
        assert.equal(await textLineCount(friendPreview.locator('button')), 1);
        await assertNoForecast(page.locator('.growth'));
        await noOverflow();
        await assertFirstScreen();
        data.set(key, JSON.stringify(choosing));
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '46 / 45 XP');
        const openRoute = button('새 친구 만나기');
        const routeSheet = page.getByRole('dialog', { name: '함께할 친구' });
        const confirm = button('이 친구로 키우기');
        const cards = routeSheet.getByRole('radio');
        const cat = routeSheet.getByRole('radio', { name: '아기냥' });
        const dog = routeSheet.getByRole('radio', { name: '아기멍' });
        await openRoute.click();
        assert.equal(await cards.count(), 5);
        assert.ok(await confirm.isDisabled());
        await cat.click();
        assert.ok(await cat.isChecked());
        assert.deepEqual(state(), choosing);
        await page.keyboard.press('Escape');
        await routeSheet.waitFor({ state: 'hidden' });
        await openRoute.click();
        assert.ok(await confirm.isDisabled());
        assert.ok(!(await cat.isChecked()) && !(await dog.isChecked()));
        await cat.focus();
        await page.keyboard.press('Space');
        assert.ok(await cat.isChecked());
        await page.keyboard.press('ArrowRight');
        assert.ok(await dog.isChecked());
        assert.deepEqual(state(), choosing);
        await cat.click();
        const cardBoxes = await routeSheet.locator('.route-card').evaluateAll((cards) =>
          cards.map((card) => {
            const { left, right, top, bottom } = card.getBoundingClientRect();
            return { left, right, top, bottom };
          }),
        );
        assert.ok(
          cardBoxes.every((box) => box.left >= 0 && box.right <= width && box.top >= 0 && box.bottom <= 844),
        );
        const confirmBox = await confirm.boundingBox();
        assert.ok(confirmBox.y + confirmBox.height <= 844);
        if (process.env.REQUIRE_DIARY_ART === '1') {
          for (const {id} of ROUTES) await routeSheet.locator('canvas[data-pet-asset="' + id + '1.png"]').waitFor();
        }
        await routeSheet.getByRole('radio', { name: forms.dragon1.name }).click();
        assert.ok(await routeSheet.getByRole('radio', { name: forms.dragon1.name }).isChecked());
        await cat.click();
        await confirm.click();
        await routeSheet.waitFor({ state: 'hidden' });
        const friend = page.getByRole('dialog', {name:'새 친구를 만났어요'});
        await friend.getByRole('heading', {name:forms.cat1.name}).waitFor();
        await friend.getByRole('button', {name:'닫기'}).click();
        assert.equal(await page.locator('.growth-xp').innerText(), '46 / 100 XP');
        assert.deepEqual([state().route, state().runXp, state().form], ['cat', 46, 'blob']);
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '46 / 100 XP');
        await button('도감').click();
        const dex = page.getByRole('dialog', { name: '진화 도감' });
        const locks = dex.locator('.dex button[aria-label="잠긴 펫"]');
        assert.equal(await dex.locator('details[data-route-id="cat"]').getAttribute('open'), '');
        assert.equal(await dex.locator('details[data-route-id="fox"]').getAttribute('open'), null);
        const foxGroup = dex.locator('details[data-route-id="fox"]');
        await foxGroup.locator('summary').click();
        assert.equal(await foxGroup.getAttribute('open'), '');
        await foxGroup.locator('summary').click();
        assert.equal(await locks.count(), 20);
        assert.equal(await dex.locator('.dex-group').count(), 6);
        for (const lock of await locks.all()) {
          assert.ok(await lock.isDisabled());
          assert.equal(await lock.locator('b').textContent(), '???');
          assert.match(await lock.locator('small').textContent(), /^(100|190|320|480) XP$/);
          const silhouette = lock.locator('canvas');
          assert.equal(await silhouette.getAttribute('aria-label'), null);
          assert.equal(await silhouette.getAttribute('aria-hidden'), 'true');
          assert.equal(
            await silhouette.evaluate((el) => getComputedStyle(el).filter),
            'brightness(0) saturate(0)',
          );
          assert.equal(await lock.locator('.dex-lock svg').count(), 1);
        }
        const unlocked = dex.getByRole('button', { name: '아기 몽글이 수집함' });
        assert.equal(await unlocked.locator('canvas').evaluate((el) => getComputedStyle(el).filter), 'none');
        if (process.env.REQUIRE_DIARY_ART === '1') {
          for (const id of petArt.filter((name) => !name.endsWith('-rest'))) {
            await dex.locator('canvas[data-pet-asset="' + id + '.png"]').waitFor({state:'attached'});
          }
        }
        if (width === 390) {
          await dex.evaluate((el) => { el.scrollTop = 0; });
        }
        await page.keyboard.press('Escape');
        const completed = {
          ...choosing,
          runXp: 480,
          runStages: ['blob', 'cat1', 'cat2', 'cat3', 'cat4'],
          route: 'cat',
          form: 'cat4',
          unlocked: ['egg', 'blob', 'cat1', 'cat2', 'cat3', 'cat4'],
        };
        data.set(key, JSON.stringify(completed));
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '480 XP');
        assert.equal(await page.getByRole('progressbar', { name: '성장 진행률' }).count(), 0);
        await page.getByRole('heading', { name: '최종 모습과 함께 지내는 중' }).waitFor();
        assert.match(await page.locator('.growth-shop-followup').innerText(), /20/);
        const newRoute = ['rabbit', 'fox', 'dragon'][[320, 390, 430].indexOf(width)];
        data.set(key, JSON.stringify(choosing));
        await page.reload();
        await ready();
        await openRoute.click();
        const newPet = routeSheet.getByRole('radio', { name: forms[newRoute + '1'].name });
        await newPet.click(); // Playwright scrolls the small modal to later cards as needed.
        assert.ok(await newPet.isChecked());
        await confirm.click();
        await routeSheet.waitFor({ state: 'hidden' });
        await friend.getByRole('heading', {name:forms[newRoute + '1'].name}).waitFor();
        await friend.getByRole('button', {name:'닫기'}).click();
        assert.equal(state().route, newRoute);
        assert.equal(state().runXp, 46);
        const growth = page.getByRole('region', { name: '내 펫 성장' });
        await growth.getByText('54 XP 남음', { exact: true }).waitFor();
        await assertNoForecast(growth);
        await growth.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await growth.getByRole('button', { name: '성장 가이드' }).click();
        const guide = page.getByRole('heading', { name: '성장 가이드', exact: true });
        await guide.waitFor();
        if (width === 390 && process.env.REVIEW_DIR) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await settle();
          await screenshot('haru-mongle-ui-05-growth-guide-390');
        }
        const table = page.getByRole('table', { name: '전체 성장 단계' });
        assert.equal(await table.locator('tbody tr').count(), 7);
        assert.deepEqual(await table.locator('tbody tr td:nth-child(2)').allTextContents(),
          ['0 XP', '15 XP', '45 XP', '100 XP', '190 XP', '320 XP', '480 XP']);
        assert.match(await table.locator('[aria-current="step"]').innerText(), /100 XP/);
        assert.deepEqual(await table.getByRole('columnheader').allTextContents(), ['단계', '누적 XP']);
        await assertNoForecast(page.locator('.growth-guide'));
        const guideBody = page.locator('.growth-explainer');
        const guideText = await guideBody.locator('p').allTextContents();
        assert.equal(guideText.length, 3);
        assert.match(guideText[0], /기록 \+10 XP.*돌보기.*\+4 XP.*하루 최대 14 XP/);
        assert.match(guideText[1], /45 XP에 고양이·강아지·토끼·여우·용 중 친구를 골라요/);
        assert.equal(guideText[2], '마지막 모습까지 키우면 새 알을 만날 수 있어요.');
        assert.ok(await guideBody.evaluate((el) => el.getBoundingClientRect().bottom < document.querySelector('.bottom-tabs').getBoundingClientRect().top),
          'all growth guide content fits above the fixed tabs');
        for (const paragraph of await page.locator('.growth-guide p').all()) {
          await assertParagraphWrapping(paragraph);
        }
        if (width === 390 && process.env.REVIEW_DIR) {
          await guideBody.evaluate((el) => el.scrollIntoView({ block: 'center' }));
          await settle();
          await screenshot('haru-mongle-growth-guide-390');
        }
        await noOverflow();
        await assertBottomTabs('.growth-explainer');
        await button('기록').click();
        await page.getByRole('heading', { name: '기록 모아보기' }).waitFor();

        // Fixture only: care crosses a threshold even with no diary or mood.
        const beforeEvolve = { ...choosing, route: newRoute, runXp: 96 };
        data.set(key, JSON.stringify(beforeEvolve));
        await page.reload();
        await ready();
        await button('쉬기').click();
        const evolved = page.getByRole('dialog', { name: '조금 더 자랐어요' });
        await evolved.getByRole('heading', { name: forms[newRoute + '1'].name }).waitFor();
        assert.equal(state().runXp, 100);
        assert.equal(state().form, newRoute + '1');
        assert.equal(state().days[stamp].memo, '');
        if (process.env.REQUIRE_DIARY_ART === '1') {
          await evolved.locator('canvas[data-pet-asset="' + newRoute + '1.png"]').waitFor();
        }
        await evolved.getByRole('button', { name: '닫기' }).click();
        assert.equal(await page.getByText('즉시 성장', { exact: false }).count(), 0);

        const previousProfile = {
          ...fresh(stamp), v: 4, route: newRoute, xp: 200, name: '별콩', form: newRoute + '1',
          unlocked: ['egg', 'blob', newRoute + '1'], coins: 58,
          days: { [stamp]: { memo: '오래된 일기', mood: 'soso', rewarded: true, care: [] } },
        };
        data.set(key, JSON.stringify(previousProfile));
        await page.reload();
        await ready();
        await page.getByRole('heading', {name:'별콩의 방'}).waitFor();
        await page.locator('.room-meta').getByText(forms[newRoute + '2'].name, {exact: true}).waitFor();
        assert.equal(await page.locator('.growth-xp').innerText(), '200 / 320 XP');
        assert.match(await summary.innerText(), /오래된 일기/);
        await button('도감').click();
        assert.ok(await dex.locator('[data-form="' + newRoute + '2"]').isEnabled());
        assert.ok(await dex.locator('[data-form="' + newRoute + '3"]').isDisabled());
        assert.equal(await dex.locator('details[open]').count(), 1);
        assert.match(await dex.locator('.dex-count').innerText(), /4\s*\/\s*22/);
        await screenshot('haru-polish-dex-390');
        await screenshot('haru-mongle-ui-06-dex-390');
        await page.keyboard.press('Escape');


        if (width === 390 && process.env.SCENE_REVIEW_DIR && process.env.REQUIRE_DIARY_ART === '1') {
          await mkdir(process.env.SCENE_REVIEW_DIR, { recursive: true });
          for (const { id: route, name } of ROUTES.filter(({id}) => !['cat', 'dog'].includes(id))) {
            const stages = [1, 2, 3, 4].map((stage) => route + stage);
            const collection = {
              ...fresh(stamp), runXp: 480, runStages: ['blob', ...stages], route, form: route + '4', unlocked: ['egg', 'blob', ...stages],
            };
            data.set(key, JSON.stringify(collection));
            await page.reload();
            await ready();
            await button('도감').click();
            for (const id of stages) {
              const tile = dex.locator('[data-form="' + id + '"]');
              const portrait = tile.locator('canvas[data-pet-asset="' + id + '.png"]');
              await portrait.waitFor();
              assert.ok(await tile.isEnabled());
              const src = await portrait.evaluate((canvas) => canvas.toDataURL('image/png'));
              await writeFile(join(process.env.SCENE_REVIEW_DIR, id + '.png'), Buffer.from(src.split(',')[1], 'base64'));
            }
            await page.keyboard.press('Escape');
          }
          const routes = ROUTES.filter(({id}) => !['cat', 'dog'].includes(id)).map(({id, name}) => ({
            name, stages: [1,2,3,4].map(n => ({ id: id+n, ...forms[id+n] })),
          }));
          await writeFile(join(process.env.SCENE_REVIEW_DIR, 'routes.json'), JSON.stringify(routes));
        }
      }
      async function testNewRun() {
        const stamp = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
        const hatchUi = page.getByRole('dialog', { name: '조금 더 자랐어요' });
        const dex = page.getByRole('dialog', { name: '진화 도감' });
        const newEgg = button('새 알 만나기');
        const confirmation = page.getByRole('dialog', { name: '새 알 만나기' });
        const prior = {
          ...fresh(stamp), runXp: 476, route: 'cat', form: 'cat3',
          unlocked: ['egg', 'blob', 'cat1', 'cat2', 'cat3'],
          runStages: ['blob', 'cat1', 'cat2', 'cat3'],
          coins: 77, name: '별몽', streak: 3, lastCare: stamp,
          items: ['button-pot'], placed: { sill: 'button-pot' }, theme: 'night',
          themes: [DEFAULT_THEME, 'night'], notify: false,
          days: { [stamp]: { memo: '처음 친구와 남긴 기록', mood: 'soso', rewarded: true, care: [] } },
          coinDays: { [stamp]: { entry: true, care: [] } },
        };
        const location = '.room .scene canvas';
        function loadProfile(profile) {
          data.set(key, JSON.stringify(profile));
          return page.reload().then(ready);
        }
        async function currentView(expected) {
          await page.locator('.growth-xp').getByText(expected, { exact:true }).waitFor();
        }

        // The active 476 XP run has not finished, including on the Dex entry point.
        await loadProfile(prior);
        await currentView('476 / 480 XP');
        assert.equal(await newEgg.count(), 0);
        await button('도감').click();
        assert.equal(await dex.getByRole('button', { name:'새 알 만나기' }).count(), 0);
        await dex.getByRole('button', { name:'닫기' }).click();
        await button('쉬기').click();
        await hatchUi.getByRole('heading', { name:'왕관냥' }).waitFor();
        await hatchUi.getByRole('button', { name:'닫기' }).click();
        await currentView('480 XP');
        const finished = state();
        assert.equal(finished.coins, 79);
        assert.equal(finished.runStages.at(-1), 'cat4');
        if (process.env.REQUIRE_DIARY_ART === '1') {
          // 쉬기를 골랐으니 진화한 펫도 누운 모습(cat4-rest)으로 이어진다.
          await page.locator(location + '[data-pet-asset="cat4.png"], ' + location + '[data-pet-asset="cat4-rest.png"]').waitFor();
        }
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle();
        if (width === 390 && process.env.REVIEW_DIR) await page.locator('.care-reward').waitFor({ state:'hidden' });
        await screenshot('haru-mongle-new-egg-480-390');

        await button('도감').click();
        await dex.getByRole('button', { name:'새 알 만나기' }).click();
        await confirmation.getByText('도감·일기·별조각·방 테마·소품은 그대로 남고, 새 알부터 다른 친구를 키워 볼 수 있어요.').waitFor();
        if (process.env.REQUIRE_DIARY_ART === '1') {
          await confirmation.locator('.new-run-emblem canvas[data-pet-asset="egg.png"]').waitFor();
        }
        await noOverflow();
        await screenshot('haru-mongle-new-egg-confirm-390');
        await confirmation.getByRole('button', { name:'취소' }).click();
        await dex.waitFor();
        assert.deepEqual(state(), finished);
        await dex.getByRole('button', { name:'닫기' }).click();
        await newEgg.click();
        await confirmation.getByRole('button', { name:'새 알 만나기' }).click();
        await confirmation.waitFor({ state:'hidden' });
        await currentView('0 / 15 XP');
        assert.deepEqual(state(), { ...finished, runXp: 0, runStages: [], route: null, form: 'egg', generation: 2 });
        assert.equal(data.get('harupet.notify.v1'), '0');
        assert.equal(await page.locator(location).getAttribute('data-room-theme'), 'night');
        assert.equal(await page.locator(location).getAttribute('data-room-items'), 'button-pot');
        assert.equal(await newEgg.count(), 0);
        await page.getByText('2번째 알 · 함께한 친구 1마리', { exact:true }).waitFor();
        assert.ok(await button('물 마시기').isDisabled());
        assert.ok(await button('쉬기 완료').isDisabled());

        await button('도감').click();
        await dex.getByText('지금 모습', { exact:false }).waitFor();
        await dex.getByText('알', { exact:true }).last().waitFor();
        assert.equal(await dex.locator('.dex-count').innerText(), '6/22');
        await dex.locator('[aria-label="내 별조각 79개"]').waitFor();
        assert.equal(await dex.getByRole('button', { name:'새 알 만나기' }).count(), 0);
        const catGroup = dex.locator('details[data-route-id="cat"]');
        await catGroup.locator('summary').click();
        assert.ok(await catGroup.getByRole('button', { name:'왕관냥 수집함' }).isEnabled());
        await screenshot('haru-mongle-new-egg-dex-390');
        await catGroup.getByRole('button', { name:'왕관냥 수집함' }).click();
        await page.locator('.app-toast').getByText('왕관냥 모습으로 바꿨어요.').waitFor();
        assert.equal(await page.getByRole('dialog').count(), 0);
        assert.equal(state().form, 'cat4');
        assert.deepEqual(state().runStages, []);

        // Re-cross the new thresholds while wearing the old friend. This cannot
        // come from the lifetime dex or turn the visit into a new reward today.
        // Shift the fixture's recorded days back one day to simulate the next
        // morning without changing the real clock or clearing historical rows.
        function nextMorning(profile, runXp) {
          const days = Object.fromEntries(Object.entries(profile.days).map(([day, row]) => [shiftDay(day, -1), row]));
          return { ...profile, runXp, days, coinDays: {}, start: shiftDay(profile.start, -1),
            lastCare: profile.lastCare ? shiftDay(profile.lastCare, -1) : null };
        }
        await loadProfile(nextMorning(state(), 12));
        await button('산책').click();
        await hatchUi.getByRole('heading', { name:'아기 몽글이' }).waitFor();
        assert.equal(state().runXp, 16);
        assert.deepEqual(state().runStages, ['blob']);
        assert.equal(state().form, 'cat4');
        await hatchUi.getByRole('button', { name:'닫기' }).click();
        await loadProfile(nextMorning(state(), 42));
        assert.equal(await button('새 친구 만나기').count(), 0);
        await button('쓰다듬기').click();
        await button('새 친구 만나기').click();
        const choices = page.getByRole('dialog', { name:'함께할 친구' });
        const completedChoice = choices.getByRole('radio', { name:'아기냥' });
        await choices.getByText('고양이 · 완성', { exact:true }).waitFor();
        await completedChoice.click();
        assert.ok(await completedChoice.isChecked());
        await choices.getByRole('radio', { name:'아기토' }).click();
        await choices.getByRole('button', { name:'이 친구로 키우기' }).click();
        const friend = page.getByRole('dialog', { name:'새 친구를 만났어요' });
        await friend.getByRole('heading', { name:'아기토' }).waitFor();
        assert.deepEqual([state().route, state().runXp, state().generation], ['rabbit', 46, 2]);
        assert.deepEqual(state().runStages, ['blob']);
        assert.deepEqual(state().unlocked, finished.unlocked);
        await friend.getByRole('button', { name:'닫기' }).click();
        await button('도감').click();
        assert.ok(await dex.locator('details[data-route-id="rabbit"] .dex-my-route').isVisible());
        await dex.getByRole('button', { name:'닫기' }).click();

        const { runXp, runStages, generation, ...v6 } = finished;
        await loadProfile({ ...v6, xp: 380, v: 6 });
        await currentView('380 XP');
        await newEgg.waitFor();
        assert.equal(state().v, 7);
        await loadProfile({ ...v6, xp: 240, v: 6, form: 'cat3', unlocked: prior.unlocked });
        await currentView('240 / 320 XP');
        assert.equal(await newEgg.count(), 0);
        assert.deepEqual(state().runStages, ['blob', 'cat1', 'cat2']);
        assert.ok(state().unlocked.includes('cat3'));
        assert.equal(state().coins, finished.coins);
        assert.equal(state().theme, finished.theme);
        assert.equal(state().days[stamp].memo, prior.days[stamp].memo);
        assert.equal(state().totalXp, 240);

        const { totalXp: _counter, ...v7WithoutCounter } = finished;
        await loadProfile(v7WithoutCounter);
        await page.locator('.growth .growth-total').getByText('480 XP', { exact:true }).waitFor();
        assert.equal(state().totalXp, 480);

        const active = {
          ...finished, runXp: 510, totalXp: 990, generation: 2,
          days: { ...finished.days, [stamp]: { memo: '', mood: null, rewarded: false, care: [] } },
          coinDays: {},
        };
        await loadProfile(active);
        await currentView('510 XP');
        const totalCard = page.locator('.growth .growth-total');
        await totalCard.getByText('990 XP', { exact:true }).waitFor();
        await button('기뻐요').click();
        await memo.fill('오늘도 같이 자랐어요.');
        await button('오늘 기록 저장').click();
        await currentView('520 XP');
        await totalCard.getByText('1,000 XP', { exact:true }).waitFor();
        assert.equal(await hatchUi.count(), 0);
        await page.evaluate(() => window.scrollTo(0, 0));
        await button('물 마시기').click();
        await currentView('524 XP');
        await totalCard.getByText('1,004 XP', { exact:true }).waitFor();
        assert.deepEqual([state().runXp, state().totalXp], [524, 1004]);
        assert.equal(await page.getByRole('progressbar', { name:'성장 진행률' }).count(), 0);
        assert.equal(await hatchUi.count(), 0);
        assert.equal(await page.locator('.care-panel .care .care-not-chosen[aria-disabled="true"]').count(), 3);
        await noOverflow();
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle();
        await screenshot('haru-mongle-lifetime-xp-390');
        await button('도감').click();
        await dex.locator('.growth-total').getByText('1,004 XP', { exact:true }).waitFor();
        await dex.getByRole('button', { name:'새 알 만나기' }).click();
        await confirmation.getByText('지금까지 쌓은 총 누적 XP는 그대로 남아요.', { exact:true }).waitFor();
        await confirmation.getByRole('button', { name:'새 알 만나기' }).click();
        await currentView('0 / 15 XP');
        await totalCard.getByText('1,004 XP', { exact:true }).waitFor();
        assert.deepEqual([state().runXp, state().totalXp, state().generation], [0, 1004, 3]);
      }
      async function testShopAndAds() {
        const stamp = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
        const fixture = fresh(stamp);
        fixture.v = 5;
        delete fixture.theme;
        delete fixture.themes;
        fixture.items = ['button-pot'];
        fixture.placed = { sill: 'button-pot' };
        fixture.coins = 220;
        fixture.xp = 200;
        fixture.form = 'cat2';
        fixture.route = 'cat';
        fixture.unlocked = ['egg', 'blob', 'cat1', 'cat2'];
        fixture.days[stamp] = { memo: '창밖을 보고 마음이 편안해졌다.', mood: 'soso', rewarded: true, care: [] };
        data.set(key, JSON.stringify(fixture));
        await page.reload();
        await ready();

        await page.waitForFunction(async (key) => JSON.parse(await window.testRead(key)).v === 7, key);
        assert.deepEqual(state().items, ['button-pot']);
        assert.deepEqual(state().placed, { sill: 'button-pot' });
        assert.deepEqual(state().themes, [DEFAULT_THEME]);

        await button('상점').click();
        await page.getByRole('heading', { name: '방 꾸미기 상점' }).waitFor();
        assert.equal(await page.locator('.shop-item[data-item]').count(), ITEMS.length);
        assert.equal(await page.locator('.shop-item[data-theme]').count(), ROOM_THEMES.length);
        assert.deepEqual(await page.locator('.shop-group[data-slot] > h2').allTextContents(),
          Object.values(SLOTS).map(({label}) => label));
        await noOverflow();
        await assertBottomTabs('.shop-footnote');

        const themeShelf = page.getByRole('region', {name: '방 테마'});
        if (width === 390 && process.env.REVIEW_DIR) {
          await page.evaluate(() => window.scrollTo(0, 0));
          await settle();
          await screenshot('haru-mongle-ui-04-shop-390');
          await themeShelf.evaluate((el) => el.scrollIntoView({block:'center'}));
          await settle();
          await screenshot('haru-theme-shop-390');
        }
        const theme = ROOM_THEMES.find(t => t.id === 'night');
        await button(theme.name + ' 구매').click();
        await page.getByRole('dialog', { name: theme.name + ' 구매' }).waitFor();
        await button('구매 확정').click();
        await button(theme.name + ' 적용하기').waitFor();
        assert.equal(await button(theme.name + ' 적용하기').getAttribute('aria-pressed'), 'false');
        assert.equal(state().theme, DEFAULT_THEME);
        assert.ok(state().themes.includes(theme.id));

        const sample = ['button-pot', 'patch-rug', 'star-garland'].map(id => ITEMS.find(item => item.id === id));
        const alternative = ITEMS.find(item => item.id === 'mini-cactus');
        const purchases = [...sample.slice(1), alternative];
        for (const item of purchases) {
          await button(item.name + ' 구매').click();
          await page.getByRole('dialog', { name: item.name + ' 구매' }).waitFor();
          await button('구매 확정').click();
          if (item === alternative) continue;
          await button(item.name + ' 방에 두기').click();
          const removed = button(item.name + ' 방에서 빼기');
          assert.equal(await removed.getAttribute('aria-pressed'), 'true');
        }
        const remaining = fixture.coins - theme.price - purchases.reduce((sum, item) => sum + item.price, 0);
        await button('보유 6').click();
        assert.equal(await page.locator('.shop-item[data-item]').count(), 4);
        assert.equal(await page.locator('.shop-item[data-theme]').count(), 2);
        await noOverflow();
        await button('오늘의 일기').click();
        await page.locator('.scene canvas').evaluate((canvas) => canvas.scrollIntoView({ block: 'center' }));
        const placement = page.locator('.scene canvas');
        assert.deepEqual((await placement.getAttribute('data-room-items')).split(' ').sort(), sample.map(item => item.id).sort());
        await page.waitForFunction(() => document.querySelector('.scene canvas').dataset.roomAsset === 'room.png');
        await assertRoomPixels(page, sample.flatMap(({ id }) => spriteSamples(id)));

        await button('꾸미기').click();
        const decor = page.getByRole('dialog', {name:'방 꾸미기'});
        const decorButton = (name) => decor.getByRole('button', {name, exact:true});
        await decorButton('창턱').click();
        const pot = decorButton('단추 화분');
        const cactus = decorButton('미니 선인장');
        const empty = decorButton('비우기');
        const smallScene = decor.locator('.decor-thumb canvas');
        assert.equal(await pot.getAttribute('aria-pressed'), 'true');
        assert.equal(await empty.getAttribute('aria-pressed'), 'false');
        await screenshot('haru-theme-decor-390');
        await screenshot('haru-mongle-ui-03-decor-390');
        await cactus.click();
        assert.equal(await cactus.getAttribute('aria-pressed'), 'true');
        assert.equal(await pot.getAttribute('aria-pressed'), 'false');
        assert.ok((await smallScene.getAttribute('data-room-items')).includes('mini-cactus'));
        assert.equal(state().placed.sill, 'mini-cactus');
        await empty.click();
        assert.equal(await empty.getAttribute('aria-pressed'), 'true');
        assert.ok(!Object.hasOwn(state().placed, 'sill'));
        assert.equal(state().items.length, 4);
        await pot.click();
        assert.equal(state().placed.sill, 'button-pot');

        await decor.getByRole('button', {name:'방 테마'}).click();
        const baseTheme = decorButton('노을 다락방');
        const nightTheme = decorButton(theme.name);
        assert.equal(await baseTheme.getAttribute('aria-pressed'), 'true');
        await nightTheme.click();
        assert.equal(await smallScene.getAttribute('data-room-theme'), 'night');
        await baseTheme.click();
        assert.equal(await smallScene.getAttribute('data-room-theme'), DEFAULT_THEME);
        assert.equal(state().coins, remaining);
        await nightTheme.click();
        await decorButton('닫기').click();
        await page.waitForFunction(() => document.querySelector('.scene canvas').dataset.roomAsset === 'room-night.png');
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle();
        await screenshot('haru-theme-night-390');

        await button('꾸미기').click();
        await decorButton('창턱').click();
        await decorButton('호박빛 캔들 상점에서 보기').click();
        await page.getByRole('heading', {name:'방 꾸미기 상점'}).waitFor();
        await page.waitForFunction(() => document.activeElement.id === 'shop-item-amber-candle');
        await page.reload();
        await ready();
        assert.deepEqual((await placement.getAttribute('data-room-items')).split(' ').sort(), sample.map(item => item.id).sort());
        assert.equal(await placement.getAttribute('data-room-theme'), 'night');
        assert.equal(state().coins, remaining);
        assert.equal(state().runXp, 200);
        const adButton = button('광고 보고 별조각 받기');
        await adButton.evaluate((button) => button.scrollIntoView({ block: 'center' }));
        await page.evaluate(() => { window.rewardFixture.mode = 'dismiss-only'; });
        await adButton.click();
        await page.waitForFunction(() => window.rewardFixture.calls.length === 3);
        await adButton.waitFor();
        assert.equal(state().coins, remaining);
        await page.evaluate(() => { window.rewardFixture.mode = 'success'; });
        for (let n = 1; n <= 3; n++) {
          await adButton.click();
          const name = '내 별조각 ' + (remaining + n * 10) + '개';
          await page.locator('.ad-shelf [aria-label="' + name + '"]').waitFor();
        }
        await button('내일 또 만나요').waitFor();
        assert.ok(await button('내일 또 만나요').isDisabled());
        assert.equal(state().adCount, 3);
        assert.equal(state().coins, remaining + 30);
        assert.equal(state().runXp, 200);
        const calls = await page.evaluate(() => window.rewardFixture.calls);
        assert.ok(calls.every(([, id]) => id === 'ait-ad-test-rewarded-id'));
        assert.equal(calls.filter(([call]) => call === 'show').length, 4);
        assert.ok(calls.every(([call], index) => call === (index % 2 ? 'show' : 'load')));

        data.set(key, JSON.stringify({ ...state(), adCount: 0 }));
        await page.reload();
        await ready();
        await adButton.waitFor();
        await page.evaluate(() => { window.rewardFixture.mode = 'restricted'; });
        await button('상점').click();
        await button('오늘의 일기').click();
        await page.locator('.ad-shelf').waitFor({state:'hidden'});
        assert.equal(await page.locator('.ad-notice').count(), 0);
        await button('물 마시기').click();
        assert.equal(state().coins, remaining + 32);

        await page.clock.install();
        await page.goto(url + '/?ad-fixture=no-fill');
        await ready();
        await page.waitForFunction(() => window.rewardFixture.calls.length === 1);
        assert.equal(await page.locator('.ad-shelf').count(), 0);
        assert.equal(await page.locator('.ad-notice').count(), 0);
        await page.evaluate(() => { window.rewardFixture.mode = 'success'; });
        await page.clock.fastForward(15001);
        await adButton.waitFor();
        assert.deepEqual(
          await page.evaluate(() => window.rewardFixture.calls.map(([call]) => call)),
          ['load', 'load'],
        );
        assert.equal(state().coins, remaining + 32);
        await page.evaluate(() => { window.rewardFixture.mode = 'show-failure'; });
        await adButton.click();
        const notice = page.locator('.ad-notice');
        await notice.getByText('지금은 준비되지 않았어요 · 잠시 후 다시 시도해 주세요', {exact:true}).waitFor();
        assert.equal(state().coins, remaining + 32);
        await page.evaluate(() => { window.rewardFixture.mode = 'success'; });
        await page.clock.fastForward(6001);
        await notice.waitFor({state:'hidden'});
        await adButton.waitFor();
        await noOverflow();
      }

      async function testFullAppThemes() {
        const stamp = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
        const paletteFixtures = {
          sunset: ['#fbf0e4', '#fff7ee', '#3a2a20', '#99502f', '#fff3e7'],
          cream: ['#faf6ef', '#fffdf7', '#2b2a27', '#536445', '#fcf8f1'],
          night: ['#121828', '#202739', '#f4f1e8', '#b9adfb', '#1b2235'],
          forest: ['#eaf2e4', '#f3f8ee', '#1f2e1e', '#3e6445', '#edf6e8'],
        };
        const profile = {
          ...fresh(stamp), name: '몽글이', runXp: 202, totalXp: 202,
          route: 'fox', runStages: ['blob', 'fox1', 'fox2'], form: 'fox2',
          unlocked: ['egg', 'blob', 'fox1', 'fox2'],
          themes: ROOM_THEMES.map(({ id }) => id),
          items: ['button-pot', 'patch-rug', 'star-garland'],
          placed: { sill: 'button-pot', mat: 'patch-rug', rail: 'star-garland' },
          coins: 62,
        };
        [
          ['soso', '창문을 열자 기분 좋은 바람이 들어왔다.'],
          ['happy', '긴 산책 끝에 조그만 꽃을 발견했다.'],
          ['tired', '오늘은 한 박자 쉬어 가기로 했다.'],
        ].forEach(([mood, memo], i) => {
          profile.days[shiftDay(stamp, -i - 1)] = { mood, memo, rewarded: true, care: [] };
        });
        data.set(key, JSON.stringify(profile));
        await page.reload();
        await ready();

        const before = await page.evaluate(() => performance.timeOrigin);
        const navColors = new Set();
        async function assertTheme(id) {
          assert.equal(state().theme, id);
          const style = await page.evaluate(() => {
            const main = document.querySelector('main');
            const nav = main.querySelector('.bottom-tabs');
            const popup = main.querySelector('dialog[open]');
            const control = main.querySelector('.mast .brand');
            const style = getComputedStyle(main);
            const keys = ['--page','--surface','--ink','--accent','--sheet'];
            const tokens = keys.map(key => style.getPropertyValue(key).trim());
            function paintedColor(hex) {
              const sample = document.createElement('span');
              sample.style.color = hex;
              main.append(sample);
              const result = getComputedStyle(sample).color;
              sample.remove();
              return result;
            }
            const paletteCascades = [nav, control, popup].filter(Boolean)
              .every(node => keys.every((key, i) => getComputedStyle(node).getPropertyValue(key).trim() === tokens[i]));
            return {
              theme: main.dataset.theme,
              documentTheme: document.documentElement.dataset.theme,
              tokens, paletteCascades,
              pagePainted: style.backgroundColor === paintedColor(tokens[0]),
              inkPainted: getComputedStyle(control).color === paintedColor(tokens[2]),
              overlayPainted: popup ? getComputedStyle(popup).backgroundColor === paintedColor(tokens[4]) : true,
              navPaint: getComputedStyle(nav).backgroundColor,
              timeOrigin: performance.timeOrigin,
            };
          });
          assert.deepEqual(style.tokens, paletteFixtures[id]);
          assert.equal(style.theme, id);
          assert.equal(style.documentTheme, id);
          assert.equal(style.timeOrigin, before, 'theme switches in place without reloading');
          assert.ok(style.paletteCascades && style.pagePainted && style.inkPainted && style.overlayPainted);
          navColors.add(style.navPaint);
          await noOverflow();
        }
        async function verifyStage(id, shot) {
          const roomAsset = ROOM_THEMES.find(theme => theme.id === id).art + '.png';
          const room = page.locator('.room .scene canvas');
          assert.equal(await room.getAttribute('data-room-theme'), id);
          if (process.env.REQUIRE_DIARY_ART === '1') {
            await page.locator('.room .scene canvas[data-room-asset="' + roomAsset + '"]').waitFor();
          }
          const bounds = await room.boundingBox();
          assert.ok(Math.abs(bounds.x) < 1 && Math.abs(bounds.width - width) < 1, 'room artwork is edge to edge');
          await assertFlatSurface('.room, .growth, .care-panel, .today-journal');
          await assertNoForecast(page.locator('.growth'));
          await assertFirstScreen();
          if (width < 430) {
            await page.setViewportSize({width, height:720});
            await assertFirstScreen();
            await page.setViewportSize({width, height:844});
          }
          await settle();
          if (shot) await screenshot(shot, width);
        }
        await assertTheme('sunset');
        await verifyStage('sunset', width !== 430 ? 'mongle-theme-01-sunset-' + width : '');
        await button('꾸미기').click();
        const decor = page.getByRole('dialog', { name: '방 꾸미기' });
        await decor.getByRole('button', { name: '방 테마' }).click();
        await decor.getByRole('button', { name: '별빛 밤하늘', exact: true }).click();
        await assertTheme('night');
        await decor.getByRole('button', { name: '창턱', exact: true }).click();
        await assertFlatSurface('.decor-choice-card');
        await screenshot('mongle-theme-04-decor-390');
        await decor.getByRole('button', { name: '닫기' }).click();
        await verifyStage('night', width === 390 ? 'mongle-theme-02-night-390' : '');

        await button('기록 모아보기').click();
        await assertTheme('night');
        await assertFlatSurface('.archive, .calendar-card, .paper, .timeline');
        await page.locator('.timeline').first().click();
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle();
        await screenshot('mongle-theme-07-archive-390');
        await page.locator('.archive-switch').getByRole('button', { name: '성장 가이드' }).click();
        await assertTheme('night');
        const guide = page.locator('.growth-guide');
        await assertFlatSurface('.growth-guide');
        await assertNoForecast(guide);
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle();
        await screenshot('mongle-theme-05-guide-390');

        await button('상점').click();
        await assertTheme('night');
        await assertFlatSurface('.shop, .shop-group, .shop-item');
        await screenshot('mongle-theme-06-shop-390');
        await button('포근 크림 적용하기').click();
        await assertTheme('cream');
        await button('오늘의 일기').click();
        await verifyStage('cream', width === 390 ? 'mongle-theme-03-cream-390' : '');
        await button('꾸미기').click();
        await decor.getByRole('button', { name: '방 테마' }).click();
        await decor.getByRole('button', { name: '초록 숲속', exact: true }).click();
        await assertTheme('forest');
        await decor.getByRole('button', { name: '닫기' }).click();
        await verifyStage('forest');
        assert.equal(navColors.size, ROOM_THEMES.length, 'the bottom bar visibly reflects each palette');
        assert.deepEqual(state().placed, profile.placed);
        assert.equal(state().coins, profile.coins);
      }

      async function testAllRoomPlacements() {
        const stamp = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
        const probe = page.locator('.room .scene canvas');
        const frames = [];
        for (const slot of Object.keys(SLOTS)) {
          for (const item of ITEMS.filter((current) => current.slot === slot)) {
            data.set(key, JSON.stringify({
              ...fresh(stamp), route: 'cat', form: 'cat2', runXp: 190, runStages: ['blob', 'cat1', 'cat2'],
              unlocked: ['egg', 'blob', 'cat1', 'cat2'],
              items: [item.id], placed: { [slot]: item.id },
            }));
            await page.reload();
            await ready();
            assert.equal(await probe.getAttribute('data-room-items'), item.id);
            await assertRoomPixels(page, spriteSamples(item.id));
            const bounds = await probe.boundingBox();
            assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width, item.id);
            await noOverflow();
            if (width === 390 && item.id === 'teal-curtain' && process.env.CURTAIN_REVIEW_PNG) {
              await page.evaluate(() => window.scrollTo(0, 0));
              await settle();
              await mkdir(dirname(process.env.CURTAIN_REVIEW_PNG), { recursive: true });
              await page.screenshot({ path: process.env.CURTAIN_REVIEW_PNG });
            }
            if (width === 390 && process.env.POSITION_REVIEW_PNG) {
              frames.push({ slot, name: item.name, png: (await probe.screenshot()).toString('base64') });
            }
          }
        }
        if (frames.length) await saveRoomCatalog(browser, frames, process.env.POSITION_REVIEW_PNG);
        console.log('PASS', width, '18/18 prop positions and clipping');
      }

      if (mocked) {
        await testFullAppThemes();
        await testNewRun();
        if (width === 320 || width === 390) await testAllRoomPlacements();
        await testShopAndAds();
      }
      else {
        assert.equal(await page.locator('.ad-shelf').count(), 0);
        assert.equal(await page.locator('.ad-notice').count(), 0);
        await button('상점').click();
        await page.getByRole('heading', { name: '방 꾸미기 상점' }).waitFor();
        assert.equal(await page.locator('.shop-item[data-item]').count(), ITEMS.length);
        assert.equal(await page.locator('.shop-item[data-theme]').count(), ROOM_THEMES.length);
        await assertBottomTabs('.shop-footnote');
        assert.ok(await button(ITEMS[0].name + ' 구매').isDisabled());
        await noOverflow();
        await button('오늘의 일기').click();
        await ready();
      }
      await noOverflow();
      assert.deepEqual(issues, []);
      console.log(
        'PASS',
        width,
        mocked
          ? 'mock SDK care, journal, decor, growth, new egg and ad regressions'
          : 'production entry, shop and no-bridge fallback',
      );
      await page.context().close();
    }
  }
} finally {
  await browser.close();
  await mock.close();
  await prod.close();
}
