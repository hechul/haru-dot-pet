import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer, preview } from 'vite';

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' });
const host = '127.0.0.1';
const prod = await preview({ preview: { host, port: 4173, strictPort: true }, logLevel: 'error' });
const mock = await createServer({
  resolve: { alias: { '@apps-in-toss/web-framework': fileURLToPath(new URL('./sdk-fixture.js', import.meta.url)) } },
  optimizeDeps: { exclude: ['@apps-in-toss/web-framework'] },
  server: { host, port: 5173, strictPort: true, hmr: false },
  logLevel: 'error',
});
try {
  await mock.listen();
  for (const width of [320, 390, 430]) {
    for (const mocked of [false, true]) {
      const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: width === 320 ? 'reduce' : 'no-preference' });
      page.setDefaultTimeout(5000);
      const url = 'http://' + host + (mocked ? ':5173' : ':4173');
      const issues = [];
      page.on('pageerror', e => issues.push(e.message));
      page.on('console', m => { if (['warning', 'error'].includes(m.type())) issues.push(m.text()); });
      page.on('request', r => { if (new URL(r.url()).origin !== url) issues.push(r.url()); });
      page.on('response', r => { if (r.status() >= 400) issues.push(r.status() + ' ' + r.url()); });
      const data = new Map();
      let sent;
      let allowShare = false;
      await page.exposeFunction('testRead', key => data.get(key) ?? null);
      await page.exposeFunction('testWrite', (key, value) => data.set(key, value) && undefined);
      await page.exposeFunction('testLink', path => {
        assert.equal(path, 'intoss://haru-dot-pet');
        if (!allowShare) throw Error('link unavailable');
        return 'https://example.invalid/test-link';
      });
      await page.exposeFunction('testShare', message => {
        sent = message;
        if (!allowShare) throw Error('share unavailable');
      });
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'clipboard', { value: {
          async writeText(text) {
            if (!window.allowCopy) throw Error('clipboard denied');
            window.copied = text;
          }
        } });
      });
      const click = selector => page.locator(selector).click();
      const value = selector => page.locator(selector).innerText();
      const state = () => JSON.parse(data.get('harupet.state.v1'));
      const close = async () => {
        await page.keyboard.press('Escape');
        await page.locator('#modal').waitFor({ state: 'hidden' });
      };
      const layout = async () => {
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll('button, .card, .sheet')].every(el => {
            const box = el.getBoundingClientRect();
            return box.left >= -1 && box.right <= innerWidth + 1;
          })));
      };
      await page.goto(url);
      await page.getByRole('button', { name: '진화 도감 1/10' }).waitFor();
      assert.ok(await page.evaluate(() => performance.getEntriesByName(
        new URL('/art/attic-sunset.png', location.href).href
      ).some(entry => entry.decodedBodySize === 1759736)), 'original room art loaded at the root');
      assert.equal(await page.locator('#scene').evaluate(canvas => canvas.width / canvas.height), 4 / 3);
      assert.equal(await page.title(), '하루도트펫');
      assert.equal(await value('#footDays'), '1');
      assert.equal(await value('#petStatus'), '알');
      assert.equal(await value('#careLeft'), '0개 완료 · 4개 남음');
      for (const selector of ['[data-mood="happy"]', ...['water', 'walk', 'rest', 'pet'].map(action => `[data-act="${action}"]`)]) {
        const box = await page.locator(selector).boundingBox();
        assert.ok(box && box.y + box.height <= 844 && box.height >= 44);
      }
      if (width === 390 && !mocked && process.env.REVIEW_PNG) {
        await page.screenshot({ path: process.env.REVIEW_PNG });
      }
      await layout();
      const frame = () => page.locator('#scene').evaluate(c => c.toDataURL());
      const first = await frame();
      await page.waitForTimeout(380);
      if (width === 320) assert.equal(await frame(), first);
      else await page.waitForFunction(initial => document.querySelector('#scene').toDataURL() !== initial, first, { timeout: 4100 });
      await click('[data-mood="happy"]');
      assert.equal(await value('#xpNeed'), '6 XP 남음');
      assert.equal(await page.locator('[data-mood="happy"]').getAttribute('aria-pressed'), 'true');
      await click('[data-act="water"]');
      await page.getByRole('dialog', { name: '아기 몽글이' }).waitFor();
      await close();
      assert.ok(await page.locator('[data-act="water"]').isDisabled());
      await click('[data-act="walk"]');
      assert.equal(await value('#careLeft'), '2개 완료 · 2개 남음');
      await click('[data-act="rest"]');
      await page.getByRole('dialog', { name: '어떤 친구로 자라 볼까?' }).waitFor();
      await click('[data-route="cat"]');
      await page.getByRole('dialog', { name: '아기냥' }).waitFor();
      await close();
      if (mocked) assert.deepEqual([state().xp, state().route, state().form], [34, 'cat', 'cat1']);
      await click('#btnDex');
      assert.equal(await page.locator('.dex').count(), 10);
      assert.ok(await page.evaluate(() => [...document.querySelectorAll('.dexart')]
        .every(img => img.naturalWidth > 0)), 'all codex art images loaded');
      assert.match(await page.locator('.dex.locked .dexart').first().evaluate(el => getComputedStyle(el).filter),
        /brightness/);
      await layout();
      await click('[data-form="cat2"]');
      assert.equal(await value('#toast'), 'XP 80에서 만날 수 있어요');
      await click('[data-form="dog1"]');
      await click('#btnSettings');
      assert.equal(await page.locator('#notifySwitch').getAttribute('aria-checked'), 'true');
      await page.locator('#nameInput').fill('하루');
      await page.locator('#nameInput').press('Tab');
      await click('#notifySwitch');
      await close();
      await click('#btnShare');
      await page.locator('.share-text').waitFor();
      assert.match(await page.locator('.share-text').inputValue(), /아기멍.*\nintoss:\/\/haru-dot-pet/);
      await close();
      await page.evaluate(() => { window.allowCopy = true; });
      await click('#btnShare');
      await page.waitForFunction(() => window.copied?.includes('intoss://haru-dot-pet'));
      if (mocked) {
        allowShare = true;
        await click('#btnShare');
        await page.getByText('공유 창을 열었어요').waitFor();
        assert.match(sent, /아기멍/);
        assert.ok(sent.endsWith('https://example.invalid/test-link'));
        assert.equal(data.get('harupet.notify.v1'), '0');
        await page.reload();
        await page.getByRole('button', { name: '진화 도감 4/10' }).waitFor();
        assert.equal(await value('#footName'), '하루');
        assert.equal(state().form, 'dog1');
        await click('#btnSettings');
        assert.equal(await page.locator('#notifySwitch').getAttribute('aria-checked'), 'false');
        await close();
        data.set('harupet.state.v1', JSON.stringify({ ...state(), xp: 234, form: 'cat3' }));
        await page.reload();
        await page.getByText('별빛냥', { exact: true }).waitFor();
        await click('#btnDex');
        assert.equal(await page.locator('.dex.cur').getAttribute('data-form'), 'cat3');
        await close();
        await page.locator('#tapzone').press('Enter');
        await page.waitForFunction(() => document.querySelector('[data-act="pet"]').classList.contains('done'));
        assert.equal(state().pets, 1);
        assert.ok(await page.locator('#bubble.show').isVisible());
        const variants = await page.evaluate(async () => {
          const { Pixel } = await import('/src/pixel.js');
          const canvas = document.createElement('canvas');
          canvas.getContext('2d', { willReadFrequently: true });
          const room = new Pixel.Scene(canvas, { scale: 1 });
          const images = new Set();
          for (const hour of [6, 12, 17, 22]) {
            for (const mood of ['happy', 'soso', 'tired', 'angry']) {
              room.draw({ scene: Pixel.sceneForMood(mood, hour), period: Pixel.sceneForMood(null, hour) }, 0);
              images.add(canvas.toDataURL());
            }
          }
          // Only the time-varying stars / rain may move; observe the window frame separately.
          const insideGlass = (x, y) =>
            [[.305,.427], [.439,.561], [.573,.695]].some(([left,right]) =>
              x+1 > left*canvas.width && x < right*canvas.width) &&
            [[.182,.318], [.335,.465]].some(([top,bottom]) =>
              y+1 > top*canvas.height && y < bottom*canvas.height);
          for (const sky of ['rain', 'night']) {
            const state = { scene: sky, period: 'dusk', pet: {form:'egg'} };
            room.draw(state, 0);
            const before = room.ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            room.draw(state, 850);
            const after = room.ctx.getImageData(0, 0, canvas.width, canvas.height).data;
            let changed = 0;
            for (let i = 0; i < before.length; i += 4) {
              if (before[i] === after[i] && before[i+1] === after[i+1] && before[i+2] === after[i+2]) continue;
              const x = (i/4) % canvas.width, y = Math.floor(i/4/canvas.width);
              if (!insideGlass(x, y)) throw Error('Motion outside glass: ' + sky);
              changed++;
            }
            if (changed < 5) throw Error('Missing glass animation: ' + sky);
          }
          return images.size;
        });
        assert.equal(variants, 16);
      }
      assert.deepEqual(issues, []);
      console.log('PASS', width, mocked ? 'SDK fixture and restart' : 'production entry and fallbacks');
      await page.context().close();
    }
  }
} finally {
  await browser.close();
  await mock.close();
  await prod.close();
}
