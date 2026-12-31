// Exercise the compiled Blood module directly. Browser checks also drive DOM controls.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {instantiate} from '../web/runtime.mjs';

const read = path => readFileSync(new URL('../' + path, import.meta.url));
const module = await WebAssembly.compile(read('target/droidless.wasm'));
assert.deepEqual(WebAssembly.Module.imports(module), [{module:'env', name:'droidless_io', kind:'function'}]);
const engine = await instantiate(module);
const all = node => [node, ...node.children.flatMap(all)];
const counter = read('fixtures/generated/counter.apk');
const start = () => {
  const manifest = engine.open(counter, 390, 844, true);
  assert.equal(manifest.package, 'org.droidless.counter');
  return engine.event('start');
};

assert.throws(() => engine.open(counter.subarray(0, 100), 390, 844), /format:/);
const screen = start();
const button = all(screen.tree).find(n => n.view.text === 'Increment');
assert.throws(() => engine.effect(button.handle), /Invalid media size/);
const clicked = engine.event('click', button.handle);
assert.equal(clicked.tree.children[0].view.text, '1');
assert.match(clicked.trace, /->onClick\(Landroid\/view\/View;\)V/);
assert.throws(() => engine.event('click', 7), /inactive View/);
const down = engine.event('key-down', clicked.keyTarget, '9');
assert.equal(down.keyConsumed, true);
assert.equal(down.tree.children[0].view.text, 'key 16');
assert.equal(engine.event('key-up', down.keyTarget, '9').keyConsumed, false);
engine.event('--input', 0, 'Café');
const copied = engine.event('--click', 0, 'Copy input');
assert.equal(copied.tree.children[0].view.text, 'Café');
engine.close();
assert.equal(start().tree.children[0].view.text, screen.tree.children[0].view.text);
engine.close();
engine.open(read('fixtures/generated/intents.apk'), 390, 844, true);
engine.event('start');
engine.event('--click', 0, 'Open detail');
const end = engine.event('shutdown');
assert.equal(end.tree, null);
assert.match(end.trace, /MainActivity\$Detail;->onDestroy.*MainActivity;->onDestroy/s);
engine.close();
console.log('PASS standalone WASM, invalid APK, callback, input and isolated restart');
