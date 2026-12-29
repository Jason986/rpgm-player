// Prepares an XP/VX/VX Ace game for the engine and keeps its saves in our database.
//
// The engine reads one uncompressed .mkxpz (a plain zip) straight from the phone's file
// storage, so a game never has to fit in memory. The save folder sits on top of the game
// folder inside the engine, which is also how edited data files get in without repacking.
importScripts('../../js/db.js', '../../js/zip.js');

const SAVES = id => `saves/mkxp-z/Saves/${id}-`;            // the engine adds the dash
const SCRIPTS = 'system/mkxp-z/Scripts/Preload', RTP = 'system/mkxp-z/RTP', FONTS = 'system/mkxp-z/Fonts';
const say = m => postMessage(m);

async function folder(path) {
  let d = await navigator.storage.getDirectory();
  for (const p of path.split('/')) if (p) d = await d.getDirectoryHandle(p, { create: true });
  return d;
}
async function place(path) {
  const cut = path.lastIndexOf('/');
  return [await folder(path.slice(0, cut)), path.slice(cut + 1)];
}
async function writeFile(path, bytes) {
  const [d, name] = await place(path), h = await (await d.getFileHandle(name, { create: true })).createSyncAccessHandle();
  try { h.truncate(0); h.write(bytes, { at: 0 }); h.flush(); } finally { h.close(); }
}
async function sizeOf(path) {
  const [d, name] = await place(path);
  try { return (await (await d.getFileHandle(name)).getFile()).size; } catch (e) { return -1; }
}
async function walk(d, at = '') {
  const out = [];
  for await (const [name, h] of d.entries()) {
    if (h.kind === 'directory') out.push(...await walk(h, at + name + '/'));
    else out.push({ path: at + name, dir: d, name, file: await h.getFile() });
  }
  return out;
}

const latin = b => new TextDecoder('latin1').decode(b), bytes = s => Uint8Array.from(s, c => c.charCodeAt(0));
const EXT = { xp: 'rxdata', vx: 'rvdata', ace: 'rvdata2' }, KIT = { xp: 'Standard', vx: 'RPGVX', ace: 'RPGVXAce' };

