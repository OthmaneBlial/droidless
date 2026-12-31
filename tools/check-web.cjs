// Run against the local demo with the installed stable Google Chrome.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {chromium} = require('playwright-core');
const ref = require('../compatibility/simple-calculator.json');

const url = process.env.DROIDLESS_URL || 'http://127.0.0.1:8765/';
const apk = resolve(__dirname, '../artifacts/apks/SimpleCalculator.apk');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(readFileSync(apk)), ref.apk_sha256);

async function choose(page, file) {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#open').click();
  await (await chooser).setFiles(file);
}

async function delayedSample(page) {
  // Finish the earlier request only after the user has selected and used a local file.
  for (const status of [200, 503]) {
    const delay = Promise.withResolvers();
    await page.route('**/counter.apk', async route => {
      await delay.promise;
      await route.fulfill(status === 200 ? {path: resolve(__dirname, '../fixtures/generated/counter.apk')} : {status});
    }, {times: 1});
    await page.evaluate(() => { window.sampleDone = document.getElementById('sample').onclick(); });
    await choose(page, apk);
    await page.locator('[data-key="7"]').click();
    await page.locator('#screen[data-frame="2"]').waitFor();
    delay.resolve();
    await page.evaluate(() => window.sampleDone);
    await page.keyboard.type('+5=');
    await page.locator('#screen[data-frame="5"]').waitFor();
    assert.equal(await page.locator('output').textContent(), '12');
    assert.equal(await page.locator('#count').textContent(), '381');
    assert.equal(await page.locator('#status.error').count(), 0);
  }
  await page.route('**/counter.apk', route => route.fulfill({status: 503}), {times: 1});
  await page.click('#sample');
  await page.locator('#status.error').waitFor();
  await page.locator('[data-key="c"]').click();
  await page.locator('#screen[data-frame="6"]').waitFor();
  assert.equal(await page.locator('output').textContent(), '');
  console.log('PASS late sample download or failure preserves the selected local APK');
}

async function selectFolder(page) {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#select').click();
  await (await chooser).setFiles(resolve(__dirname, '../examples/images/assets'));
}

async function gallery(page) {
  const app = resolve(__dirname, '../artifacts/apks/swpieview-1.3.2.apk');
  assert.equal(sha(readFileSync(app)), require('../compatibility/catalog.json').apps.find(
    a => a.package === 'org.voidptr.swpieview').sha256);
  // Capture the exact Blobs behind the displayed images without changing the player's CSP.
  await page.evaluate(() => {
    const create = URL.createObjectURL;
    window.pictureHashes = new Map();
    URL.createObjectURL = blob => {
      const url = create.call(URL, blob);
      pictureHashes.set(url, blob.arrayBuffer().then(data => crypto.subtle.digest('SHA-256', data))
        .then(bytes => new Uint8Array(bytes).toHex()));
      return url;
    };
  });
  const pictures = page.locator('#screen img');
  const bytes = ['jpg', 'png', 'webp'].map(ext => sha(readFileSync(
    resolve(__dirname, '../examples/images/assets/sample.' + ext))));
  async function expectImages(expected) {
    await page.waitForFunction(async hashes => {
      if (document.querySelector('#stage').ariaBusy === 'true') return false;
      const images = [...document.querySelectorAll('#screen img')];
      if (images.length !== hashes.length) return false;
      for (const [i, img] of images.entries()) {
        await img.decode();
        if (await pictureHashes.get(img.src) !== hashes[i]) return false;
      }
      return true;
    }, expected);
  }
  await choose(page, app);
  await selectFolder(page);
  await expectImages(bytes);
  await pictures.first().click();
  await expectImages([bytes[0]]);
  const controls = page.getByText('Start Slideshow', {exact: true});
  await controls.waitFor({state: 'hidden'});
  const box = await page.locator('#screen').boundingBox();
  const drag = async (side, expected) => {
    const y = box.y + box.height * .6;
    await page.mouse.move(box.x + box.width * side, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * (1-side), y, {steps: 4});
    await page.mouse.up();
    await expectImages([bytes[expected]]);
  };
  await drag(.85, 1);
  await drag(.85, 2);
  await drag(.15, 1);
  await drag(.15, 0);
  const tap = () => page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await tap();
  await controls.waitFor();
  await tap();
  await controls.waitFor({state: 'hidden'});
  await page.keyboard.press('Escape');
  await expectImages(bytes);
  console.log('PASS SwpieView folder, 3 original bitmaps, full-screen swipes, taps and Back');
}

