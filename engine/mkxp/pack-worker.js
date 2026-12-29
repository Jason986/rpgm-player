// Prepares an XP/VX/VX Ace game for the engine and keeps its saves in our database.
//
// The engine reads one uncompressed .mkxpz (a plain zip) straight from the phone's file
// storage, so a game never has to fit in memory. The save folder sits on top of the game
// folder inside the engine, which is also how edited data files get in without repacking.
importScripts('../../js/db.js', '../../js/zip.js');

const SAVES = id => `saves/mkxp-z/Saves/${id}-`;            // the engine adds the dash
const SCRIPTS = 'system/mkxp-z/Scripts/Preload', RTP = 'system/mkxp-z/RTP';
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

async function pack(id, to, extra) {
  const list = await RPDB.get('lists', id), stamp = await RPDB.get('kv', 'pack:' + id), size = await sizeOf(to);
  if (stamp && stamp.v === 1 && stamp.size === size) return;
  const total = list.reduce((n, f) => n + f[1], 0) || 1;
  const [d, name] = await place(to), h = await (await d.getFileHandle(name, { create: true })).createSyncAccessHandle();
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
      while (ahead.length < 6 && i + ahead.length < files.length) ahead.push(RPDB.original(id, files[i + ahead.length][0]));
      const f = await ahead.shift();
      if (!f) throw new Error('A file is missing from this game: ' + files[i][0]);
      await zip.add(files[i][0], new Uint8Array(f.d));
      done += files[i][1];
      if (done - shown > total / 100) { shown = done; say({ type: 'progress', value: done / total }); }
    }
    await zip.end(); h.flush();
  } catch (e) { h.close(); await d.removeEntry(name).catch(() => {}); throw /quota/i.test(e.name + e.message) ? new Error('Your phone is out of storage space.') : e; }
  h.close();
  await RPDB.put('kv', { v: 1, size: at }, 'pack:' + id);
  await RPDB.dropFiles(id, list.map(f => f[0]).filter(p => !STAYS.test(p)));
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
  if (kit) { say({ type: 'step', text: 'Preparing shared graphics and sound (first time only)' }); await RPDB.put('kv', KIT[game.engine], 'kit:' + kit.id); await pack(kit.id, `${RTP}/${KIT[game.engine]}.mkxpz`, []); }

  const theirs = top.find(p => /^mkxp\.json$/i.test(p)), old = theirs ? loose(new TextDecoder().decode((await RPDB.file(id, theirs)).d)) : null;
  const conf = Object.assign({ syntaxTransform: old ? 0 : 2 }, old, { windowTitle: id, execName: 'Game', rgssVersion: { xp: 1, vx: 2, ace: 3 }[game.engine] });
  const body = ini.replace(/^[ \t]*(RTP\d?|Title)[ \t]*=[^\r\n]*(\r?\n|$)/gim, '');
  const scripts = /^\s*scripts\s*=/im.test(ini) ? '' : `Scripts=Data\\Scripts.${EXT[game.engine]}\r\n`;
  // Always ask for the pack by its usual name. Without it the engine says what is missing.
  const head = `[Game]\r\nTitle=${id}\r\n${scripts}${wants.length ? `RTP=${KIT[game.engine]}\r\n` : ''}`;
  const newIni = /^\s*\[game\]/im.test(body) ? body.replace(/^\s*\[game\][^\r\n]*(\r?\n|$)/im, head) : head + body;
  say({ type: 'step', text: 'Preparing the game (first time only)' });
  await pack(id, `games/${id}.mkxpz`, [['Game.ini', bytes(newIni)], ['mkxp.json', new TextEncoder().encode(JSON.stringify(conf))]]);

  say({ type: 'step', text: 'Loading' });
  await writeFile(`${SCRIPTS}/rp_cheats.rb`, new Uint8Array(await (await fetch('cheats.rb')).arrayBuffer()));
  await folder('states'); await folder(RTP);
  await saves(id, true);
  return { wants: wants.length ? KIT[game.engine] : null, kit: !!kit };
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
