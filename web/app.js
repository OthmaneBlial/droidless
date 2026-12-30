import {openApk} from './engine.js';

const el = id => document.getElementById(id);
const input = el('apk');
const open = el('open');
const stage = el('stage');
const keys = el('keys');

function status(message, error = false) {
  el('status').textContent = message;
  el('status').classList.toggle('error', error);
}

function mount(app) {
  const display = document.createElement('output');
  display.setAttribute('aria-label', 'Calculator display');
  const controls = app.controls.filter(c => c.view.listener);
  const screen = app.controls.find(c => c.view.type === 'Landroid/widget/TextView;');
  if (controls.length !== 17 || !screen) throw Error('Incomplete guest view tree.');
  display.dataset.id = screen.id;
  keys.replaceChildren(display);
  function paint() {
    display.value = screen.view.value;
    display.scrollLeft = display.scrollWidth;
    el('count').textContent = app.instructions;
    el('trace').textContent = app.trace.join('');
    el('trace').scrollTop = 0;
  }
  for (const {id, ref, view} of controls) {
    const button = document.createElement('button');
    button.dataset.id = id;
    button.dataset.key = view.value;
    button.textContent = view.value;
    button.addEventListener('click', () => {
      try {
        app.click(ref);
        paint();
      } catch (error) {
        for (const b of keys.querySelectorAll('button')) b.disabled = true;
        status(error.message, true);
      }
    });
    keys.append(button);
  }
  el('activity').textContent = app.activity;
  paint();
  el('empty').hidden = el('help').hidden = true;
  el('running').hidden = el('device').hidden = false;
  el('integrity').textContent = 'SHA-256 verified · 7c1adc93…94b98921';
  el('lead').textContent = 'Click the keys or type an expression. Each press calls the Android app’s own onClick method.';
  open.firstChild.textContent = 'Reopen APK ';
  document.body.classList.add('loaded');
  keys.focus({preventScroll: true});
}

async function load(file) {
  if (!file || open.disabled) return;
  const start = performance.now();
  open.disabled = true;
  status('Checking the APK…');
  try {
    const app = await openApk(file);
    mount(app);
    status('Simple Calculator 1.0 · Running locally');
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const duration = performance.now() - start;
    el('time').textContent = duration.toFixed(1) + ' ms';
    performance.measure('apk-to-frame', {start, duration});
  } catch (error) {
    status(error.message, true);
  } finally {
    open.disabled = false;
  }
}

open.addEventListener('click', () => input.click());
input.addEventListener('change', () => {
  load(input.files[0]);
  input.value = '';
});
stage.addEventListener('dragover', event => {
  event.preventDefault();
  stage.classList.add('over');
});
stage.addEventListener('dragleave', () => stage.classList.remove('over'));
stage.addEventListener('drop', event => {
  event.preventDefault();
  stage.classList.remove('over');
  load(event.dataTransfer.files[0]);
});
document.addEventListener('keydown', event => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  if (event.key === 'Enter' && event.target.matches('button, summary, a')) return;
  const key = ({'*': 'x', Enter: '=', Escape: 'c'})[event.key] ?? event.key.toLowerCase();
  const button = Array.from(keys.querySelectorAll('button')).find(b => b.dataset.key === key);
  if (button) {
    event.preventDefault();
    button.click();
  }
});
