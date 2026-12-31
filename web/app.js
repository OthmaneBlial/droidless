const $ = id => document.getElementById(id);
const screen = $('screen');
const main = $('main-window'), dialog = $('dialog'), shade = $('shade');
const width = 390, height = 620;
const controls = new Map();
const images = new Map();
const sounds = new Map();

function playEffect(id, blob) {
  if (sounds.has(id)) return;
  if (sounds.size >= 8) {
    $('status').textContent = 'Too many simultaneous sounds.';
    return;
  }
  const url = URL.createObjectURL(blob);
  const clip = new Audio(url);
  const release = () => {
    URL.revokeObjectURL(url);
    if (sounds.get(id) === clip) sounds.delete(id);
  };
  sounds.set(id, clip);
  clip.onended = release;
  clip.play().catch(() => {
    if (sounds.get(id) === clip) $('status').textContent = 'Could not play this sound. Check site audio permissions.';
    release();
  });
}
const scrollAreas = [];
let drag = null;
let engine, apk, started, watchdog, clock, nextFile, sampleRequest;
let seq = 0, pending = 0, keyTarget = 0;
const held = new Map();

const color = value => '#' + (value & 0xffffff).toString(16).padStart(6, '0') +
  (value >>> 24).toString(16).padStart(2, '0');

function fit() {
  const scale = $('viewport').clientWidth / width;
  screen.style.transform = 'scale(' + scale + ')';
  $('viewport').style.height = Math.ceil(height * scale) + 'px';
}
new ResizeObserver(fit).observe($('viewport'));
screen.style.width = width + 'px';
screen.style.height = height + 'px';

function stop(message, error = false) {
  clearTimeout(clock);
  engine?.terminate();
  engine = nextFile = null;
  pending = seq = keyTarget = 0;
  held.clear();
  for (const clip of sounds.values()) { clip.pause(); URL.revokeObjectURL(clip.src); }
  sounds.clear();
  pointer = drag = null;
  scrollAreas.length = 0;
  screen.classList.remove('touch', 'pannable');
  clearTimeout(watchdog);
  $('options').open = false;
  main.replaceChildren();
  main.inert = false;
  dialog.replaceChildren();
  dialog.hidden = shade.hidden = true;
  shade.onclick = null;
  controls.clear();
  for (const url of images.values()) URL.revokeObjectURL(url);
  images.clear();
  document.body.classList.remove('loaded');
  $('running').hidden = $('device').hidden = $('picker').hidden = true;
  $('viewport').hidden = false;
  $('help').hidden = $('empty').hidden = false;
  $('trace').textContent = $('time').textContent = '';
  $('status').classList.toggle('error', error);
  $('status').textContent = message;
  $('stage').setAttribute('aria-busy', 'false');
}

function send(op, id, text) {
  if (!engine || (nextFile && op !== 'shutdown')) return;
  if (pending >= 128) return stop('Input queue full. Please reopen the APK.', true);
  engine.postMessage({op, id, text, focused: document.hasFocus()});
  if (!pending++) {
    $('stage').setAttribute('aria-busy', 'true');
    arm();
  }
}

function arm() {
  clearTimeout(watchdog);
  watchdog = setTimeout(() => stop('The app did not respond within 30 seconds.', true), 30000);
}

