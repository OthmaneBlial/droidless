// Serve target/site after build-site.sh. Optional argument tests the published site.
const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const publicApps = require('../compatibility/catalog.json').apps.filter(a => a.origin.startsWith('third-party'));
const url = process.argv[2] || 'http://127.0.0.1:8766/';

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  const errors = [];
  try {
    for (const width of [1440, 900, 390, 320]) {
      const page = await browser.newPage({viewport: {width, height: 900}});
      page.setDefaultTimeout(15000);
      page.on('pageerror', e => errors.push(e.message));
      page.on('response', r => { if (!r.ok() && r.status() !== 304) errors.push(r.url()); });
      for (const route of ['', 'docs.html', 'apps.html', 'play/']) {
        await page.goto(url + route);
        await page.evaluate(() => document.fonts.ready);
        if (!route) {
          const app = page.frameLocator('iframe');
          await app.getByText('Increment', {exact: true}).click();
          await app.locator('output').filter({hasText: /^1$/}).waitFor();
          await app.locator('#screen input').fill('Hello');
          await app.getByText('Copy input', {exact: true}).click();
          await app.locator('output').filter({hasText: 'Hello'}).waitFor();
          assert(await app.locator('#count').textContent() > 0);
          await app.locator('#restart').click();
          await app.locator('output').filter({hasText: /^0$/}).waitFor();
          const film = page.locator('#film');
          assert(await film.evaluate(v => v.controls && v.paused && !v.autoplay && v.preload === 'none'));
          await page.locator('a[href="#demo"]').click();
          await page.locator('#demo').waitFor();
          assert(await film.evaluate(v => v.clientWidth <= innerWidth && v.clientHeight > 120));
          if (width === 1440) {
            await film.evaluate(v => {
              v.muted = true;
              v.textTracks[0].mode = 'showing';
            });
            const chapters = page.locator('.chapters a');
            await chapters.nth(3).click();
            await page.waitForFunction(() => {
              const v = document.querySelector('#film');
              return !v.paused && !v.seeking && v.currentTime >= 40 && v.readyState >= 2 &&
                v.textTracks[0].activeCues?.length && v.getVideoPlaybackQuality().totalVideoFrames > 0;
            });
            assert.deepEqual(await film.evaluate(v => [v.videoWidth, v.videoHeight, Math.round(v.duration)]),
              [1920, 1080, 76]);
            assert(await film.evaluate(v => [...v.textTracks[0].cues].some(c => c.text.includes('Notepad'))));
            assert.equal(await film.evaluate(v => [...v.textTracks[0].cues].at(-1).text), 'It stays on your device.');
            await page.locator('.chapters a[aria-current="time"]').filter({hasText: 'note'}).waitFor();
            assert.deepEqual(await film.evaluate(v => [...v.textTracks].map(t => t.language)), ['en', 'fr']);
            await film.evaluate(v => {
              v.textTracks[0].mode = 'hidden';
              v.textTracks[1].mode = 'showing';
            });
            await chapters.first().click();
            await page.waitForFunction(() => {
              const v = document.querySelector('#film');
              return v.currentTime < 3 && v.textTracks[1].activeCues?.[0]?.text === 'Sept plus cinq, ça fait douze.';
            });
            assert(await film.evaluate(v => {
              const [en, fr] = v.textTracks;
              return en.cues.length === fr.cues.length && [...fr.cues].every((c, i) =>
                c.text.trim() && c.startTime === en.cues[i].startTime && c.endTime === en.cues[i].endTime);
            }));
            await film.evaluate(v => { v.currentTime = v.duration - 0.3; });
            await page.waitForFunction(() => document.getElementById('film').ended);
          }
          await page.evaluate(() => window.scrollTo(0, 0));
        }
        if (route === 'apps.html') {
          const apps = page.locator('#apps details');
          const visible = page.locator('#apps details:visible');
          assert.equal(await apps.count(), publicApps.length);
          for (const app of publicApps) {
            assert((await page.locator('[data-copy="' + app.package + '"]').count()) === 1);
          }
          await page.locator('[data-filter=blocked]').click();
          assert.equal(await visible.count(), publicApps.filter(a => a.blocker).length);
          await page.locator('#search').fill('does not exist');
          assert(await page.locator('#none').isVisible());
          await page.locator('[data-filter=all]').click();
          await page.locator('#search').fill('com.kasroudra.kascalc');
          assert.equal(await visible.count(), 1);
          await visible.locator('summary').click();
          assert.equal(await visible.getByText('Get upstream APK', {exact: false}).getAttribute('href'),
            publicApps.find(a => a.package === 'com.kasroudra.kascalc').artifact_url);
          await page.locator('#search').fill('');
          await page.locator('[data-filter=interactive]').click();
          assert.equal(await visible.count(), publicApps.filter(a => !a.blocker && a.status !== 'ui-created').length);
        }
        const issues = await page.evaluate(() => {
          const ids = [...document.querySelectorAll('[id]')].map(e => e.id);
          const issues = ids.filter((id, i) => ids.indexOf(id) !== i);
          for (const link of document.querySelectorAll('a[href^="#"]')) {
            if (!ids.includes(link.hash.slice(1))) issues.push(link.hash);
          }
          for (const button of document.querySelectorAll('[data-copy]')) {
            if (!document.getElementById(button.dataset.copy)?.textContent) issues.push(button.dataset.copy);
          }
          if (document.documentElement.scrollWidth > innerWidth) issues.push('horizontal overflow');
          if (document.querySelectorAll('h1').length !== 1) issues.push('expected one heading');
          return issues;
        });
        assert.deepEqual(issues, [], route + ' at ' + width + ' px ' + issues);
        if (process.env.DROIDLESS_PREVIEW) {
          const name = route.split(/[./]/)[0] || 'home';
          await page.screenshot({path: 'artifacts/' + name + width + '.png', fullPage: true});
        }
      }
      console.log('PASS home + embedded DEX input, film, docs, APK catalog, player', width);
      await page.close();
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
