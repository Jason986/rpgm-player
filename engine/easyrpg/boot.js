// Starts EasyRPG Player on a game from the library and mirrors its saves into our database.
(async function () {
  'use strict';
  const id = new URLSearchParams(location.search).get('game'), home = '../../', status = document.getElementById('status');
  const fail = m => { status.textContent = m; };
  let game;
  try { game = await RPDB.get('games', id); } catch (e) { return fail('Storage error: ' + e.message); }
  if (!game) return fail('This game is no longer in your library.');
  document.title = game.title;

  // EasyRPG keeps saves in its own IndexedDB file system. Copy ours in before it starts...
  const dir = `/easyrpg/${id}/Save`, db = await new Promise((ok, no) => {
    const rq = indexedDB.open(dir, 21);
    rq.onupgradeneeded = () => { const s = rq.result.createObjectStore('FILE_DATA'); s.createIndex('timestamp', 'timestamp', { unique: false }); };
    rq.onsuccess = () => ok(rq.result); rq.onerror = () => no(rq.error);
  });
  const ours = await RPDB.saves(id);
  await new Promise((ok, no) => {
    const t = db.transaction('FILE_DATA', 'readwrite'), s = t.objectStore('FILE_DATA');
    const keys = s.getAllKeys();
    keys.onsuccess = () => {
      for (const k of keys.result) if (/\.lsd$/i.test(k) && !(k.slice(dir.length + 1) in ours)) s.delete(k);
      for (const n in ours) s.put({ timestamp: new Date(ours[n].t), mode: 33206, contents: new Uint8Array(ours[n].v) }, dir + '/' + n);
    };
    t.oncomplete = ok; t.onerror = () => no(t.error);
  });
  db.close();
  // ...and copy every save it writes back out, the moment it writes it.
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (value, key) {
    if (this.name === 'FILE_DATA' && typeof key === 'string' && key.startsWith(dir + '/') && value && value.contents && /\.lsd$/i.test(key)) {
      RPDB.putSave(id, key.slice(dir.length + 1), new Uint8Array(value.contents).slice().buffer).catch(e => pad.toast('Saving failed: ' + e.message, [['OK']]));
    }
    return put.apply(this, arguments);
  };

  // The official build looks for games at easyrpg.org's own path; point it at the library instead.
  const xhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) { return xhrOpen.call(this, method, String(url).replace(/^\/play\/games\//, 'games/'), ...rest); };

  const hold = { ctrl: false, f: false }, key = RPOverlay.sendKey;
  const tap = k => { pad.toggle(false); setTimeout(() => { key(k, true); setTimeout(() => key(k, false), 120); }, 60); };
  const holdKey = (k, on) => { hold[k] = on; key(k, on); };
  const contexts = [];
  for (const n of ['AudioContext', 'webkitAudioContext']) if (window[n]) { const Real = window[n]; window[n] = class extends Real { constructor(...a) { super(...a); contexts.push(this); } }; }
  const pad = RPOverlay.create({
    home, onExit: () => location.replace(home), onGesture: () => contexts.forEach(c => { if (c.state !== 'running') c.resume().catch(() => {}); }),
    tabs: u => [{ name: 'Cheats', build: () => [
      u.actions(u.button('Open cheat menu', () => tap('f9')), u.button('Stop stuck event', () => tap('f10'))),
      u.el('p', { textContent: 'The cheat menu changes gold, items, levels, switches and variables, heals the party, jumps to any map, and saves anywhere. Open it while walking around.' }),
      u.toggle('Walk through walls', null, () => hold.ctrl, v => holdKey('ctrl', v)),
      u.toggle('Fast forward', null, () => hold.f, v => holdKey('f', v)),
      u.actions(u.button('Settings', () => tap('f1')), u.button('Back to title', () => tap('f12')))
    ] }]
  });
  window.RPPad = pad;

  try {
    const player = await createEasyRpgPlayer({ game: undefined, saveFs: undefined, locateFile: f => f });
    player.initApi(); window.easyrpgPlayer = player; status.hidden = true; document.getElementById('canvas').focus();
    RPDB.patchGame(id, { played: Date.now() }).catch(() => {});
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  } catch (e) { fail('The 2000/2003 engine couldn\u2019t start: ' + (e && e.message || e)); console.error(e); }
})();