// Snapshot positions are absolute. Keep live editors in place across frames.
function draw(node, active, parent = main, inherited = 0, alpha = 1, next = parent.firstElementChild) {
  const {handle, control, rect, view: v} = node;
  if (v.visible) return next;
  if (node.scroll && !parent.inert) scrollAreas.push({bounds: node.clips?.input || rect, axis: node.scroll});
  const target = node.target || inherited;
  const tag = ['div', 'button', 'output', 'input', 'img', 'input', 'select'][control];
  let el = controls.get(handle);
  if (!el) {
    el = document.createElement(tag);
    el.dataset.id = String(v.id);
    if (control === 5 || control === 6) {
      if (control === 5) el.type = 'range';
      el.onchange = () => send('choose', handle, el.value);
    } else if (tag === 'input') {
      el.onfocus = () => {
        if (el.dataset.select) el.select();
        send('focus', handle);
      };
      el.oninput = () => send('input', handle, el.value);
    }
    controls.set(handle, el);
  }
  // An APK may reveal a field between two existing ones. Keep paint and tab order in sync.
  if (el !== next) {
    if (el.isConnected && parent.moveBefore) parent.moveBefore(el, next);
    else parent.insertBefore(el, next);
  }
  active.add(handle);
  el.style.left = rect.x + 'px';
  el.style.top = rect.y + 'px';
  el.style.width = rect.width + 'px';
  el.style.height = rect.height + 'px';
  // A mask crops pixels without changing the layout or the input area.
  if (node.clips) {
    const {paint, input} = node.clips;
    el.style.mask = `linear-gradient(black,black) ${paint.x-rect.x}px ${paint.y-rect.y}px / ${paint.width}px ${paint.height}px no-repeat`;
    el.style.clipPath = `inset(${input.y-rect.y}px ${rect.x+rect.width-input.x-input.width}px ${rect.y+rect.height-input.y-input.height}px ${input.x-rect.x}px)`;
    el.inert = !input.width || !input.height;
  } else {
    el.style.mask = el.style.clipPath = '';
    el.inert = false;
  }
  el.style.opacity = alpha * v.alpha;
  el.style.color = color(node.foreground);
  el.style.borderRadius = v.radius ? v.radius + 'px' : '';
  el.style.boxShadow = v.stroke_width ? 'inset 0 0 0 ' + v.stroke_width + 'px ' + color(v.stroke) : '';
  el.style.backgroundColor = v.has_background || v.background ? color(v.background) : '';
  el.style.fontFamily = ['', 'serif', 'monospace'][v.font_family] || '';
  el.style.fontWeight = v.font_style & 1 ? 'bold' : '';
  el.style.fontStyle = v.font_style & 2 ? 'italic' : '';
  el.style.textDecorationLine = ['', 'underline', 'line-through', 'underline line-through'][(v.paint_flags >>> 3) & 3];
  el.classList.toggle('scroll-text', v.scroll_text);
  el.style.tabSize = node.tabStop ? node.tabStop + 'px' : '';
  if (tag === 'output') {
    el.classList.toggle('tabbed', Boolean(node.tabStop));
    const gravity = v.gravity & 112;
    el.style.alignItems = gravity === 80 ? 'flex-end' :
      gravity === 48 || (!gravity && v.text.includes('\n')) ? 'flex-start' : '';
  }
  el.style.fontSize = Math.min(256, Math.max(1, v.text_size)) + 'px';
  el.style.textAlign = (v.gravity & 7) === 5 ? 'right' : (v.gravity & 7) === 1 ? 'center' : '';
  el.style.justifyContent = el.style.textAlign === 'right' ? 'flex-end' : el.style.textAlign;
  if (node.live) el.setAttribute('aria-live', node.live === 2 ? 'assertive' : 'polite');
  else if (node.live === 0) el.removeAttribute('aria-live');
  const description = v.content_description || v.hint;
  if (description) el.setAttribute('aria-label', description);
  else el.removeAttribute('aria-label');
  if (v.error_text) {
    el.title = v.error_text;
    el.setAttribute('aria-invalid', 'true');
    el.setAttribute('aria-description', v.error_text);
  } else {
    el.removeAttribute('title');
    el.removeAttribute('aria-invalid');
    el.removeAttribute('aria-description');
  }
  if (node.choice) {
    const {min, max, current, labels} = node.choice;
    el.disabled = !v.enabled;
    el.setAttribute('aria-label', description || v.kind);
    if (control === 5) {
      el.min = min;
      el.max = max;
    } else if (el.options.length !== labels.length || labels.some((label, i) =>
      el.options[i].textContent !== label || el.options[i].value !== String(min + i))) {
      el.replaceChildren(...labels.map((label, i) => new Option(label, String(min + i))));
    }
    // An earlier SeekBar reply must not undo newer arrow keys still queued in the worker.
    if (!el.matches(':active') && (!pending || document.activeElement !== el)) el.value = current;
  } else if (tag === 'input') {
    el.placeholder = v.hint;
    el.inputMode = node.input?.mode || 'text';
    el.dataset.select = node.input?.select ? 'all' : '';
    el.style.setProperty('--hint', node.input?.hint ? color(node.input.hint) : '');
    el.style.setProperty('--highlight', node.input?.highlight ? color(node.input.highlight) : '');
    el.readOnly = !v.editable;
    el.disabled = !v.enabled;
    if (el.value !== v.text && (!pending || document.activeElement !== el)) el.value = v.text;
  } else {
    if (tag === 'img') {
      el.alt = description;
      const source = images.get(v.image);
      if (source && el.src !== source) el.src = source;
      if (!source) el.removeAttribute('src');
      el.style.objectFit = ['none', 'fill', 'contain', 'contain', 'contain', 'none', 'cover', 'scale-down'][v.image_scale] || 'contain';
      el.style.objectPosition = v.image_scale === 2 ? 'left top' : v.image_scale === 4 ? 'right bottom' : 'center';
    }
    else if (el.textContent !== v.text) el.textContent = v.text;
    if (tag === 'button') {
      el.disabled = !v.enabled || (!target && !screen.classList.contains('touch'));
      el.dataset.key = v.text;
      if (v.check_role) {
        el.setAttribute('role', v.check_role);
        el.setAttribute('aria-checked', String(v.checked));
      }
      el.style.borderColor = v.has_background || node.backgroundImage ? 'transparent' : '';
      el.style.backgroundImage = images.has(v.image) ? 'url(' + images.get(v.image) + ')' : '';
      el.style.backgroundSize = node.backgroundImage ? '100% 100%' : 'contain';
      el.style.backgroundRepeat = 'no-repeat';
      el.style.backgroundPosition = 'center';
    } else if (target && v.enabled) {
      el.setAttribute('role', 'button');
      el.tabIndex = 0;
      el.onkeydown = event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          el.click();
        }
      };
    } else {
      el.removeAttribute('role');
      el.removeAttribute('tabindex');
      el.onkeydown = null;
    }
    el.onclick = target && v.enabled ? event => {
      if (!event.detail || !screen.classList.contains('touch')) send('click', target);
    } : null;
  }
  next = el.nextElementSibling;
  for (const child of node.children) next = draw(child, active, parent, target, alpha * v.alpha, next);
  return next;
}

