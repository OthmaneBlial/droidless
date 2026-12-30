// Run against the local demo with the installed stable Google Chrome.
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
const {readFileSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {chromium} = require('playwright-core');
const ref = require('../compatibility/simple-calculator.json');

const url = 'http://127.0.0.1:8765/';
const apk = resolve(__dirname, '../artifacts/apks/SimpleCalculator.apk');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
assert.equal(sha(readFileSync(apk)), ref.apk_sha256);

async function choose(page, file) {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#open').click();
  await (await chooser).setFiles(file);
}

async function check(browser) {
  const errors = [];
  const times = [];
  const sizes = {};
  const actions = page => page.locator('#keys button');
  for (let n = 0; n < 12; n++) {
    const page = await browser.newPage({viewport: {width: 1280, height: 800}});
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => {
      if (!r.url().startsWith(url) || r.method() !== 'GET') errors.push(r.method() + ' ' + r.url());
    });
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    if (!n) {
      await choose(page, {name: 'wrong.apk', mimeType: 'application/octet-stream', buffer: Buffer.alloc(24317)});
      await page.locator('#status.error').waitFor();
      assert.match(await page.locator('#status').textContent(), /SHA-256 mismatch/);
      assert.equal(await actions(page).count(), 0);
    }
    const wasm = ['dex.wasm', 'apk.wasm'].map(file => page.waitForResponse(url + file));
    await choose(page, apk);
    await page.locator('#time').filter({hasText: 'ms'}).waitFor();
    const startup = await page.evaluate(() => performance.getEntriesByName('apk-to-frame')[0].duration);
    if (n) times.push(startup);
    for (const response of await Promise.all(wasm)) {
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
    const scenario = ref.scenarios[n - 1];
    if (scenario) {
      let trace = await page.locator('#trace').textContent();
      for (const [i, key] of [...scenario.keys].entries()) {
        await page.locator(`[data-key="${key}"]`).click();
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
      assert.equal(await page.locator('output').textContent(), '12');
      await page.setViewportSize({width: 320, height: 700});
      await page.locator('summary').click();
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      await page.locator('[data-key="c"]').click();
      assert.equal(await page.locator('output').textContent(), '');
      await page.keyboard.type('1/10000000=');
      assert.equal(await page.locator('output').textContent(), '0.0000001');
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  const report = {chrome: browser.version(), sizes, startup_ms: times};
  writeFileSync(resolve(__dirname, '../artifacts/calculator-web.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(report, 'median ms', times.toSorted((a, b) => a - b)[5]);
}

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: false});
  try { await check(browser); } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
