import {instantiate} from './runtime.mjs';
import {storage} from './storage.mjs';

let engine, origin, store, folder;
function io(op, name, data, out) {
  if (op === 6) {
    if (!folder || folder.size > 256) return -1;
    const bytes = new TextEncoder().encode(JSON.stringify([...folder.keys()].sort()));
    if (out.byteLength === bytes.byteLength) out.set(bytes);
    return bytes.byteLength;
  }
  if (op === 7) {
    const file = folder?.get(name);
    if (!file || file.size > 0x7fffffff) return -1;
    if (out.byteLength && out.byteLength === file.size) {
      const bytes = new Uint8Array(new FileReaderSync().readAsArrayBuffer(file));
      if (bytes.length !== file.size) return -1;
      out.set(bytes);
    }
    return file.size;
  }
  return store?.io(op, name, data, out) ?? -1;
}

function select(files) {
  folder = new Map();
  try {
    for (const file of files) {
      if (file.webkitRelativePath.split('/').length !== 2 || file.name.startsWith('.')) continue;
      if (folder.has(file.name) || folder.size >= 256) throw Error('Choose a folder with up to 256 unique files.');
      folder.set(file.name, file);
    }
    return engine.event('--documents', 1);
  } finally { folder = undefined; }
}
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
  engine = await instantiate(module, io);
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
    if (op !== 'open') engine.clock(now() - origin, data.focused);
    const result = op === 'open' ? await open(data) : {frame: op === '--documents' ? select(text) : engine.event(op, id, text)};
    const current = new Set();
    result.images = [];
    result.effects = (result.frame.effects || []).map(id => [id, engine.effect(id)]);
    collectImages(result.frame.underlay, current, result.images);
    collectImages(result.frame.tree, current, result.images);
    bitmaps = current;
    result.activeImages = [...current];
    await store?.flush();
    postMessage({...result, op});
  } catch (e) {
    postMessage({error: e.message});
  }
};