function show({op, frame, timing, error, images: added, activeImages, effects}) {
  clearTimeout(watchdog);
  if (error) return stop(apk.name + ' · ' + error, true);
  if (nextFile) {
    if (op === 'shutdown' || frame.exit !== undefined) start(nextFile);
    return;
  }
  if (frame.exit !== undefined) return stop(`The app exited with code ${frame.exit}. Reopen the APK to restart.`, frame.exit !== 0);
  if (!frame.tree && !frame.picker) return stop('The app closed. Choose a file to start again.');
  clearTimeout(clock);
  if (--pending) arm();
  else if (frame.wake >= 0) clock = setTimeout(() => send('tick'), Math.min(frame.wake, 2147483647));
  if (timing) {
    document.body.classList.add('loaded');
    $('running').hidden = $('device').hidden = false;
    $('help').hidden = $('empty').hidden = true;
    $('package').textContent = frame.package;
    $('status').textContent = apk.name + ' · Running locally';
    fit();
    screen.focus({preventScroll: true});
  }
  for (const [id, blob] of effects) playEffect(id, blob);
  const title = frame.label || frame.package;
  if ($('name').textContent !== title) $('name').textContent = $('name').title = title;
  const active = new Set();
  scrollAreas.length = 0;
  const ids = new Set(activeImages);
  for (const [id, url] of images) {
    if (!ids.has(id)) { URL.revokeObjectURL(url); images.delete(id); }
  }
  for (const [id, blob] of added) images.set(id, URL.createObjectURL(blob));
  $('options').hidden = !frame.options;
  if (!frame.options || op === 'select') $('options').open = false;
  if (op === 'menu' && $('options').open) {
    $('choices').replaceChildren();
    for (const item of frame.menu) {
      const button = document.createElement('button');
      button.disabled = !item.enabled;
      button.textContent = (item.checked ? '✓ ' : '') + item.title;
      button.onclick = () => {
        $('options').open = false;
        send('select', item.handle);
      };
      $('choices').append(button);
    }
    if (!frame.menu.length) $('choices').textContent = 'No options';
  }
  screen.classList.toggle('touch', frame.touch);
  $('picker').hidden = !frame.picker;
  $('viewport').hidden = frame.picker;
  if (frame.picker) {
    $('select').focus({preventScroll: true});
  } else {
    fit();
    const modal = frame.dialog;
    const wasOpen = !dialog.hidden;
    main.inert = Boolean(modal);
    dialog.hidden = shade.hidden = !modal;
    if (modal) {
      if (frame.underlay) draw(frame.underlay, active);
      dialog.style.width = modal.width + 'px';
      dialog.style.height = modal.height + 'px';
      dialog.setAttribute('aria-label', modal.title || 'Dialog');
      shade.onclick = () => send('outside', modal.handle);
      draw(frame.tree, active, dialog);
      if (!wasOpen) dialog.focus({preventScroll: true});
    } else {
      draw(frame.tree, active);
      if (wasOpen) screen.focus({preventScroll: true});
    }
  }
  screen.classList.toggle('pannable', scrollAreas.length > 0);
  for (const [handle, el] of controls) {
    if (!active.has(handle)) { el.remove(); controls.delete(handle); }
  }
  $('activity').textContent = frame.activity.replace(/;$|^L/g, '').split('/').pop();
  $('trace').textContent = frame.trace || 'Tracing is off. Enable tracing and restart the APK.';
  $('count').textContent = frame.instructions;
  keyTarget = frame.keyTarget;
  screen.dataset.frame = ++seq;
  if (!pending) $('stage').setAttribute('aria-busy', 'false');
  if (timing) {
    const current = engine;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (current !== engine) return;
      const total = performance.measure('apk-to-frame', {start: started, detail: timing}).duration;
      $('time').textContent = total.toFixed(1) + ' ms';
    }));
  }
}

