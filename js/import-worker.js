// Unpacks a downloaded game into on-phone storage. Runs as a module worker so the page stays responsive.
import './db.js';
import './zip.js';
import './detect.js';
import './rgssad.js';

const MB = 1048576;
const say = (type, extra) => postMessage({ type, ...extra });
const text = b => new TextDecoder().decode(b);
const guess = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('shift_jis').decode(b); } };

class Friendly extends Error {}

const label = files => (files[0].webkitRelativePath || files[0].name).split('/')[0].replace(/\.(zip|7z|rar)$/i, '');

async function openSource(files) {
  if (files.length > 1 || files[0].webkitRelativePath) {
    return {
      paths: files.map(f => f.webkitRelativePath || f.name),
      sizes: files.map(f => f.size),
      async each(want, fn) { for (let i = 0; i < files.length; i++) if (want(i)) await fn(i, await files[i].arrayBuffer()); }
    };
  }
  const file = files[0], head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const magic = String.fromCharCode(...head);
  if (magic.startsWith('PK')) {
    const list = await RPZip.list(file);
    return {
      paths: list.map(e => e.path), sizes: list.map(e => e.size),
      async each(want, fn) {
        // A few entries are inflated ahead of time, but stored in order.
        const queue = []; let pending = 0;
        const step = async () => { const [j, p] = queue.shift(); await fn(j, await p); pending -= list[j].size; };
        for (let i = 0; i < list.length; i++) {
          if (!want(i)) continue;
          const job = RPZip.read(file, list[i]); job.catch(() => {});
          queue.push([i, job]); pending += list[i].size;
          while (queue.length >= 6 || (queue.length && pending > 32 * MB)) await step();
        }
        while (queue.length) await step();
      }
    };
  }
  if (magic.startsWith('Rar!') || magic.startsWith('7z\xBC\xAF')) {
    if (file.size > 900 * MB) throw new Friendly('This archive is too big to unpack on a phone. Convert it to .zip on a computer, or unpack it and import the folder.');
    say('phase', { text: 'Opening archive' });
    const { ArchiveReader, libarchiveWasm } = await import('../vendor/libarchive/index.js');
    const mod = await libarchiveWasm({ locateFile: () => new URL('../vendor/libarchive/libarchive.wasm', import.meta.url).href });
    const bytes = new Int8Array(await file.arrayBuffer());
    const pass = async fn => {
      const reader = new ArchiveReader(mod, bytes);
      try { let i = 0; for (const e of reader.entries()) { if (e.getFiletype() === 'File') await fn(i++, e); } }
      catch (e) { throw /passphrase|encrypt/i.test(e.message) ? new Friendly('This archive is password protected. Unpack it first, then import the folder.') : e; }
      finally { reader.free(); }
    };
    const paths = [], sizes = [];
    await pass((i, e) => { paths.push(e.getPathname().replace(/\\/g, '/')); sizes.push(e.getSize()); });
    return { paths, sizes, each: (want, fn) => pass(async (i, e) => { if (want(i)) { const d = e.readData(); await fn(i, d ? d.slice().buffer : new ArrayBuffer(0)); } }) };
  }
  if (magic.startsWith('MZ')) throw new Friendly('That is a Windows program. The game has to be unpacked from the .exe on a computer first.');
  throw new Friendly('I can open .zip, .7z and .rar files, or a game folder.');
}

function iniTitle(bytes, name) {
  const m = new RegExp('^\\s*' + name + '\\s*=\\s*(.+?)\\s*$', 'im').exec(guess(bytes));
  return m ? m[1].replace(/\0/g, '') : '';
}

async function thumbnail(buffer, type) {
  try {
    const bmp = await createImageBitmap(new Blob([buffer], { type }));
    const w = 480, h = Math.round(w * bmp.height / bmp.width), c = new OffscreenCanvas(w, h);
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    return await (await c.convertToBlob({ type: 'image/jpeg', quality: 0.82 })).arrayBuffer();
  } catch (e) { return null; }
}

function decryptMV(buffer, keyHex) {
  const b = new Uint8Array(buffer.slice(16)), k = (keyHex || '').match(/../g) || [];
  for (let i = 0; i < 16 && i < k.length; i++) b[i] ^= parseInt(k[i], 16);
  return b.buffer;
}