async function notepad(page) {
  const app = resolve(__dirname, '../artifacts/apks/notepad-v1.0.0.apk');
  assert.equal(sha(readFileSync(app)), require('../compatibility/catalog.json').apps.find(
    a => a.package === 'ir.cafebazaar.notepad').sha256);
  const fields = page.locator('#screen input, #screen textarea');
  const label = text => page.locator('#screen').getByText(text, {exact: true});
  await page.check('#persist');
  await choose(page, app);
  await label('You have no notes!').waitFor();
  await label('＋').click();
  await fields.nth(0).fill('Café');
  await fields.nth(1).fill('Body');
  await page.keyboard.press('Escape');
  await label('Café').waitFor();
  await label('Body').waitFor();
  await page.reload();
  await page.check('#persist');
  await choose(page, app);
  await label('Café').click();
  await fields.nth(1).waitFor();
  assert.equal(await fields.nth(0).inputValue(), 'Café');
  assert.equal(await fields.nth(1).inputValue(), 'Body');
  await page.keyboard.press('Escape');
  // RecyclerView can briefly retain the outgoing row during its change animation.
  await page.waitForFunction(() => [...document.querySelectorAll('#screen output')]
    .filter(row => row.textContent === 'Café').length === 1);
  await label('Body').waitFor();
  const tap = async (x, y) => {
    const box = await page.locator('#screen').boundingBox();
    await page.mouse.click(box.x + x * box.width / 390, box.y + y * box.height / 620);
  };
  const drawer = async text => {
    await tap(24, 22);
    await page.waitForFunction(title => [...document.querySelectorAll('#screen output')]
      .some(row => row.textContent === title && row.style.left === '0px'), text);
    await label(text).click();
  };
  await drawer('Create or edit folders');
  await label('Edit Folders').waitFor();
  await fields.first().fill('Work');
  await tap(362, 72);
  await fields.nth(1).waitFor();
  assert.equal(await fields.nth(1).inputValue(), 'Work');
  for (const action of ['Cancel', 'Delete Folder']) {
    await fields.nth(1).focus();
    await tap(24, 128);
    const dialog = page.getByRole('dialog');
    await dialog.getByText('Delete folder?', {exact: true}).waitFor();
    assert.equal(await page.locator('#main-window').evaluate(el => el.inert), true);
    await dialog.getByRole('button', {name: action, exact: true}).click();
    await dialog.waitFor({state: 'hidden'});
    if (action === 'Cancel') assert.equal(await fields.nth(1).inputValue(), 'Work');
  }
  await fields.nth(1).waitFor({state: 'detached'});
  await page.keyboard.press('Escape');
  await label('Café').waitFor();
  await drawer('Backup data');
  await label("Backup file 'notepad_backup.nbu' created successfully in your sdcard").waitFor();
  await page.reload();
  await page.check('#persist');
  await choose(page, app);
  await label('Café').waitFor();
  await label('Café').click();
  await fields.nth(1).fill('Temporary');
  await page.keyboard.press('Escape');
  await label('Temporary').waitFor();
  await page.reload();
  await page.check('#persist');
  await choose(page, app);
  await label('Temporary').waitFor();
  await drawer('Restore data');
  await label('notepad_backup.nbu').click();
  await page.getByRole('dialog').getByRole('button', {name: 'Restore', exact: true}).click();
  await page.getByText('The app exited with code 0.', {exact: false}).waitFor();
  await page.reload();
  await page.check('#persist');
  await choose(page, app);
  await label('Café').waitFor();
  await label('Body').waitFor();
  console.log('PASS Notepad create, Back, reload, open, folder dialogs, backup, edit, restore, exit and restart');
  await label('Café').click();
  await fields.nth(1).waitFor();
  await page.locator('#options summary').click();
  await page.locator('#choices').getByRole('button', {name: 'Delete'}).click();
  await label('Deleted Note Café').waitFor();
  // The Snackbar slides in from below the viewport before it can receive touch events.
  await page.waitForFunction(() => {
    const button = document.querySelector('#screen button[data-key="UNDO"]');
    return button && button.getBoundingClientRect().bottom <= document.querySelector('#screen').getBoundingClientRect().bottom + 1;
  });
  await label('UNDO').click();
  await label('Café').waitFor();
  await page.reload();
  await page.check('#persist');
  await choose(page, app);
  await label('Café').click();
  await fields.nth(1).waitFor();
  assert.equal(await fields.nth(1).inputValue(), 'Body');
  await page.uncheck('#persist');
  console.log('PASS Notepad options menu, Delete, Undo and saved body after reload');
}