function open(file) {
  if (!file) return;
  sampleRequest = null;
  // Complete onPause/onStop/onDestroy and commit the outgoing app's writes before reopening.
  if (engine && seq) {
    const closing = Boolean(nextFile);
    nextFile = file;
    if (!closing) send('shutdown');
    return;
  }
  start(file);
}

function start(file) {
  stop('Opening ' + file.name + '…');
  started = performance.now();
  apk = file;
  $('stage').setAttribute('aria-busy', 'true');
  const current = engine = new Worker('worker.mjs', {type: 'module'});
  current.onerror = () => { if (engine === current) stop('Cannot start the WebAssembly worker.', true); };
  current.onmessage = event => { if (engine === current) show(event.data); };
  pending = 1;
  arm();
  current.postMessage({op: 'open', file, width, height, trace: $('tracing').checked, persist: $('persist').checked});
}

function guestPoint(event) {
  const box = (dialog.hidden ? screen : dialog).getBoundingClientRect();
  const scale = width / screen.getBoundingClientRect().width;
  return {x: (event.clientX - box.left) * scale, y: (event.clientY - box.top) * scale};
}

function scrollPoint(event) {
  const p = guestPoint(event);
  return scrollAreas.some(({bounds: r}) => p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height) ? p : null;
}

screen.addEventListener('wheel', event => {
  if (event.ctrlKey || event.target.matches('.scroll-text')) return;
  const point = scrollPoint(event);
  if (!point) return;
  event.preventDefault();
  const unit = event.deltaMode === 1 ? 36 : event.deltaMode === 2 ? height : 1;
  send('wheel', 0, [point.x, point.y, event.deltaX * unit, event.deltaY * unit].join(','));
}, {passive: false});

let pointer = null;
for (const [type, action] of [['pointerdown', 0], ['pointerup', 1], ['pointermove', 2], ['pointercancel', 3]]) {
  screen.addEventListener(type, event => {
    if (!event.isPrimary || event.target === shade) return;
    if (!screen.classList.contains('touch')) {
      if (!scrollAreas.length || event.pointerType !== 'touch') return;
      if (action === 0 && !event.target.matches('input, textarea, select, .scroll-text')) {
        const p = scrollPoint(event);
        drag = p && {id: event.pointerId, start: p, last: p};
      } else if (drag?.id === event.pointerId) {
        if (action !== 2) { drag = null; return; }
        const {x,y} = guestPoint(event);
        if (!drag.moved && Math.hypot(x-drag.start.x,y-drag.start.y) < 7) return;
        if (!drag.moved) screen.setPointerCapture(event.pointerId);
        drag.moved = true;
        send('wheel', 0, [drag.start.x,drag.start.y,drag.last.x-x,drag.last.y-y].join(','));
        drag.last = {x,y};
      }
      return;
    }
    if (action === 0) {
      if (event.button !== 0 || event.target.matches('input, textarea, select')) return;
      pointer = event.pointerId;
      screen.setPointerCapture(pointer);
    }
    if (pointer !== event.pointerId) return;
    event.preventDefault();
    const {x,y} = guestPoint(event);
    send('touch', action, x + ',' + y);
    if (action === 1 || action === 3) pointer = null;
  });
}
screen.ondragstart = () => false;

