// The worker loads only the selected app's records. Copy changed bytes into
// one IndexedDB transaction before acknowledging each frame to the page.
export async function storage(packageName) {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('droidless', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('files');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => resolve(open.result);
  });
  const files = new Map(), changed = new Set();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('files');
    const req = tx.objectStore('files').openCursor(IDBKeyRange.bound([packageName], [packageName, []]));
    let total = 0;
    req.onsuccess = () => {
      const row = req.result;
      if (!row) return;
      const bytes = row.value;
      if (!(bytes instanceof Uint8Array) || (total += bytes.length) > 64 * 1024 * 1024) return tx.abort();
      files.set(row.key[1], bytes);
      row.continue();
    };
    tx.oncomplete = resolve;
    tx.onabort = () => reject(Error('Cannot open this app’s stored data. Check the 64 MiB limit.'));
  });
  return {
    io(op, path, input, out) {
      if (!path || path.startsWith('.') || path.split('/').some(s => !s || s === '..' || s === '.')) return -1;
      if (op === 8) {
        if (!path.includes('/')) return -1;
        const prefix = path + '/';
        for (const key of files.keys()) if (key !== prefix && key.startsWith(prefix)) return -1;
        const key = files.has(path) ? path : prefix;
        if (!files.delete(key)) return -1;
        changed.add(key);
        return 0;
      }
      if (op === 3) {
        let parent = '';
        for (const piece of path.split('/')) {
          if (files.has(parent + piece)) return -1;
          parent += piece + '/';
          if (!files.has(parent)) {
            files.set(parent, new Uint8Array());
            changed.add(parent);
          }
        }
        return 0;
      }
      if (op === 4 || op === 5) {
        if (files.has(path)) return op === 4 ? 1 : -1;
        const prefix = path + '/';
        const names = new Set();
        for (const key of files.keys()) if (key.startsWith(prefix) && key !== prefix) {
          names.add(key.slice(prefix.length).split('/')[0]);
        }
        if (!names.size && !files.has(prefix)) return op === 4 ? 0 : -1;
        if (op === 4) return 2;
        const list = new TextEncoder().encode(JSON.stringify([...names].sort()));
        if (list.length === out.length) out.set(list);
        return list.length;
      }
      if (op === 1) {
        const value = files.get(path);
        if (!value) return -2;
        if (value.length === out.length) out.set(value);
        return value.length;
      }
      if (op === 2) {
        let size = input.length;
        for (const [k,v] of files) if (k !== path) size += v.length;
        if (size > 64 * 1024 * 1024) return -1;
        files.set(path, input.slice());
        changed.add(path);
        return 0;
      }
      return -1;
    },
    async flush() {
      if (!changed.size) return;
      await new Promise((resolve, reject) => {
        const tx = db.transaction('files', 'readwrite');
        const store = tx.objectStore('files');
        for (const name of changed) {
          if (files.has(name)) store.put(files.get(name), [packageName, name]);
          else store.delete([packageName, name]);
        }
        tx.oncomplete = resolve;
        tx.onabort = () => reject(Error('Could not save this app’s local data. Check site storage permissions and free space.'));
      });
      changed.clear();
    }
  };
}