async function scrollGrid(browser) {
  const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
  page.setDefaultTimeout(7500);
  await page.goto(url);
  // The desktop replay has already checked this APK's digest.
  await choose(page, resolve(__dirname, '../artifacts/apks/Charmap.apk'));
  const screen = page.locator('#screen');
  await screen.locator('select').selectOption('7');
  await page.locator('#options summary').tap();
  await page.getByRole('button', {name:'Show Editor',exact:true}).tap();
  await screen.locator('input').waitFor();
  await screen.scrollIntoViewIfNeeded();
  const box = await screen.boundingBox();
  const last = screen.locator('button[data-key="Ͽ"]');
  await page.waitForFunction(() => document.querySelector('#screen button[data-key="Ͽ"]')?.inert);
  const cdp = await page.context().newCDPSession(page);
  const touch = (type,y) => cdp.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] :
    [{x:box.x+box.width/2, y:box.y+box.height*y/620}]});
  await touch('touchStart',490);
  for (const y of [420,330,240,150,90]) await touch('touchMove',y);
  await touch('touchEnd');
  await page.waitForFunction(() => document.querySelector('#screen button[data-key="Ͽ"]').offsetTop === 540);
  await last.tap();
  await page.waitForFunction(() => document.querySelector('#screen input').value === 'Ͽ');
  await screen.focus();
  await page.keyboard.press('PageUp');
  await page.waitForFunction(() => document.querySelector('#screen button[data-key="Ͽ"]').inert);
  await screen.locator('button[data-key="Ω"]').tap();
  await page.waitForFunction(() => document.querySelector('#screen input').value === 'ϿΩ');
  console.log('PASS Chrome touch scroll, last cell, PageUp and original grid callback');
  await page.close();
}