$('options').ontoggle = () => {
  if (!$('options').open) return;
  $('choices').textContent = 'Loading…';
  send('menu');
};
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#options')) $('options').open = false;
});
$('open').onclick = () => $('apk').click();
$('apk').onchange = e => { open(e.target.files[0]); e.target.value = ''; };
$('sample').onclick = async () => {
  $('status').classList.remove('error');
  $('status').textContent = 'Loading Counter…';
  const request = sampleRequest = fetch('counter.apk');
  try {
    const response = await request;
    if (!response.ok) throw Error();
    const file = new File([await response.blob()], 'counter.apk');
    if (sampleRequest === request) open(file);
  } catch {
    if (sampleRequest !== request) return;
    $('status').classList.add('error');
    $('status').textContent = 'Could not load the sample. Choose a local APK.';
  }
};
$('select').onclick = () => $('folder').click();
$('folder').onchange = e => {
  const files = Array.from(e.target.files);
  e.target.value = '';
  if (files.length && !$('picker').hidden) send('--documents', 1, files);
};
$('cancel').onclick = () => send('--cancel-documents');
$('back').onclick = () => send($('picker').hidden ? '--back' : '--cancel-documents');
$('restart').onclick = () => open(apk);
document.ondragover = event => { event.preventDefault(); $('stage').classList.add('over'); };
document.ondragleave = () => $('stage').classList.remove('over');
document.ondrop = event => {
  event.preventDefault();
  $('stage').classList.remove('over');
  open(event.dataTransfer.files[0]);
};
document.onkeydown = event => {
  if (!engine || !seq || event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
  if ($('options').open) {
    if (event.key === 'Escape') { event.preventDefault(); $('options').open = false; }
    return;
  }
  if (event.key === 'Escape') { event.preventDefault(); return $('back').click(); }
  if (!$('picker').hidden) return;
  if (event.target.matches('select, summary, input[type=range]') || event.target.closest('button:not(#screen button)')) return;
  const editor = event.target.matches('input, textarea');
  // Let the browser handle IME composition and text edits in the focused field.
  if (editor && (!screen.contains(event.target) || (!event.target.readOnly && event.key !== 'Enter'))) return;
  if (scrollAreas.length && ['PageDown', 'PageUp'].includes(event.key)) {
    const {bounds: r, axis} = scrollAreas[0];
    const distance = (event.key === 'PageDown' ? 1 : -1) * (axis === 1 ? r.width : r.height) * 0.9;
    event.preventDefault();
    return send('wheel', 0, [r.x+r.width/2,r.y+r.height/2,axis === 1 ? distance : 0,axis === 2 ? distance : 0].join(','));
  }
  const key = ({Enter: '\r', Backspace: '\b'})[event.key] || event.key;
  if (keyTarget && key.length === 1 && !event.isComposing) {
    event.preventDefault();
    held.set(event.code, {target: keyTarget, key});
    return send('key-down', keyTarget, key);
  }
  if (editor) return;
  const label = ({Enter: '=', '*': 'x'})[event.key] || event.key;
  const button = [...(dialog.hidden ? main : dialog).querySelectorAll('button:enabled')].find(el => el.textContent === label);
  if (button) { event.preventDefault(); button.click(); }
};

document.onkeyup = event => {
  const active = held.get(event.code);
  held.delete(event.code);
  if (active && active.target === keyTarget) send('key-up', active.target, active.key);
};
window.addEventListener('blur', () => held.clear());

// The project page embeds the same player with the first-party sample.
if (location.search === '?sample') {
  document.body.classList.add('sample');
  $('name').textContent = 'Counter';
  $('sample').click();
}
