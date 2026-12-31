// The same session ABI is used by AppKit. No Android types cross into the host.
const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', {fatal: true});

export async function instantiate(module, io = () => -1) {
  function droidless_io(root, op, name, n, data, size, output, capacity) {
    if (root !== 1) return -1;
    const bytes = (p, len) => new Uint8Array(instance.exports.memory.buffer, p >>> 0, len >>> 0);
    return io(op, decoder.decode(bytes(name, n)), bytes(data, size), bytes(output, capacity));
  }
  const instance = await WebAssembly.instantiate(module, {env: {droidless_io}});
  return runtime(instance);
}

function runtime(instance) {
  const api = instance.exports;
  api.__wasm_call_ctors?.();
  let handle = 0n;

  function buffer(data, use) {
    if (!data.byteLength) return use(0, 0);
    const ptr = api.blood_alloc(data.byteLength, 16) >>> 0;
    if (!ptr) throw Error('WebAssembly buffer allocation failed.');
    new Uint8Array(api.memory.buffer, ptr, data.byteLength).set(data);
    const result = use(ptr, data.byteLength);
    api.blood_free(ptr, data.byteLength);
    return result;
  }

  function read(length) {
    if (!length || length > 128 * 1024 * 1024) throw Error('Invalid runtime response length.');
    const ptr = api.blood_alloc(length, 16) >>> 0;
    if (!ptr || api.droidless_read(handle, ptr, length) !== length) throw Error('Cannot read the runtime response.');
    const text = decoder.decode(new Uint8Array(api.memory.buffer, ptr, length));
    api.blood_free(ptr, length);
    const result = JSON.parse(text);
    if (result.error) throw Error(result.error);
    return result;
  }

  function close() {
    if (handle) api.droidless_close(handle);
    handle = 0n;
  }

  function transfer(copy, id, type, limit) {
    const length = copy(handle, BigInt(id), 0, 0);
    if (!length || length > limit) throw Error('Invalid media size.');
    const ptr = api.blood_alloc(length, 16) >>> 0;
    if (!ptr) throw Error('Cannot allocate media buffer.');
    try {
      if (copy(handle, BigInt(id), ptr, length) !== length) throw Error('Cannot copy guest media.');
      const bytes = new Uint8Array(api.memory.buffer, ptr, length);
      // Only SVG images serialized by Blood start with '<'. Raw images are limited to PNG, JPEG and WebP.
      return new Blob([bytes], {type: type || (bytes[0] === 60 ? 'image/svg+xml' : '')});
    } finally {
      api.blood_free(ptr, length);
    }
  }

  return {
    close,
    image(id) { return transfer(api.droidless_image, id, '', 16 * 1024 * 1024); },
    effect(id) { return transfer(api.droidless_effect, id, 'audio/mpeg', 128 * 1024); },
    clock(elapsed, focused = false) {
      if (!api.droidless_time(handle, BigInt(Math.floor(elapsed)), focused)) throw Error('Clock update failed.');
    },
    open(bytes, width, height, trace = false) {
      close();
      handle = buffer(bytes, (ptr, n) => api.droidless_open(ptr, n, width, height, +trace));
      if (!handle) throw Error('Cannot start a Blood session.');
      return read(api.droidless_read(handle, 0, 0));
    },
    event(op, id = 0, text = '') {
      const length = buffer(encoder.encode(op), (p, n) => buffer(encoder.encode(text),
        (q, m) => api.droidless_event(handle, p, n, BigInt(id), q, m)));
      return read(length);
    },
  };
}
