import {runtime} from './runtime.mjs';

let engine, origin;
const now = () => performance.now();

async function open({file, width, height, trace}) {
  if (!file || file.size > 256 * 1024 * 1024) throw Error('Choose an APK up to 256 MiB.');
  const t = now();
  const response = await fetch('droidless.wasm');
  if (!response.ok) throw Error('Unable to fetch droidless.wasm (' + response.status + ').');
  const bytes = await response.arrayBuffer();
  const fetched = now();
  const module = await WebAssembly.compile(bytes);
  const compiled = now();
  engine = runtime(await WebAssembly.instantiate(module));
  const ready = now();
  const apk = new Uint8Array(await file.arrayBuffer());
  const read = now();
  const manifest = engine.open(apk, width, height, trace);
  const parsed = now();
  const frame = engine.event('start', Date.now());
  origin = now();
  const timing = {bytes: bytes.byteLength, fetch: fetched - t, compile: compiled - fetched,
    instantiate: ready - compiled, read: read - ready, parse: parsed - read, launch: now() - parsed};
  return {frame, manifest, timing};
}

self.onmessage = async ({data}) => {
  try {
    const {op, id, text} = data;
    if (op !== 'open') engine.clock(now() - origin);
    postMessage(op === 'open' ? await open(data) : {frame: engine.event(op, id, text)});
  } catch (e) {
    postMessage({error: e.message});
  }
};