async function corpus(browser) {
  const page = await browser.newPage({viewport: {width: 1280, height: 840}});
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => {
    if ((!r.url().startsWith(url) && !r.url().startsWith('blob:' + new URL(url).origin + '/')) || r.method() !== 'GET') errors.push(r.method() + ' ' + r.url());
  });
  const screen = page.locator('#screen');
  for (const app of require('../compatibility/catalog.json').apps.filter(a => a.file && !a.fetch)) {
    if (process.argv.includes('--long-timers')) {
      if (!app.long_run) continue;
      Object.assign(app, app.long_run);
      console.log('Waiting on the guest timer', app.title);
    }
    const file = resolve(__dirname, '../artifacts/apks', app.file);
    assert.equal(sha(readFileSync(file)), app.sha256);
    await page.goto(url);
    if (app.blocker) {
      await choose(page, file);
      for (const label of app.trigger || []) await screen.getByText(label, {exact: true}).click();
      const error = page.locator('#status.error');
      await error.waitFor();
      const diagnostic = await error.textContent();
      assert.ok(diagnostic.includes(app.blocker) && diagnostic.includes(app.location || ''), app.file + ' ' + diagnostic);
      assert.ok(await page.locator('#open').isEnabled());
      console.log('BLOCKED Chrome', app.file, app.blocker);
      continue;
    }
    await page.check('#tracing');
    if (app.reopen) await page.check('#persist');
    if (app.effects) await page.evaluate(() => {
      const urls = new Map(), create = URL.createObjectURL, play = HTMLMediaElement.prototype.play;
      window.effects = [];
      URL.createObjectURL = blob => {
        const url = create.call(URL, blob);
        if (blob.type === 'audio/mpeg') urls.set(url, blob);
        return url;
      };
      HTMLMediaElement.prototype.play = async function () {
        const blob = urls.get(this.src);
        this.muted = true;
        await play.call(this);
        if (blob && this.duration > 0) {
          const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
          window.effects.push(new Uint8Array(digest).toHex());
        }
      };
    });
    // Keep only the entry markers. A new frame replaces the on-screen trace.
    await page.evaluate(callbacks => {
      const trace = document.querySelector('#trace');
      window.missing = new Set(callbacks);
      new MutationObserver(() => {
        for (const method of window.missing) {
          if (trace.textContent.includes(method + ' 0000:')) window.missing.delete(method);
        }
      }).observe(trace, {childList: true});
    }, app.callbacks);
    await choose(page, file);
    await page.locator('#time').filter({hasText: 'ms'}).waitFor();
    assert.equal(await page.locator('#package').textContent(), app.package);
    const box = await screen.boundingBox();
    const point = (x, y) => [box.x + x * box.width / 390, box.y + y * box.height / 620];
    const steps = app.reopen ? [...app.actions, {restart: true}, ...app.reopen] : app.actions;
    async function checkCallbacks() {
      assert.deepEqual(await page.evaluate(() => Array.from(window.missing)), [], app.file + ' callbacks');
      if (app.effects) {
        await page.waitForFunction(count => window.effects.length >= count, app.effects.length);
        assert.deepEqual(await page.evaluate(() => window.effects), app.effects, app.file + ' packaged sound effects');
      }
    }
    let lastImage;
    for (const step of steps) {
      if (step.restart) {
        await checkCallbacks();
        await page.reload();
        await page.check('#persist');
        await choose(page, file);
        await page.locator('#time').filter({hasText: 'ms'}).waitFor();
        assert.equal(await page.locator('#package').textContent(), app.package);
      } else if (Array.isArray(step.expect)) {
        await page.waitForFunction(allowed =>
          Array.from(document.querySelectorAll('#screen output')).filter(el => !el.closest('[inert]') && allowed.includes(el.textContent)).length === 1,
          step.expect);
      } else if ('expect' in step) {
        if (step.title) assert.equal(await page.locator('#name').textContent(), step.title);
        await page.waitForFunction(({expect, count = 1, font, contains, checked, strike, error, fits, scrolled_to_end}) =>
          Array.from(document.querySelectorAll('#screen output, #screen input:not([type=range]), #screen textarea, #screen button'))
            .filter(el => !el.closest('[inert]') &&
              (contains ? (el.value || el.textContent).includes(expect) : (el.value || el.textContent) === expect) &&
              (!scrolled_to_end || (el.offsetTop < 0 && Math.abs(el.offsetTop + el.offsetHeight - el.parentElement.clientHeight) <= 1)) &&
              (!fits || (el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight)) &&
              (checked === undefined || el.getAttribute('aria-checked') === String(checked)) &&
              (strike === undefined || getComputedStyle(el).textDecorationLine.includes('line-through') === strike) &&
              (error === undefined || el.title === error) &&
              (!font || parseFloat(getComputedStyle(el).fontSize) === font)).length === count, step);
      } else if (step.images) {
        const list = screen.locator('img:visible');
        assert.equal(await list.count(), step.images);
        const bitmap = await list.first().evaluate(async (img, pixels) => {
          await img.decode();
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          for (const [x, y, white] of pixels) {
            const rgba = ctx.getImageData(x, y, 1, 1).data;
            if (white ? !rgba.every(c => c > 242) : rgba[3] > 12) throw Error('Unexpected image pixel ' + [x, y, ...rgba]);
          }
          return canvas.toDataURL();
        }, step.pixels || []);
        if (step.changed) assert.ok(lastImage && lastImage !== bitmap, app.file + ' unchanged image');
        lastImage = bitmap;
      } else if (step.icons) {
        const icons = await screen.locator('button').evaluateAll(async buttons => {
          const sources = buttons.map(b => b.style.backgroundImage).filter(Boolean);
          for (const url of sources) {
            const image = new Image();
            image.src = url.slice(5, -2);
            await image.decode();
          }
          return sources.length;
        });
        assert.equal(icons, step.icons);
      } else if (step.background) {
        const color = parseInt(step.background, 16);
        const rgb = 'rgb(' + [16,8,0].map(n => color >> n & 255).join(', ') + ')';
        await page.waitForFunction(expected =>
          getComputedStyle(document.querySelector('#main-window > :first-child')).backgroundColor === expected, rgb);
      } else if (step.choose) {
        const [index, value] = step.choose;
        const el = screen.locator('select, input[type=range]').nth(index);
        if (await el.getAttribute('type') === 'range') {
          await el.focus();
          const delta = value - Number(await el.inputValue());
          for (let i = 0; i < Math.abs(delta); ++i) await el.press(delta > 0 ? 'ArrowRight' : 'ArrowLeft');
          await page.locator('#stage[aria-busy=false]').waitFor();
          assert.equal(await el.inputValue(), String(value), app.file + ' range after queued keys');
        } else await el.selectOption(String(value));
      } else if ('focus' in step) {
        await screen.locator('input:not([type=range]), textarea').nth(step.focus).click();
      } else if (step.type) {
        if (step.replace) await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type(step.type);
      } else if (step.hold) {
        const [x,y,ms] = step.hold;
        await page.mouse.move(...point(x,y));
        await page.mouse.down();
        await page.waitForTimeout(ms);
        await page.mouse.up();
      } else if (step.tap) {
        await page.mouse.click(...point(...step.tap));
      } else if (step.scroll) {
        const [x,y,dy] = step.scroll;
        await page.mouse.move(...point(x,y));
        await page.mouse.wheel(0,dy);
      } else if (step.swipe) {
        const [x,y,a,b] = step.swipe;
        await page.mouse.move(...point(x,y));
        await page.mouse.down();
        await page.mouse.move(...point(a,b), {steps: 4});
        await page.mouse.up();
      } else if (step.menu) {
        await page.locator('#options summary').click();
        await page.locator('#choices').getByRole('button', {name: step.menu, exact: true}).click();
      } else if (step.back) {
        await page.keyboard.press('Escape');
      } else if (step.click) {
        await screen.getByText(step.click, {exact: true}).click();
      } else throw Error('Unsupported step ' + JSON.stringify(step));
      if (step.closes) await page.locator('#status').filter({hasText: 'The app closed.'}).waitFor();
      if (step.wait_ms) await page.waitForTimeout(step.wait_ms);
      await page.locator('#stage[aria-busy=false]').waitFor();
      assert.equal(await page.locator('#status.error').count(), 0, await page.locator('#status').textContent());
    }
    if (!app.reopen) await checkCallbacks();
    console.log('PASS Chrome', app.file, steps.filter(s => 'expect' in s || s.background));
  }
  // Open a working APK again in the same page after the last rejection.
  await choose(page, resolve(__dirname, '../fixtures/generated/counter.apk'));
  await screen.getByText('Increment', {exact: true}).click();
  await screen.getByText('1', {exact: true}).waitFor();
  assert.deepEqual(errors, []);
  await page.close();
}

