import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fresh, shiftDay } from '../src/state.js';
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';

const artDir = new URL('../public/art/diary/', import.meta.url);
const artFiles = await readdir(artDir).catch((error) => {
  if (error.code === 'ENOENT') return [];
  throw error;
});
const releasedArt = [
  'room',
  'egg',
  'baby',
  ...['cat', 'dog'].flatMap((route) => [1, 2, 3, 4].map((n) => route + n)),
];
if (process.env.REQUIRE_DIARY_ART === '1') {
  assert.deepEqual(artFiles.toSorted(), releasedArt.map((id) => id + '.png').sort());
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
        const drawImage = CanvasRenderingContext2D.prototype.drawImage;
        CanvasRenderingContext2D.prototype.drawImage = function (source, ...args) {
          drawImage.call(this, source, ...args);
          if (source instanceof HTMLImageElement) {
            const name = new URL(source.src).pathname.split('/').at(-1);
            const layer = name === 'room.png' ? 'roomAsset' : 'petAsset';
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
      const screenshot = async (name) => {
        if (!process.env.REVIEW_DIR || width !== 390 || !mocked) return;
        await mkdir(process.env.REVIEW_DIR, { recursive: true });
        await page.screenshot({ path: join(process.env.REVIEW_DIR, name + '.png') });
      };
      const ready = () => button('기뻐요').waitFor();
      const noOverflow = async () =>
        assert.ok(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'horizontal overflow',
        );
      const settle = () =>
        page.evaluate(
          () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        );
      await page.goto(url);
      await ready();
      await settle();
      await noOverflow();
      assert.equal(await page.title(), '하루도트펫');
      assert.ok(await button('오늘 기록 저장').isDisabled());
      assert.equal(await page.locator('.growth-xp').innerText(), '0 / 40 XP');
      const box = await button('오늘 기록 저장').boundingBox();
      assert.ok(box.height >= 44 && box.y + box.height <= 844);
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
      await button('기뻐요').click();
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
      await button('물 마시기').click();
      // Include reduced motion. A repeat tap must still draw its immediate heart.
      await page.waitForTimeout(1250);
      const beforeTap = await scene.evaluate((canvas) => canvas.toDataURL());
      await button('펫 쓰다듬기').click();
      await page.waitForFunction(
        (before) => document.querySelector('.scene canvas').toDataURL() !== before,
        beforeTap,
      );
      await button('펫 쓰다듬기').click();
      assert.ok(await button('쓰다듬기 ✓').isDisabled());
      await memo.fill(chosen + ' 또 만나자.');
      await button('오늘 기록 수정').click();
      const title = page.getByRole('heading', { name: '기록 모아보기' });
      await button('기록 모아보기').click();
      await title.waitFor();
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
      assert.equal(await page.locator('.dex button').count(), 10);
      if (process.env.REQUIRE_DIARY_ART === '1') {
        for (const id of releasedArt.slice(1)) {
          await page.locator('.dex canvas[data-pet-asset="' + id + '.png"][data-nearest="true"]').waitFor();
        }
      }
      await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('dialog').count(), 0);
      await button('설정').click();
      assert.equal(await page.getByRole('switch').getAttribute('aria-checked'), 'true');
      await page.getByRole('switch').click();
      await button('펫 소식 공유').click();
      const manual = page.getByRole('textbox', { name: '공유 문구' });
      assert.match(await manual.inputValue(), /intoss:\/\/haru-dot-pet/);
      assert.ok(!(await manual.inputValue()).includes(chosen));
      await page.keyboard.press('Escape');
      if (mocked) {
        assert.equal(state().xp, 14);
        assert.equal(data.get('harupet.notify.v1'), '0');
        await page.reload();
        await ready();
        assert.equal(await memo.inputValue(), chosen + ' 또 만나자.');
        await button('설정').click();
        assert.equal(await page.getByRole('switch').getAttribute('aria-checked'), 'false');
        await page.evaluate(() => (window.allowCopy = true));
        await button('펫 소식 공유').click();
        await page.waitForFunction(() => window.copied?.includes('intoss://haru-dot-pet'));
        allowShare = true;
        await button('펫 소식 공유').click();
        await page.getByRole('status').filter({ hasText: '공유 창을 열었어요.' }).waitFor();
        assert.match(sent, /example.invalid/);
        await page.keyboard.press('Escape');
        const fixture = fresh(stamp);
        fixture.xp = 38;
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
        await button('도감').click();
        await page.locator('.dex button').first().click();
        assert.equal(state().form, 'egg');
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
        assert.ok(await button('쉬기 ✓').isDisabled());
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
        const choosing = { ...fresh(stamp), xp: 108, form: 'blob', unlocked: ['egg', 'blob'] };
        data.set(key, JSON.stringify(choosing));
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '108 / 100 XP');
        const openRoute = button('함께할 갈래 고르기');
        const routeSheet = page.getByRole('dialog', { name: '함께할 갈래' });
        const confirm = button('이 갈래로 키우기');
        const cat = routeSheet.getByRole('radio', { name: '아기냥' });
        const dog = routeSheet.getByRole('radio', { name: '아기멍' });
        await openRoute.click();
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
          await routeSheet.locator('canvas[data-pet-asset="cat1.png"]').waitFor();
          await routeSheet.locator('canvas[data-pet-asset="dog1.png"]').waitFor();
        }
        await screenshot('haru-diary-branch-390');
        await confirm.click();
        await routeSheet.waitFor({ state: 'hidden' });
        assert.equal(await page.locator('.growth-xp').innerText(), '108 / 180 XP');
        assert.deepEqual([state().route, state().xp, state().form], ['cat', 108, 'blob']);
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '108 / 180 XP');
        await button('도감').click();
        const dex = page.getByRole('dialog', { name: '진화 도감' });
        const locks = dex.getByRole('button', { name: '잠긴 펫', exact: true });
        assert.equal(await locks.count(), 8);
        for (const lock of await locks.all()) {
          assert.ok(await lock.isDisabled());
          assert.match(await lock.innerText(), /^\?\?\?\s+잠김$/);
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
          for (const id of releasedArt.slice(1)) {
            await dex.locator('canvas[data-pet-asset="' + id + '.png"]').waitFor();
          }
        }
        await screenshot('haru-diary-locked-390');
        await page.keyboard.press('Escape');
        const completed = {
          ...choosing,
          xp: 910,
          route: 'cat',
          form: 'cat4',
          unlocked: ['egg', 'blob', 'cat1', 'cat2', 'cat3', 'cat4'],
        };
        data.set(key, JSON.stringify(completed));
        await page.reload();
        await ready();
        assert.equal(await page.locator('.growth-xp').innerText(), '910 XP');
        assert.equal(
          await page.getByRole('progressbar', { name: '성장 진행률' }).getAttribute('value'),
          '100',
        );
        await page.getByRole('heading', { name: '모든 성장 완료' }).waitFor();
        if (width === 390 && process.env.SCENE_REVIEW_DIR && process.env.REQUIRE_DIARY_ART === '1') {
          await mkdir(process.env.SCENE_REVIEW_DIR, { recursive: true });
          const collection = fresh(stamp);
          const allPets = releasedArt.slice(1);
          collection.unlocked = allPets.map((id) => (id === 'baby' ? 'blob' : id));
          data.set(key, JSON.stringify(collection));
          await page.reload();
          await ready();
          for (const id of allPets) {
            await button('도감').click();
            const portrait = page.locator('.dex canvas[data-pet-asset="' + id + '.png"]');
            await portrait.locator('..').click();
            const evolution = page.getByRole('dialog', { name: '조금 더 자랐어요' });
            if (id !== 'egg') await evolution.getByRole('button', { name: '닫기' }).click();
            await scene.locator('xpath=self::canvas[@data-pet-asset="' + id + '.png"]').waitFor();
            await scene.screenshot({ path: join(process.env.SCENE_REVIEW_DIR, id + '.png') });
          }
        }
      }
      await noOverflow();
      assert.deepEqual(issues, []);
      console.log(
        'PASS',
        width,
        mocked
          ? 'mock SDK persistence, migration, evolution and share'
          : 'production entry and SDK failure fallback',
      );
      await page.context().close();
    }
  }
} finally {
  await browser.close();
  await mock.close();
  await prod.close();
}