async function describe(id, engine, paths) {
  const read = async p => { const f = await RPDB.original(id, p); return f ? f.d : null; };
  const first = re => paths.filter(p => re.test(p)).sort()[0];
  const out = { title: '', cover: null };
  try {
    if (engine === 'mv' || engine === 'mz') {
      const raw = await read('data/System.json');
      const sys = raw ? JSON.parse(text(raw).replace(/^\uFEFF/, '')) : {};
      out.title = (sys.gameTitle || '').trim();
      if (!out.title) { const h = await read('index.html'); const m = h && /<title>([^<]*)</i.exec(text(h)); out.title = m ? m[1].trim() : ''; }
      const base = 'img/titles1/' + sys.title1Name;
      for (const [ext, enc] of [['.png', 0], ['.png_', 1], ['.rpgmvp', 1]]) {
        const d = sys.title1Name && await read(base + ext);
        if (d) { out.cover = await thumbnail(enc ? decryptMV(d, sys.encryptionKey) : d, 'image/png'); break; }
      }
    } else if (engine === '2k') {
      const d = await read('RPG_RT.ini'); if (d) out.title = iniTitle(d, 'GameTitle');
      const t = first(/^title\/.+\.(png|bmp)$/i); if (t) out.cover = await thumbnail(await read(t), /png$/i.test(t) ? 'image/png' : 'image/bmp');
    } else {
      const d = await read('Game.ini'); if (d) out.title = iniTitle(d, 'Title');
      const t = first(/^graphics\/titles1?\/.+\.(png|jpe?g)$/i); if (t) out.cover = await thumbnail(await read(t), /png$/i.test(t) ? 'image/png' : 'image/jpeg');
    }
  } catch (e) { console.warn('describe', e); }
  return out;
}

async function run(files0, replace) {
  say('phase', { text: 'Reading file list' });
  const src = await openSource(files0);
  const found = RPDetect.detect(src.paths);
  if (!found) throw new Friendly(RPDetect.explain(src.paths));
  const id = replace || 'g' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
  const names = src.paths.map(p => RPDetect.keep(p, found));
  const saves = src.paths.map(p => RPDetect.saveName(p, found));
  const total = src.sizes.reduce((n, s, i) => n + (names[i] ? s : 0), 0);
  say('found', { engine: found.engine, files: names.filter(Boolean).length, bytes: total });

  const est = navigator.storage && navigator.storage.estimate ? await navigator.storage.estimate() : {};
  if (est.quota && total > est.quota - (est.usage || 0)) {
    throw new Friendly(`This game needs ${Math.ceil(total / MB)} MB but only ${Math.floor((est.quota - est.usage) / MB)} MB is free for this app.`);
  }

  const list = new Map(); let batch = [], held = 0, done = 0, last = 0;
  const isArchive = p => /^[^/]+\.(rgssad|rgss2a|rgss3a)$/i.test(p);
  const flush = async () => { if (batch.length) await RPDB.putFiles(id, batch); batch = []; held = 0; };
  const store = async (p, d) => {
    list.set(RPDB.key(p), [p, d.byteLength]);
    batch.push({ p, d }); held += d.byteLength;
    if (held > 8 * MB || batch.length > 200) await flush();
  };
  const fromArchive = new Set();
  try {
    await RPDB.put('kv', id, 'importing');
    if (replace) await RPDB.removeGame(id, true, { ...self.oldGame, broken: true, files: 0, bytes: 0 });
    await src.each(i => names[i] || saves[i], async (i, d) => {
      if (saves[i]) await RPDB.putSave(id, saves[i], /^m[vz]$/.test(found.engine) ? text(d) : d.slice(0));
      const p = names[i];
      if (p) {
        if (isArchive(p)) {
          await flush();
          say('phase', { text: 'Unlocking game archive' });
          for (const f of RPArchive.read(d)) { fromArchive.add(RPDB.key(f.path)); await store(f.path, f.data.buffer); }
          say('phase', { text: 'Copying files' });
        } else if (!fromArchive.has(RPDB.key(p))) await store(p, d);
        done += src.sizes[i];
        const now = Date.now();
        if (now - last > 80) { last = now; say('progress', { value: total ? done / total : 1 }); }
      }
    });
    await flush();
    const files = [...list.values()], paths = files.map(f => f[0]);
    const about = await describe(id, found.engine, paths);
    const has = re => paths.some(p => re.test(p));
    const name = (files[0] && (found.root.replace(/\/$/, '').split('/').filter(s => !/^www$/i.test(s)).pop())) || label(files0) || 'Untitled game';
    const old = replace && self.oldGame;
    const game = {
      id, engine: found.engine, title: about.title || name, cover: about.cover,
      files: files.length, bytes: files.reduce((n, f) => n + f[1], 0), added: Date.now(), played: 0,
      audio: has(/\.(m4a|rpgmvm|m4a_)$/i) ? 'm4a' : 'ogg', opts: old ? old.opts : {}
    };
    await RPDB.put('lists', files, id);
    await RPDB.put('games', game);
    await RPDB.del('kv', 'importing');
    say('done', { game });
  } catch (e) {
    batch = [];
    await RPDB.removeGame(id, !!replace, replace ? await RPDB.get('games', id) : null).then(() => RPDB.del('kv', 'importing')).catch(() => {});
    throw e;
  }
}

onmessage = async ev => {
  try {
    const { files, replace } = ev.data;
    if (replace) self.oldGame = await RPDB.get('games', replace);
    const job = () => run(files, replace);
    await (navigator.locks ? navigator.locks.request('rp-import', job) : job());
  } catch (e) {
    console.error(e);
    const full = e && (e.name === 'QuotaExceededError' || /quota|disk|space/i.test(e.message || ''));
    say('error', { text: e instanceof Friendly ? e.message : full ? 'The phone ran out of space for this game. Free up some storage and try again.' : 'Import failed: ' + (e && e.message || e) });
  }
};