// A fresh worker for every observation. Time clicks inside Chrome, excluding
// Playwright polling, pointer travel and the gaps between physical actions.
async function benchmark(browser) {
  const cases = [
    ['calculator', 'SimpleCalculator.apk', 'uk.ac.nott.cs.itxpm', '7+5=', ['7', '', '5', '12']],
    ['kascalc', 'KasCalc.apk', 'com.kasroudra.kascalc', '9√', ['9', '3.0']],
    ['notepad', 'notepad-v1.0.0.apk', 'ir.cafebazaar.notepad', '＋', []],
  ];
  const module = readFileSync(resolve(__dirname, '../target/web/droidless.wasm'));
  const report = {chrome: browser.version(), wasm: {bytes: module.length, sha256: sha(module)},
    warmup: 1, rounds: 11, samples: {}, summary: {}};
  const page = await browser.newPage({viewport: {width: 1280, height: 900}});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  for (let n = 0; n <= report.rounds; ++n) {
    for (const [name, file, pkg, keys, expected] of cases) {
      const path = resolve(__dirname, '../artifacts/apks', file);
      assert.equal(sha(readFileSync(path)), require('../compatibility/catalog.json').apps.find(a => a.package === pkg).sha256);
      await page.goto(url);
      await page.evaluate(() => document.fonts.ready);
      assert(!await page.isChecked('#tracing') && !await page.isChecked('#persist'));
      await choose(page, path);
      await page.locator('#time').filter({hasText: 'ms'}).waitFor();
      const sample = await page.evaluate(() => {
        const first = performance.getEntriesByName('apk-to-frame')[0];
        const {bytes, ...detail} = first.detail;
        return {bytes, ...detail, first: first.duration, actions: 0};
      });
      assert.equal(sample.bytes, module.length);
      delete sample.bytes;
      const screen = page.locator('#screen');
      for (const [i, key] of [...keys].entries()) {
        await screen.evaluate(el => {
          window.measured = new Promise(resolve => {
            el.addEventListener('click', () => {
              const start = performance.now();
              const observer = new MutationObserver(() => {
                observer.disconnect();
                requestAnimationFrame(() => requestAnimationFrame(() => resolve(performance.now() - start)));
              });
              observer.observe(el, {attributeFilter: ['data-frame']});
            }, {capture: true, once: true});
          });
        });
        await screen.locator(`[data-key="${key}"]`).click();
        if (name === 'notepad') {
          await screen.locator('input:not([readonly])').nth(1).waitFor();
          assert.equal(await screen.locator('input:not([readonly])').count(), 2);
        } else {
          await page.locator('#screen[data-frame="' + (i + 2) + '"]').waitFor();
          const value = name === 'calculator' ? await screen.locator('output').textContent() : await screen.locator('input').inputValue();
          assert.equal(value, expected[i]);
        }
        sample.actions += await page.evaluate(() => Promise.race([window.measured, new Promise((_, reject) =>
          setTimeout(() => reject(Error('Missing click or frame')), 5000))]));
      }
      (report.samples[name] ??= []).push(sample);
    }
    console.log('PASS Chrome benchmark round', n);
  }
  assert.deepEqual(errors, []);
  assert.equal(sha(await (await page.request.get(url + 'droidless.wasm')).body()), report.wasm.sha256);
  for (const [name, values] of Object.entries(report.samples)) {
    const stats = report.summary[name] = {};
    for (const key of Object.keys(values[0])) {
      const a = values.slice(1).map(row => row[key]).sort((l, r) => l - r);
      assert(a.every(t => Number.isFinite(t) && t >= 0));
      stats[key] = {median: +a[5].toFixed(3), q1: +((a[2]+a[3])/2).toFixed(3), q3: +((a[7]+a[8])/2).toFixed(3)};
    }
    console.log(name, 'first ms', stats.first, 'actions ms', stats.actions);
  }
  writeFileSync(resolve(__dirname, '../artifacts/web.json'), JSON.stringify(report, null, 2) + '\n');
  await page.close();
}

