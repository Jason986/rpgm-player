// Storage shared by the library page, the import worker and the service worker.
// Everything lives in IndexedDB on the phone. Nothing is uploaded anywhere.
(function (g) {
  'use strict';
  const NAME = 'rpgm-player', VERSION = 1;
  let opening = null;

  function open() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      const rq = indexedDB.open(NAME, VERSION);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        db.createObjectStore('games', { keyPath: 'id' });
        db.createObjectStore('lists');   // game id -> [[path, size], ...]
        db.createObjectStore('files');   // [game id, key] -> {p, d}
        db.createObjectStore('edits');   // same key as files; wins over the original
        db.createObjectStore('saves');   // [game id, save name] -> {v, t}
        db.createObjectStore('kv');
      };
      rq.onsuccess = () => {
        const db = rq.result;
        db.onclose = db.onversionchange = () => { try { db.close(); } catch (e) {} opening = null; };
        resolve(db);
      };
      rq.onerror = () => { opening = null; reject(rq.error); };
    });
    return opening;
  }

  // iOS drops IndexedDB connections when an app is suspended, so retry once on a fresh one.
  async function tx(stores, mode, fn) {
    for (let attempt = 0; ; attempt++) {
      try {
        const db = await open();
        return await new Promise((resolve, reject) => {
          const t = db.transaction(stores, mode);
          let out;
          t.oncomplete = () => resolve(out && 'result' in out ? out.result : out);
          t.onabort = t.onerror = () => reject(t.error || new Error('Storage error'));
          out = fn(t);
        });
      } catch (e) {
        const dropped = e && (e.name === 'InvalidStateError' || /connection|closing/i.test(e.message || ''));
        if (attempt || !dropped) throw e;
        opening = null;
      }
    }
  }

  const range = id => IDBKeyRange.bound([id, ''], [id, '\uffff']);
  const key = path => path.replace(/\\/g, '/').replace(/^\.?\/+/, '').replace(/\/{2,}/g, '/').normalize('NFC').toLowerCase();

  // XP/VX/VX Ace games also have a packed copy in file storage (see engine/mkxp/pack-worker.js).
  async function dropPack(id) {
    const root = await navigator.storage.getDirectory(), walk = async p => { let d = root; for (const n of p) d = await d.getDirectoryHandle(n); return d; };
    const stamp = await g.RPDB.get('kv', 'pack:' + id);
    if (stamp) for (const p of [['games'], ['system', 'mkxp-z', 'RTP']]) await walk(p).then(d => d.removeEntry(stamp.name)).catch(() => {});
    await walk(['saves', 'mkxp-z', 'Saves']).then(d => d.removeEntry(id + '-', { recursive: true })).catch(() => {});
    for (const k of ['pack:', 'sync:', 'over:']) await g.RPDB.del('kv', k + id);
  }

  // Clears what an import left behind when the phone closed the app halfway through.
  async function tidy() {
    const id = await g.RPDB.get('kv', 'importing');
    if (!id) return;
    const game = await g.RPDB.get('games', id);
    if (!game || game.broken) await g.RPDB.removeGame(id, !!game, game);
    await g.RPDB.del('kv', 'importing');
  }

  g.RPDB = {
    tidy: () => navigator.locks ? navigator.locks.request('rp-import', { ifAvailable: true }, l => l ? tidy() : null) : Promise.resolve(),
    key, open,
    get: (store, k) => tx([store], 'readonly', t => t.objectStore(store).get(k)),
    put: (store, v, k) => tx([store], 'readwrite', t => { k === undefined ? t.objectStore(store).put(v) : t.objectStore(store).put(v, k); }),
    del: (store, k) => tx([store], 'readwrite', t => { t.objectStore(store).delete(k); }),
    games: () => tx(['games'], 'readonly', t => t.objectStore('games').getAll()),
    // The edited copy if there is one, else the original.
    async file(id, path) {
      const k = [id, key(path)];
      return (await this.get('edits', k)) || (await this.get('files', k));
    },
    original(id, path) { return this.get('files', [id, key(path)]); },
    putFiles: (id, items) => tx(['files'], 'readwrite', t => {
      const s = t.objectStore('files');
      for (const f of items) s.put({ p: f.p, d: f.d }, [id, key(f.p)]);
    }),
    editKeys: id => tx(['edits'], 'readonly', t => t.objectStore('edits').getAllKeys(range(id))).then(l => l.map(k => k[1])),
    async saves(id) {
      const out = {};
      const db = await open();
      await new Promise((res, rej) => {
        const rq = db.transaction('saves').objectStore('saves').openCursor(range(id));
        rq.onsuccess = () => { const c = rq.result; if (!c) return res(); out[c.key[1]] = c.value; c.continue(); };
        rq.onerror = () => rej(rq.error);
      });
      return out;
    },
    putSave: (id, name, v) => tx(['saves'], 'readwrite', t => { t.objectStore('saves').put({ v, t: Date.now() }, [id, name]); }),
    delSave: (id, name) => tx(['saves'], 'readwrite', t => { t.objectStore('saves').delete([id, name]); }),
    async patchGame(id, patch) {
      const game = await this.get('games', id);
      if (!game) return null;
      Object.assign(game, patch);
      await this.put('games', game);
      return game;
    },
    async dropFiles(id, paths) {
      for (let i = 0; i < paths.length; i += 400) await tx(['files'], 'readwrite', t => { for (const p of paths.slice(i, i + 400)) t.objectStore('files').delete([id, key(p)]); });
    },
    // Remove files in slices: one huge delete can time out on a phone.
    // With `stub`, the game keeps its place in the library (and its saves) without any files.
    async removeGame(id, keepSaves, stub) {
      if (stub) await this.put('games', stub);
      for (const store of ['files', 'edits']) {
        const keys = await tx([store], 'readonly', t => t.objectStore(store).getAllKeys(range(id)));
        for (let i = 0; i < keys.length; i += 400) {
          await tx([store], 'readwrite', t => { for (const k of keys.slice(i, i + 400)) t.objectStore(store).delete(k); });
        }
      }
      await tx(['games', 'lists', 'saves'], 'readwrite', t => {
        if (!stub) t.objectStore('games').delete(id);
        t.objectStore('lists').delete(id);
        if (!keepSaves) t.objectStore('saves').delete(range(id));
      });
      await dropPack(id).catch(() => {});
    }
  };
})(self);
