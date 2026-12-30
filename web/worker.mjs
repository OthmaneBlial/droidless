import {instantiate} from './runtime.mjs';
import {storage} from './storage.mjs';

let engine, origin, store;
let bitmaps = new Set();

function collectImages(node, current, added) {
  if (!node || node.view.visible) return;
  const id = node.view.image;
  if (id && !bitmaps.has(id) && !current.has(id)) added.push([id, engine.image(id)]);
  if (id) current.add(id);
  for (const child of node.children) collectImages(child, current, added);
}
const now = () => performance.now();

async function open({file, width, height, trace, persist}) {
  if (!file || file.size > 256 * 1024 * 1024) throw Error('Choose an APK up to 256 MiB.');
  const t = now();
  const response = await fetch('droidless.wasm');
  if (!response.ok) throw Error('Unable to fetch droidless.wasm (' + response.status + ').');
  const bytes = await response.arrayBuffer();
  const fetched = now();
  const module = await WebAssembly.compile(bytes);
  const compiled = now();
  engine = await instantiate(module, (...args) => store?.io(...args) ?? -1);
  const ready = now();
  const apk = new Uint8Array(await file.arrayBuffer());
  const read = now();
  const manifest = engine.open(apk, width, height, trace);
  const parsed = now();
  if (persist) store = await storage(manifest.package);
  const loaded = now();
  const frame = engine.event('start', Date.now(), persist ? 'persistent' : '');
  origin = now();
  const timing = {bytes: bytes.byteLength, fetch: fetched - t, compile: compiled - fetched,
    instantiate: ready - compiled, read: read - ready, parse: parsed - read, storage: loaded - parsed, launch: now() - loaded};
  return {frame, manifest, timing};
}

let queue = Promise.resolve();
self.onmessage = ({data}) => {
  queue = queue.then(() => receive(data));
};

async function receive(data) {
  try {
    const {op, id, text} = data;
    if (op !== 'open') engine.clock(now() - origin);
    const result = op === 'open' ? await open(data) : {frame: engine.event(op, id, text)};
    const current = new Set();
    result.images = [];
    collectImages(result.frame.tree, current, result.images);
    bitmaps = current;
    result.activeImages = [...current];
    await store?.flush();
    postMessage(result);
  } catch (e) {
    postMessage({error: e.message});
  }
};