async function check(browser) {
  if (process.argv.includes('--benchmark')) return benchmark(browser);
  if (process.argv.includes('--long-timers')) return corpus(browser);
  if (process.argv.includes('--corpus')) {
    await corpus(browser);
    return scrollGrid(browser);
  }
  const errors = [];
  const times = [];
  const sizes = {};
  const actions = page => page.locator('#screen button');
  for (let n = 0; n < 12; n++) {
    const page = await browser.newPage({viewport: {width: 1280, height: 800}});
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {
      if ((!r.url().startsWith(url) && !r.url().startsWith('blob:' + new URL(url).origin + '/')) || r.method() !== 'GET') errors.push(r.method() + ' ' + r.url());
    });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    if (!n) {
      await choose(page, {name: 'wrong.apk', mimeType: 'application/octet-stream', buffer: Buffer.alloc(24317)});
      await page.locator('#status.error').waitFor();
      assert.match(await page.locator('#status').textContent(), /format:/);
      assert.equal(await actions(page).count(), 0);
    }
    await page.check('#tracing');
    await choose(page, apk);
    await page.locator('#time').filter({hasText: 'ms'}).waitFor();
    const startup = await page.evaluate(() => performance.getEntriesByName('apk-to-frame')[0].duration);
    if (n) times.push(startup);
    if (!n) {
      const response = await page.request.get(url + 'droidless.wasm');
      const file = response.url().split('/').pop();
      const bytes = await response.body();
      assert.equal(sha(bytes), sha(readFileSync(resolve(__dirname, '../target/web', file))));
      sizes[file] = bytes.length;
    }
    assert.equal(await page.locator('output').textContent(), ref.initial);
    assert.equal(Number(await page.locator('output').getAttribute('data-id')), ref.display_id);
    assert.equal(Number(await page.locator('#count').textContent()), ref.launch_instructions);
    const buttons = await actions(page).evaluateAll(list => Object.fromEntries(
      list.filter(b => !b.disabled).map(b => [b.textContent, Number(b.dataset.id)])));
    assert.deepEqual(buttons, ref.buttons);
    const keyStyle = await page.locator('[data-key="7"]').evaluate(b => [b.style.backgroundImage, b.style.backgroundSize]);
    assert.match(keyStyle[0], /^url\("blob:/);
    assert.equal(keyStyle[1], '100% 100%');
    const scenario = ref.scenarios[n - 1];
    if (scenario) {
      let trace = await page.locator('#trace').textContent();
      for (const [i, key] of [...scenario.keys].entries()) {
        await page.locator(`[data-key="${key}"]`).click();
        await page.locator('#screen[data-frame="' + (i + 2) + '"]').waitFor();
        assert.equal(await page.locator('output').textContent(), scenario.displays[i], scenario.keys);
        trace += await page.locator('#trace').textContent();
      }
      assert.equal(sha(trace), scenario.trace_sha256, scenario.keys);
      assert.equal(Number(await page.locator('#count').textContent()), scenario.instructions);
      console.log('PASS', scenario.keys, '→', JSON.stringify(scenario.displays.at(-1)), 'matching DEX trace');
    }
    if (!n) {
      await page.keyboard.type('7+5');
      await page.keyboard.press('Enter');
      await page.locator('#screen[data-frame="5"]').waitFor();
      assert.equal(await page.locator('output').textContent(), '12');
      await page.setViewportSize({width: 320, height: 700});
      await page.getByText('Last DEX trace', { exact: true }).click();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.locator('[data-key="c"]').click();
      await page.locator('#screen[data-frame="6"]').waitFor();
      assert.equal(await page.locator('output').textContent(), '');
      await page.keyboard.type('1/10000000=');
      await page.locator('output').filter({hasText: '0.0000001'}).waitFor();
      await page.setViewportSize({width: 1280, height: 800});
      await page.click('#sample');
      await page.getByText('Increment', {exact: true}).click();
      await page.locator('output').filter({hasText: /^1$/}).waitFor();
      await page.locator('#screen input').fill('Café');
      await page.getByText('Copy input', {exact: true}).click();
      await page.locator('output').filter({hasText: 'Café'}).waitFor();
      assert.match(await page.locator('#trace').textContent(), /->onClick/);
      const multi = require('../compatibility/catalog.json').apps.find(app => app.multidex).multidex;
      await choose(page, resolve(__dirname, '../fixtures/generated', multi.file));
      let trace = '';
      for (const step of multi.actions) {
        if (step.click) await page.getByText(step.click, {exact: true}).click();
        else {
          await page.locator('#stage[aria-busy=false]').waitFor();
          assert.equal(await page.locator('#screen output').textContent(), step.expect);
          trace += await page.locator('#trace').textContent();
        }
      }
      assert.equal(sha(trace), multi.trace_sha256);
      console.log('PASS cross-module launcher, recursion and listeners with matching DEX trace');
      await page.uncheck('#tracing');
      await page.keyboard.press('Escape');
      await page.locator('#status').filter({hasText: 'closed'}).waitFor();
      await choose(page, resolve(__dirname, '../fixtures/generated/images.apk'));
      await page.getByText('PNG 96x64 | JPEG 96x64 | WebP 96x64 | XML pull OK', {exact: true}).waitFor();
      const dimensions = await page.locator('#screen img').evaluateAll(async list => {
        await Promise.all(list.map(el => el.decode()));
        return list.map(el => [el.naturalWidth, el.naturalHeight]);
      });
      assert.deepEqual(dimensions, Array(4).fill([96, 64]));
      console.log('PASS four decoded PNG, JPEG and WebP image views');
      await choose(page, resolve(__dirname, '../fixtures/generated/grids.apk'));
      await page.getByRole('button', {name: 'Photo 3'}).click();
      await page.getByText('Selected photo 3 · id 3000000002', {exact: true}).waitFor();
      await page.getByText('Refresh photos', {exact: true}).click();
      await page.getByText('4 photos · refreshed from adapter', {exact: true}).waitFor();
      assert.equal(await page.locator('#screen img').count(), 4);
      console.log('PASS grid image selection, long ID and adapter refresh');
      await choose(page, resolve(__dirname, '../fixtures/generated/documents.apk'));
      await page.getByText('Pick image folder', {exact: true}).click();
      await page.locator('#cancel').click();
      await page.getByText('Folder selection cancelled', {exact: true}).waitFor();
      await page.getByText('Pick image folder', {exact: true}).click();
      await selectFolder(page);
      await page.getByText('3 images · document streams', {exact: true}).waitFor();
      assert.deepEqual(await page.locator('#screen img').evaluateAll(async list => {
        await Promise.all(list.map(el => el.decode()));
        return list.map(el => el.alt);
      }), ['sample.jpg', 'sample.png', 'sample.webp']);
      console.log('PASS folder denial, local selection, document query and image streams');
      await gallery(page);
      await notepad(page);
      await choose(page, resolve(__dirname, '../fixtures/generated/results.apk'));
      await page.getByText('Open child', {exact: true}).click();
      await page.getByText('Return result', {exact: true}).click();
      await page.getByText('Result 7:-1:at finish:image/png', {exact: true}).waitFor();
      await page.getByText('Open child', {exact: true}).click();
      await page.getByText('Cancel result', {exact: true}).waitFor();
      await page.keyboard.press('Escape');
      await page.getByText('Result 7:0:none', {exact: true}).waitFor();
      console.log('PASS Activity intents, results and cancellation via Back');
      const prefs = resolve(__dirname, '../fixtures/generated/preferences.apk');
      await page.check('#persist');
      await choose(page, prefs);
      await page.getByText('Edit note', {exact: true}).click();
      await page.locator('#screen input').fill('Café au lait');
      await page.getByText('Save note', {exact: true}).click();
      await page.getByText('Café au lait', {exact: true}).waitFor();
      await page.reload();
      await page.uncheck('#persist');
      await choose(page, prefs);
      await page.getByText('No saved note', {exact: true}).waitFor();
      await page.check('#persist');
      await choose(page, prefs);
      await page.getByText('Café au lait', {exact: true}).waitFor();
      await page.getByText('Clear note', {exact: true}).click();
      await page.getByText('No saved note', {exact: true}).waitFor();
      await page.uncheck('#persist');
      console.log('PASS opted-in persistence, page reload and ephemeral isolation');
      await choose(page, resolve(__dirname, '../fixtures/generated/scheduling.apk'));
      await page.getByText('Start worker', {exact: true}).click();
      await page.getByText('Worker result: kept-consumer:payload', {exact: true}).waitFor();
      await page.getByText('Start timer', {exact: true}).click();
      await page.getByText('Timer done: 3', {exact: true}).waitFor();
      console.log('PASS guest worker, queued UI message and three delayed callbacks');
      const kas = resolve(__dirname, '../artifacts/apks/KasCalc.apk');
      assert.equal(sha(readFileSync(kas)), require('../compatibility/catalog.json').apps.find(
        a => a.package === 'com.kasroudra.kascalc').sha256);
      await choose(page, kas);
      for (const key of ['9', '√']) await page.locator(`[data-key="${key}"]`).click();
      await page.locator('#screen[data-frame="3"]').waitFor();
      assert.equal(await page.locator('#screen input').inputValue(), '3.0');
      await page.check('#tracing');
      await choose(page, kas);
      await page.locator('#screen[data-frame="1"] input').waitFor();
      await page.keyboard.type('7-5=');
      await page.locator('#screen[data-frame="9"]').waitFor();
      assert.equal(await page.locator('#screen input').inputValue(), '2.0');
      assert.match(await page.locator('#trace').textContent(), /->onKey\(/);
      console.log('PASS invalid archive recovery, keyboard, mobile, Counter, Back and KasCalc onKey');
      await delayedSample(page);
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  const report = {chrome: browser.version(), sizes, startup_ms: times};
  writeFileSync(resolve(__dirname, '../artifacts/calculator-web.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(report, 'median ms', times.toSorted((a, b) => a - b)[5]);
}

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: !process.env.DROIDLESS_SHOW_BROWSER});
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
