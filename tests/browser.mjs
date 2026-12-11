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
  ...ROUTES.flatMap(({ id }) => [1, 2, 3, 4].map((n) => id + n)),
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
      await page.getByText('한 줄을 쓰면 알이 부화해요', {exact:true}).waitFor();
      const ms = await page.locator('.growth-meter-fill').evaluate((el) => getComputedStyle(el).transitionDuration);
      assert.equal(ms, width === 320 ? '0s' : '0.3s');
      assert.equal(await page.locator('.growth-xp').innerText(), '0 / 10 XP');
      await assertFirstScreen();
      await assertBottomTabs('.today > :last-child');
      if (width === 390) {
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
      const preview = button('30 XP에 새 친구 만나기');
      const previewLines = await preview.evaluate((el) => {
        const text = document.createRange();
        text.selectNodeContents(el);
        return new Set(Array.from(text.getClientRects()).filter((rect) => rect.width > 0).map((rect) => rect.top)).size;
      });
      assert.equal(previewLines, 1, 'growth preview link fits on one line');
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
      await firstHatch.getByRole('heading', { name: '아기 몽글이' }).waitFor();
      await firstHatch.getByRole('button', { name: '닫기' }).click();
      await summary.waitFor();
      await page.waitForFunction(() => document.activeElement?.matches('[data-journal-summary]'));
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
      await button('물 마시기').click();
      assert.equal(await page.locator('.growth-xp').innerText(), '12 / 30 XP');
      assert.ok(Number(await meter.getAttribute('value')) > beforeCare);
      assert.match(await page.locator('.care-reward').textContent(), /\+2 XP · 별조각 \+1/);
      assert.ok(await button('물 마시기 완료').isDisabled());
      await button('물 마시기 완료').dispatchEvent('click');
      assert.equal(await page.locator('.growth-xp').innerText(), '12 / 30 XP');
      await assertFirstScreen();
      if (width === 390 && mocked && process.env.REVIEW_DIR)
        await page.locator('.care-reward').evaluate((el) => Promise.all(el.getAnimations().map(anim => anim.finished)));
      await screenshot('haru-polish-care-390');

      // A new valid tap extends the chip, while replaying a completed action never pays.
      // Wait for the previous visual before sampling a fresh room reaction.
      await page.locator('.care-reward').waitFor({state:'hidden'});
      const beforeTap = await scene.evaluate((canvas) => canvas.toDataURL());
      await button('펫 쓰다듬기').click();
      await page.waitForFunction(
        (before) => document.querySelector('.scene canvas').toDataURL() !== before, beforeTap,
      );
      await button('펫 쓰다듬기').click();
      assert.ok(await button('쓰다듬기 완료').isDisabled());
      assert.equal(await page.locator('.growth-xp').innerText(), '14 / 30 XP');
      await button('산책').click();
      await button('쉬기').click();
      assert.equal(await page.locator('.growth-xp').innerText(), '18 / 30 XP');
      await page.getByRole('heading', {name:'오늘 돌봄 완료'}).waitFor();
      assert.ok(await button('물 마시기 완료').locator('.care-check').isVisible());
      await summary.getByRole('button', {name:'수정', exact:true}).click();
      await memo.fill(chosen + ' 또 만나자.');
      await button('오늘 기록 수정').click();
      await summary.waitFor();
      assert.equal(await page.locator('.growth-xp').innerText(), '18 / 30 XP');
      const title = page.getByRole('heading', { name: '기록 모아보기' });
      await button('기록 모아보기').click();
      await title.waitFor();
      await assertBottomTabs('.archive .timeline:last-child');
      const stamp = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
      await button(stamp + ' 기뻐요').click();
      assert.equal(await page.locator('.paper p').textContent(), chosen + ' 또 만나자.');
      assert.match(await page.locator('.paper').innerText(), /물 마시기 · 쓰다듬기/);
      await button('이전 달').click();
      await page.getByRole('heading', { name: '기록 없는 날' }).waitFor();
      await button('다음 달').click();
      await page.locator('.timeline').first().click();
      await noOverflow();
      await button('오늘의 일기').click();
      await button('도감').click();
      assert.equal(await page.locator('.dex button').count(), 22);
      if (process.env.REQUIRE_DIARY_ART === '1') {
        for (const id of petArt) {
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
        assert.equal(state().xp, 18);
        assert.equal(state().coins, 7);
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
        fixture.xp = 8;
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
        assert.equal(state().xp, 350);
        data.set(key, '{unreadable');
        await page.reload();
        await ready();
        await button('쉬기').click();
        await page.getByText('기기 저장을 확인할 수 없어요.', { exact: false }).waitFor();
        assert.equal(data.get(key), '{unreadable');
        const choosing = { ...fresh(stamp), xp: 32, form: 'blob', unlocked: ['egg', 'blob'] };
        data.set(key, JSON.stringify(choosing));
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '32 / 30 XP');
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
        assert.equal(await page.locator('.growth-xp').innerText(), '32 / 70 XP');
        assert.deepEqual([state().route, state().xp, state().form], ['cat', 32, 'blob']);
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '32 / 70 XP');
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
          assert.match(await lock.locator('small').textContent(), /^(70|140|240|380) XP$/);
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
          for (const id of petArt) {
            await dex.locator('canvas[data-pet-asset="' + id + '.png"]').waitFor({state:'attached'});
          }
        }
        if (width === 390) {
          await dex.evaluate((el) => { el.scrollTop = 0; });
        }
        await page.keyboard.press('Escape');
        const completed = {
          ...choosing,
          xp: 390,
          route: 'cat',
          form: 'cat4',
          unlocked: ['egg', 'blob', 'cat1', 'cat2', 'cat3', 'cat4'],
        };
        data.set(key, JSON.stringify(completed));
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '390 XP');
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
        assert.equal(state().xp, 32);
        const growth = page.getByRole('region', { name: '내 펫 성장' });
        await growth.getByText('38 XP 남음', { exact: true }).waitFor();
        await growth.getByText('약 3일', { exact: false }).waitFor();
        await growth.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await growth.getByRole('button', { name: '성장 가이드' }).click();
        const guide = page.getByRole('heading', { name: '성장 가이드', exact: true });
        await guide.waitFor();
        const table = page.getByRole('table', { name: '전체 성장 단계' });
        assert.equal(await table.locator('tbody tr').count(), 7);
        assert.deepEqual(await table.locator('tbody tr td:nth-child(2)').allTextContents(),
          ['0 XP', '10 XP', '30 XP', '70 XP', '140 XP', '240 XP', '380 XP']);
        assert.match(await table.locator('[aria-current="step"]').innerText(), /70 XP/);
        await page.getByText('하루 최대 18 XP.', { exact: true }).waitFor();
        await page.getByText('한 줄을 쓰지 않아도 돌보기로 진화할 수 있지만, 성장이 더 느려져요.', { exact: false }).waitFor();
        const guideBody = page.locator('.growth-explainer');
        const routeRules = guideBody.locator('p').last();
        assert.match(await routeRules.innerText(), /고양이·강아지·토끼·여우·용 중 친구를 골라요/);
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
        const beforeEvolve = { ...choosing, route: newRoute, xp: 68 };
        data.set(key, JSON.stringify(beforeEvolve));
        await page.reload();
        await ready();
        await button('쉬기').click();
        const evolved = page.getByRole('dialog', { name: '조금 더 자랐어요' });
        await evolved.getByRole('heading', { name: forms[newRoute + '1'].name }).waitFor();
        assert.equal(state().xp, 70);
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
        assert.equal(await page.locator('.growth-xp').innerText(), '200 / 240 XP');
        assert.match(await summary.innerText(), /오래된 일기/);
        await button('도감').click();
        assert.ok(await dex.locator('[data-form="' + newRoute + '2"]').isEnabled());
        assert.ok(await dex.locator('[data-form="' + newRoute + '3"]').isDisabled());
        assert.equal(await dex.locator('details[open]').count(), 1);
        assert.match(await dex.locator('.dex-count').innerText(), /4\s*\/\s*22/);
        await screenshot('haru-polish-dex-390');
        await page.keyboard.press('Escape');


        if (width === 390 && process.env.SCENE_REVIEW_DIR && process.env.REQUIRE_DIARY_ART === '1') {
          await mkdir(process.env.SCENE_REVIEW_DIR, { recursive: true });
          for (const { id: route, name } of ROUTES.filter(({id}) => !['cat', 'dog'].includes(id))) {
            const stages = [1, 2, 3, 4].map((stage) => route + stage);
            const collection = {
              ...fresh(stamp), xp: 380, route, form: route + '4', unlocked: ['egg', 'blob', ...stages],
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

        await page.waitForFunction(async (key) => JSON.parse(await window.testRead(key)).v === 6, key);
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
          assert.equal(await button(item.name + ' 방에 두기').getAttribute('aria-pressed'), 'true');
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
        assert.equal(state().xp, 200);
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
        assert.equal(state().xp, 200);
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
        assert.equal(state().coins, remaining + 31);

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
        assert.equal(state().coins, remaining + 31);
        await page.evaluate(() => { window.rewardFixture.mode = 'show-failure'; });
        await adButton.click();
        const notice = page.locator('.ad-notice');
        await notice.getByText('지금은 준비되지 않았어요 · 잠시 후 다시 시도해 주세요', {exact:true}).waitFor();
        assert.equal(state().coins, remaining + 31);
        await page.evaluate(() => { window.rewardFixture.mode = 'success'; });
        await page.clock.fastForward(6001);
        await notice.waitFor({state:'hidden'});
        await adButton.waitFor();
        await noOverflow();
      }

      async function testAllRoomPlacements() {
        const stamp = await page.evaluate(() => new Date().toLocaleDateString('sv-SE'));
        const probe = page.locator('.room .scene canvas');
        const frames = [];
        for (const slot of Object.keys(SLOTS)) {
          for (const item of ITEMS.filter((current) => current.slot === slot)) {
            data.set(key, JSON.stringify({
              ...fresh(stamp), route: 'cat', form: 'cat2', xp: 140,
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
          ? 'mock SDK care, journal, decor, growth and ad regressions'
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