// Which engine a shared graphics pack belongs to.
function kitOf(list) {
  const has = re => list.some(f => re.test(f[0]));
  return has(/^graphics\/autotiles\//i) ? 'xp' : has(/^graphics\/titles1\//i) ? 'ace' : has(/^graphics\/system\//i) ? 'vx' : null;
}

// Editable text and data stays in the database. Pictures and sound only live in the pack.
const STAYS = /\.(rxdata|rvdata2?|ini|txt|json|csv|rb|xml)$/i;

// Packs a game (or shared files) and returns the file name. When only our own settings changed,
// for example after an app update, the pictures and sound are copied over from the previous pack.
async function pack(id, where, fixedName, extra) {
  const list = await RPDB.get('lists', id), stamp = await RPDB.get('kv', 'pack:' + id);
  const sig = extra.reduce((n, e) => (n * 31 + RPZip.crc32(e[1])) >>> 0, 7).toString(36), name = fixedName || `${id}.${sig}.mkxpz`;
  const whole = stamp && await sizeOf(`${where}/${stamp.name}`) === stamp.size;
  if (whole && stamp.sig === sig) return name;
  const d = await folder(where), before = new Map();
  let oldFile = null;
  if (whole && stamp.name !== name) { oldFile = await (await d.getFileHandle(stamp.name)).getFile(); for (const z of await RPZip.list(oldFile)) before.set(RPDB.key(z.path), z); }
  const get = async p => { const f = await RPDB.original(id, p); if (f) return f.d; const z = before.get(RPDB.key(p)); return z ? RPZip.read(oldFile, z) : null; };

  const total = list.reduce((n, f) => n + f[1], 0) || 1, h = await (await d.getFileHandle(name, { create: true })).createSyncAccessHandle();
  let at = 0, done = 0, shown = 0;
  try {
    h.truncate(0);
    const zip = RPZip.writer(b => {
      for (let o = 0; o < b.length;) { const n = h.write(o ? b.subarray(o) : b, { at }); if (!n) throw new Error('Your phone is out of storage space.'); o += n; at += n; }
    });
    for (const [p, data] of extra) await zip.add(p, data);
    const skip = new Set(extra.map(e => e[0].toLowerCase()));
    const files = list.filter(f => !skip.has(f[0].toLowerCase())), ahead = [];
    for (let i = 0; i < files.length; i++) {
      while (ahead.length < 6 && i + ahead.length < files.length) ahead.push(get(files[i + ahead.length][0]));
      const f = await ahead.shift();
      if (!f) throw new Error('Part of this game is missing. In the library, open Options, choose \u201cUpdate this game\u201d and import it again.');
      await zip.add(files[i][0], new Uint8Array(f));
      done += files[i][1];
      if (done - shown > total / 100) { shown = done; say({ type: 'progress', value: done / total }); }
    }
    await zip.end(); h.flush();
  } catch (e) { h.close(); await d.removeEntry(name).catch(() => {}); throw /quota/i.test(e.name + e.message) ? new Error('Your phone is out of storage space.') : e; }
  h.close();
  await RPDB.put('kv', { name, sig, size: at }, 'pack:' + id);
  if (oldFile) await d.removeEntry(stamp.name).catch(() => {});
  await RPDB.dropFiles(id, list.map(f => f[0]).filter(p => !STAYS.test(p)));
  return name;
}

// The engine's own fallback font has no Japanese, Chinese or Korean. We add one that does, and
// use it for the Windows fonts these games ask for unless the game brings its own.
const FONT = 'WenQuanYi Micro Hei', FONT_FILE = 'wqymicrohei.ttf';
function fontSubs(game, list, ini, wants) {
  const own = list.map(f => f[0].toLowerCase()).filter(p => p.startsWith('fonts/')).join(' ');
  const names = ['ms pgothic', 'ms gothic', 'ms ui gothic', 'ms pmincho', 'ms mincho', '\uff2d\uff33 \uff30\u30b4\u30b7\u30c3\u30af', '\uff2d\uff33 \u30b4\u30b7\u30c3\u30af', '\uff2d\uff33 \uff30\u660e\u671d', '\uff2d\uff33 \u660e\u671d',
    'meiryo', 'meiryo ui', '\u30e1\u30a4\u30ea\u30aa', 'yu gothic', 'simhei', 'simsun', 'nsimsun', 'kaiti', 'kaiti_gb2312', 'fangsong', 'microsoft yahei', '\u9ed1\u4f53', '\u5b8b\u4f53', '\u65b0\u5b8b\u4f53', '\u6977\u4f53', '\u5fae\u8f6f\u96c5\u9ed1', 'pmingliu', 'mingliu', 'microsoft jhenghei', 'gulim', 'dotum', 'malgun gothic'];
  if (!/vl.?p?gothic/.test(own) && !(wants && game.engine === 'ace')) names.push('vl gothic', 'vl pgothic');
  if (!/ume/.test(own) && !(wants && game.engine === 'vx')) names.push('umeplus gothic', 'umeplus p gothic');
  // Games made with the Japanese version, or titled in another script, also mean a CJK font when they say Arial.
  if (/^\s*library\s*=.*rgss\d+j/im.test(ini) || /[^\x00-\x7f]{2}/.test(game.title)) names.push('arial');
  return names.map(n => `${n}>${FONT}`);
}

// mkxp.json allows comments, which JSON.parse does not.
function loose(text) {
  try { return JSON.parse(text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[^]*?\*\//g, (m, s) => s || '').replace(/,(\s*[}\]])/g, '$1')); } catch (e) { return null; }
}

async function prepare(id) {
  const game = await RPDB.get('games', id), list = await RPDB.get('lists', id);
  const top = list.map(f => f[0]).filter(p => !p.includes('/'));

  // Shared graphics and sound, if this game asks for them.
  let iniName = top.find(p => /^game\.ini$/i.test(p)), ini = '';
  for (const p of iniName ? [iniName] : top.filter(p => /\.ini$/i.test(p))) {
    const t = latin(new Uint8Array((await RPDB.file(id, p)).d));
    if (iniName || /^\s*scripts\s*=/im.test(t)) { ini = t; break; }
  }
  const wants = [...ini.matchAll(/^[ \t]*RTP\d?[ \t]*=[ \t]*([^\r\n]*?)[ \t]*$/gim)].map(m => m[1]).filter(Boolean);
  let kit = null;
  if (wants.length) for (const g of await RPDB.games()) if (g.engine === 'rtp' && kitOf(await RPDB.get('lists', g.id) || []) === game.engine) kit = g;
  if (kit) { say({ type: 'step', text: 'Preparing shared graphics and sound (first time only)' }); await pack(kit.id, RTP, KIT[game.engine] + '.mkxpz', []); }

  const theirs = top.find(p => /^mkxp\.json$/i.test(p)), old = theirs ? loose(new TextDecoder().decode((await RPDB.file(id, theirs)).d)) : null;
  const conf = Object.assign({ syntaxTransform: old ? 0 : 2 }, old, { windowTitle: id, execName: 'Game', rgssVersion: { xp: 1, vx: 2, ace: 3 }[game.engine] });
  conf.fontSub = [...(Array.isArray(conf.fontSub) ? conf.fontSub : []), ...fontSubs(game, list, ini, wants.length)];
  const body = ini.replace(/^[ \t]*(RTP\d?|Title)[ \t]*=[^\r\n]*(\r?\n|$)/gim, '');
  const scripts = /^\s*scripts\s*=/im.test(ini) ? '' : `Scripts=Data\\Scripts.${EXT[game.engine]}\r\n`;
  // Always ask for the pack by its usual name. Without it the engine says what is missing.
  const head = `[Game]\r\nTitle=${id}\r\n${scripts}${wants.length ? `RTP=${KIT[game.engine]}\r\n` : ''}`;
  const newIni = /^\s*\[game\]/im.test(body) ? body.replace(/^\s*\[game\][^\r\n]*(\r?\n|$)/im, head) : head + body;
  say({ type: 'step', text: 'Preparing the game (first time only)' });
  const file = await pack(id, 'games', null, [['Game.ini', bytes(newIni)], ['mkxp.json', new TextEncoder().encode(JSON.stringify(conf))]]);

  say({ type: 'step', text: 'Loading' });
  await writeFile(`${SCRIPTS}/rp_cheats.rb`, new Uint8Array(await (await fetch('cheats.rb')).arrayBuffer()));
  if (await sizeOf(`${FONTS}/${FONT_FILE}`) < 1e6) await writeFile(`${FONTS}/${FONT_FILE}`, new Uint8Array(await (await fetch(FONT_FILE)).arrayBuffer()));
  await folder('states'); await folder(RTP);
  await saves(id, true);
  return { file, wants: wants.length ? KIT[game.engine] : null, kit: !!kit };
}

// Whichever copy of a save is newer wins. Edited data files travel through the same folder.
const seen = new Map();
async function saves(id, starting) {
  const dir = await folder(SAVES(id)), here = await walk(dir), edits = new Set(await RPDB.editKeys(id));
  const isEdit = p => edits.has(RPDB.key(p)), ours = starting ? await RPDB.saves(id) : null, last = (await RPDB.get('kv', 'sync:' + id)) || 0;
  let changed = 0;
  for (const f of here) {
    const mark = f.file.lastModified + ':' + f.file.size;
    if (isEdit(f.path) || (await RPDB.get('kv', 'over:' + id) || []).includes(RPDB.key(f.path))) { if (starting) await f.dir.removeEntry(f.name).catch(() => {}); continue; }
    if (starting) {
      const mine = ours[f.path];
      if (mine ? mine.t >= f.file.lastModified : f.file.lastModified <= last) { if (!mine) await f.dir.removeEntry(f.name).catch(() => {}); continue; }
    } else if (seen.get(f.path) === mark) continue;
    if (!f.file.size) continue;                                     // still being written
    await RPDB.putSave(id, f.path, await f.file.arrayBuffer()); seen.set(f.path, mark); changed++;
    if (ours) delete ours[f.path];
  }
  if (starting) {
    for (const p in ours) await writeFile(`${SAVES(id)}/${p}`, new Uint8Array(ours[p].v));
    const over = [];
    for (const k of edits) { const f = await RPDB.get('edits', [id, k]); await writeFile(`${SAVES(id)}/${f.p}`, new Uint8Array(f.d)); over.push(k); }
    await RPDB.put('kv', over, 'over:' + id);
    for (const f of await walk(dir)) seen.set(f.path, f.file.lastModified + ':' + f.file.size);
  }
  if (starting || changed) await RPDB.put('kv', Date.now(), 'sync:' + id);
  return changed;
}

let queue = Promise.resolve();
onmessage = e => { queue = queue.then(async () => {
  const { cmd, id } = e.data;
  try {
    if (cmd === 'prepare') say({ type: 'ready', ...await prepare(id) });
    if (cmd === 'pull') { const n = await saves(id, false); if (n || e.data.final) say({ type: 'saved', n, final: e.data.final }); }
  } catch (err) { console.error(err); say({ type: 'error', cmd, message: err.message || String(err) }); }
}); };
