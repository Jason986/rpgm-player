// Runs inside MV and MZ games before any of the game's own code.
// Gives each game its own saves, fixes phone-specific problems, and adds the cheats.
(function () {
  'use strict';
  const B = window.__RP, home = B.base;
  if (!B) return;

  // ---- Saves: every game gets a private localStorage / localForage, kept in our database ----
  const store = Object.assign(Object.create(null), B.saves);
  let failed = false;
  const persist = p => p.catch(e => { if (!failed) { failed = true; pad.toast('Saving failed: ' + (e && e.message || e) + '. Your phone may be out of space.', [['OK']]); } });
  let savedAt = 0;
  const noteSave = k => { if (/^(file\d+|RPG File\d+)$/.test(k)) savedAt = Date.now(); };
  const setItem = (k, v) => { k = String(k); store[k] = String(v); noteSave(k); persist(RPDB.putSave(B.id, k, store[k])); };
  const removeItem = k => { k = String(k); if (k in store) { delete store[k]; persist(RPDB.delSave(B.id, k)); } };
  const api = {
    getItem: k => { k = String(k); return k in store ? store[k] : null; }, setItem, removeItem,
    clear() { Object.keys(store).forEach(removeItem); }, key: i => { const k = Object.keys(store)[i]; return k === undefined ? null : k; }
  };
  const fake = new Proxy({}, {
    get: (_, k) => k === 'length' ? Object.keys(store).length : typeof k === 'string' && k in api ? api[k] : typeof k === 'string' ? store[k] : undefined,
    set: (_, k, v) => (setItem(k, v), true), deleteProperty: (_, k) => (removeItem(k), true),
    has: (_, k) => k in api || k in store, ownKeys: () => Object.keys(store),
    getOwnPropertyDescriptor: (_, k) => k in store ? { value: store[k], writable: true, enumerable: true, configurable: true } : undefined
  });
  try { Object.defineProperty(window, 'localStorage', { value: fake, configurable: true }); }
  catch (e) { for (const k of ['getItem', 'setItem', 'removeItem', 'clear']) Storage.prototype[k] = api[k]; }

  function hookForage() {
    const lf = window.localforage; if (!lf) return;
    const short = k => String(k).replace(/^rmmzsave\.[^.]+\./, '');
    const gameId = () => window.$dataSystem && $dataSystem.advanced ? $dataSystem.advanced.gameId : 0;
    const over = {
      setItem: (k, v) => { k = short(k); store[k] = v; noteSave(k); return (/test$/.test(k) ? Promise.resolve() : RPDB.putSave(B.id, k, v)).then(() => v); },
      getItem: k => { k = short(k); return Promise.resolve(k in store ? store[k] : null); },
      removeItem: k => { k = short(k); delete store[k]; return RPDB.delSave(B.id, k).then(() => undefined); },
      keys: () => Promise.resolve(Object.keys(store).map(k => /^(file\d+|global|config)$/.test(k) ? `rmmzsave.${gameId()}.${k}` : k)),
      ready: () => Promise.resolve()
    };
    for (const k in over) try { lf[k] = over[k]; } catch (e) {}
    // MZ lists its saves before it has loaded its own game id, so look them up by name instead.
    if (window.StorageManager && StorageManager.forageExists) StorageManager.forageExists = name => name in store;
  }

  // ---- Sound: iPhones before iOS 18.4 can't decode Ogg, which PC games ship ----
  const Ctx = window.BaseAudioContext || window.AudioContext || window.webkitAudioContext;
  if (Ctx && Ctx.prototype.decodeAudioData) {
    const native = Ctx.prototype.decodeAudioData;
    let lib = null;
    const loadLib = () => lib || (lib = new Promise((ok, no) => {
      const s = document.createElement('script'); s.src = home + 'vendor/ogg-vorbis-decoder.min.js'; s.onload = ok; s.onerror = no; document.head.append(s);
    }));
    const slow = async (ctx, buf) => {
      await loadLib();
      const dec = new window['ogg-vorbis-decoder'].OggVorbisDecoder(); await dec.ready;
      const r = await dec.decodeFile(new Uint8Array(buf)); dec.free();
      if (!r.samplesDecoded) throw new Error('Unreadable Ogg file');
      const out = ctx.createBuffer(r.channelData.length, r.samplesDecoded, r.sampleRate);
      r.channelData.forEach((c, i) => out.copyToChannel(c.subarray(0, r.samplesDecoded), i));
      return out;
    };
    Ctx.prototype.decodeAudioData = function (buf, ok, bad) {
      const h = new Uint8Array(buf, 0, Math.min(4, buf.byteLength)), ogg = h[0] === 79 && h[1] === 103 && h[2] === 103 && h[3] === 83;
      const keep = ogg ? buf.slice(0) : null;
      const go = ogg && window.__RP_FORCE_OGG ? Promise.reject(new Error('test')) : new Promise((y, n) => { const p = native.call(this, buf, y, n); if (p && p.catch) p.catch(n); });
      const res = go.catch(e => { if (!ogg) throw e; return slow(this, keep); });
      if (ok || bad) { res.then(ok || (() => {}), bad || (() => {})); return res.catch(() => undefined); }
      return res;
    };
  }
  const wakeAudio = () => {
    const W = window.WebAudio; if (!W) return;
    try { const c = W._context; if (c && c.state !== 'running') c.resume(); } catch (e) {}
    for (const f of ['_onTouchStart', '_onUserGesture']) try { if (typeof W[f] === 'function') { W[f](); break; } } catch (e) {}
    try { if (window.Video && Video._onUserGesture) Video._onUserGesture(); } catch (e) {}
  };

  // ---- Desktop mode: stand-ins for the Node.js features some plugins expect ----
  if (B.opts.desktop) {
    const stub = new Proxy(function () {}, { get: (t, k) => k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : stub, apply: () => stub, construct: () => stub, set: () => true });
    const names = new Set((B.files || []).map(RPDB.key)), dirs = new Set();
    for (const n of names) for (let i = n.indexOf('/'); i > 0; i = n.indexOf('/', i + 1)) dirs.add(n.slice(0, i));
    const rel = p => RPDB.key(String(p).replace(/^file:\/+/, '/').replace(/^\/?game\/?/, '')).replace(/\/$/, '');
    const own = k => 'fs:' + k;
    const missing = p => Object.assign(new Error("ENOENT: no such file or directory, open '" + p + "'"), { code: 'ENOENT' });
    // Synchronous reads can't reach the service worker, so it hands over the text files before the game starts.
    const texts = window.__RP_FS || {};
    const text = p => { if (p in texts) return texts[p]; throw missing(p); };
    const wrapBuf = u => Object.assign(u, { toString: e => /base64/.test(e) ? btoa(String.fromCharCode(...u)) : new TextDecoder().decode(u) });
    const fs = {
      existsSync: p => { p = rel(p); return names.has(p) || dirs.has(p) || own(p) in store || p === '' || p === 'save'; },
      readFileSync(p, o) { const r = rel(p), enc = typeof o === 'string' ? o : o && o.encoding; if (own(r) in store) return enc ? store[own(r)] : wrapBuf(new TextEncoder().encode(store[own(r)])); const t = text(r); return enc ? t : wrapBuf(new TextEncoder().encode(t)); },
      writeFileSync(p, d) { setItem(own(rel(p)), typeof d === 'string' ? d : new TextDecoder().decode(d)); },
      unlinkSync(p) { removeItem(own(rel(p))); }, renameSync(a, b) { fs.writeFileSync(b, fs.readFileSync(a, 'utf8')); fs.unlinkSync(a); },
      readdirSync(p) { p = rel(p); const out = new Set(), pre = p ? p + '/' : ''; for (const f of B.files || []) if (RPDB.key(f).startsWith(pre)) out.add(f.slice(pre.length).split('/')[0]); for (const k in store) if (k.startsWith('fs:' + pre)) out.add(k.slice(3 + pre.length).split('/')[0]); return [...out]; },
      mkdirSync() {}, statSync: p => { if (!fs.existsSync(p)) throw missing(p); const d = dirs.has(rel(p)); return { isDirectory: () => d, isFile: () => !d, size: 0, mtime: new Date(0) }; },
      accessSync(p) { if (!fs.existsSync(p)) throw missing(p); }
    };
    fs.lstatSync = fs.statSync;
    for (const k of ['readFile', 'writeFile', 'unlink', 'readdir', 'mkdir', 'stat', 'rename']) fs[k] = (...a) => { const cb = typeof a[a.length - 1] === 'function' ? a.pop() : () => {}; let r, e = null; try { r = fs[k + 'Sync'](...a); } catch (x) { e = x; } setTimeout(cb, 0, e, r); };
    fs.exists = (p, cb) => setTimeout(cb, 0, fs.existsSync(p));
    const norm = p => { const abs = p[0] === '/', out = []; for (const s of p.split(/[\\/]+/)) { if (!s || s === '.') continue; s === '..' ? out.pop() : out.push(s); } return (abs ? '/' : '') + out.join('/'); };
    const path = { sep: '/', join: (...a) => norm(a.filter(Boolean).join('/')), resolve: (...a) => a.reduce((x, y) => y[0] === '/' ? norm(y) : norm(x + '/' + y), '/game'), dirname: p => p.replace(/[\\/][^\\/]*$/, '') || '.', normalize: norm, isAbsolute: p => p[0] === '/', relative: (a, b) => b.replace(a, '').replace(/^\//, ''),
      extname: p => (/\.[^./\\]*$/.exec(p) || [''])[0], basename: (p, e) => { p = p.split(/[\\/]/).pop(); return e && p.endsWith(e) ? p.slice(0, -e.length) : p; } };
    const mods = { fs, path, os: { platform: () => 'win32', homedir: () => '/game', tmpdir: () => '/game', EOL: '\n' } };
    window.require = n => mods[String(n).replace(/^node:/, '')] || stub;
    window.process = { platform: 'win32', arch: 'x64', env: {}, argv: [], versions: { nw: '0.44.0' }, mainModule: { filename: '/game/index.html' }, execPath: '/game/Game.exe', cwd: () => '/game', on() {}, exit: () => leave(), nextTick: (f, ...a) => Promise.resolve().then(() => f(...a)) };
    window.nw = stub;
  }

  // ---- Screen: in portrait the game sits at the top with the buttons below it ----
  const css = document.createElement('style');
  css.textContent = `html,body{touch-action:none;overscroll-behavior:none;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;background:#000;margin:0;overflow:hidden}
  @media(orientation:portrait){body>canvas,body>video{top:calc(env(safe-area-inset-top) + 4px)!important;bottom:auto!important;margin-top:0!important}}`;
  document.head.append(css);

  // ---- Cheats ----
  const C = { god: false, oneHit: false, noclip: false, calm: false, skip: false, speed: 1, walk: 0 };
  const has = () => window.$gameParty && window.$gameSystem && window.$gameMap;
  const onMap = () => window.SceneManager && SceneManager._scene && window.Scene_Map && SceneManager._scene instanceof Scene_Map;
  const wrap = (obj, name, make) => { if (obj && typeof obj[name] === 'function') obj[name] = make(obj[name]); };
  const proto = n => window[n] && window[n].prototype;
  let paused = false, installed = false;

  function installCheats() {
    if (installed) return; installed = true;
    for (const stat of ['Hp', 'Mp', 'Tp']) wrap(proto('Game_BattlerBase'), 'set' + stat, f => function (v) {
      if (C.god && this.isActor() && v < this['_' + stat.toLowerCase()]) v = this['_' + stat.toLowerCase()];
      return f.call(this, v);
    });
    wrap(proto('Game_Battler'), 'addState', f => function (id) { if (C.god && this.isActor() && id === this.deathStateId()) return; return f.apply(this, arguments); });
    wrap(proto('Game_Action'), 'executeDamage', f => function (t, v) { if (C.oneHit && v > 0 && this.subject().isActor() && t.isEnemy()) v = Math.max(v, t.hp); return f.call(this, t, v); });
    wrap(proto('Game_Player'), 'isDebugThrough', f => function () { return C.noclip || f.call(this); });
    wrap(proto('Game_Player'), 'canEncounter', f => function () { return !C.calm && f.call(this); });
    wrap(proto('Game_Player'), 'realMoveSpeed', f => function () { return f.call(this) + C.walk; });
    wrap(proto('Window_Message'), 'isTriggered', f => function () { return C.skip || f.call(this); });
    wrap(proto('Window_Message'), 'updateShowFast', f => function () { f.call(this); if (C.skip) this._showFast = this._pauseSkip = true; });

    gallery.install();
    values.install();
    // One plugin family stops the whole game when a scene refers to a picture that isn't on screen,
    // which can happen after a value the scene depends on was edited. Put an empty picture in its
    // place, and the scene carries on without that layer.
    wrap(window.PluginManager, 'callCommand', f => function (self, plugin, name, args) {
      if (/(^|\/)advanced_pictures$/.test(plugin) && !/^create/.test(name) && args && window.$gameScreen) {
        const stand = (id, opacity) => { id = parseInt(id); if (id > 0 && !$gameScreen.picture(id)) $gameScreen.showPicture(id, '', 0, 0, 0, 100, 100, opacity, 0); };
        for (const k of ['oldPictureId', 'newPictureId', 'pictureId', 'srcId', 'dstId', 'copyIdSrc']) stand(args[k], 0);
        stand(args.parentId, 255);   // the pictures attached to it take on its opacity
        for (const id of String(args.childrenIds || '').match(/\d+/g) || []) stand(id, 0);
      }
      return f.apply(this, arguments);
    });
    const S = window.SceneManager;
    if (B.engine === 'mz') wrap(S, 'determineRepeatNumber', f => function (dt) { const n = f.call(this, dt); return paused ? 0 : n * C.speed; });
    else {
      // MV on iPhone advances one step per screen refresh, so keep it at 60 steps a second
      // whether the display runs at 30 (Low Power Mode), 60 or 120 Hz.
      let last = 0, owed = 0;
      // On iPhone, MV reads the buttons once per screen refresh, before it knows how many steps that
      // refresh needs. A tap is only "new" for one reading, so read exactly once per step instead.
      // Early MV versions (no _accumulator) work this way on every device.
      const read = S.updateInputData, phone = !('_accumulator' in S) || Utils.isMobileSafari && Utils.isMobileSafari();
      if (read && phone) S.updateInputData = function () {};
      const step = () => { if (read) read.call(S); S.changeScene(); S.updateScene(); };
      wrap(S, 'updateMain', f => function () {
        const now = performance.now(), dt = Math.min(now - last, 100); last = now;
        if (paused) { this.renderScene(); return this.requestUpdate(); }
        let extra = C.speed - 1;
        if (phone) {
          owed += dt / (1000 / 60);
          if (owed < 0.75) return this.requestUpdate();
          const n = Math.max(1, Math.round(owed)); owed = Math.max(-0.5, Math.min(0.5, owed - n));
          extra = n * C.speed - 1;
        }
        for (let i = 0; i < extra; i++) step();
        if (read && phone) read.call(this);
        return f.call(this);
      });
    }
    // The engines swallow their own crashes, so listen in to offer a fix.
    wrap(S, 'catchException', f => function (e) { try { report(String(e && e.message || e)); } catch (x) {} return f.apply(this, arguments); });
    wrap(S, 'terminate', () => function () { leave(); });
    // MZ freezes unless the page reports keyboard focus, which phones often don't.
    wrap(S, 'isGameActive', () => () => true);
    if (B.engine === 'mz') wrap(S, 'exit', () => function () { leave(); });
    if (B.engine === 'mv' && B.audio === 'ogg' && window.AudioManager) AudioManager.audioFileExt = () => '.ogg';
    try { navigator.wakeLock && navigator.wakeLock.request('screen').catch(() => {}); } catch (e) {}
  }

  let looks = 0;   // how many times the game has checked its buttons
  window.RPHooks = {
    core() {
      if (B.opts.desktop && window.Utils) Utils.isNwjs = () => false;
      if (window.Input) { const check = Input.update; Input.update = function () { const r = check.apply(this, arguments); looks++; return r; }; }
      if (window.Graphics) Graphics._defaultStretchMode = () => true;   // iPads call themselves Macs
    },
    managers() {
      hookForage();
      if (window.SceneManager) { const run = SceneManager.run; SceneManager.run = function () { installCheats(); androidParts(); return run.apply(this, arguments); }; }
    }
  };

  // Some MZ games take any phone for their own Android app and expect its ExternalStorage,
  // which keeps saves in a folder the player picks. Answer the way that app does with no folder
  // picked, and the game uses its normal saves, which are the ones we keep and can edit.
  function androidParts() {
    const M = window.AuraMZ && AuraMZ.Mobile;
    if (!M || !M.callbacks || window.ExternalStorage) return;
    // That app also tells the game when it is about to close, which is when seen messages are saved.
    closing = () => { try { return Promise.resolve(M.onDestroyActivity && M.onDestroyActivity()); } catch (e) { return Promise.resolve(); } };
    document.addEventListener('visibilitychange', () => { if (document.hidden) closing(); });
    const answer = v => id => { setTimeout(() => { if (M.callbacks[id]) M.callbacks[id](v); }, 0); }, nothing = answer(null);
    window.ExternalStorage = {
      existsFile: answer('false'), readFile: nothing, listFiles: answer('[]'), writeFile: nothing, removeFile: nothing, removeExternalStorageDirectory: nothing,
      selectExternalStorageDirectory(id) {
        // The game switches the option on and covers the screen before asking, so undo both.
        ConfigManager.toggleSaveDirectory = false;
        Graphics.endLoading();
        const w = SceneManager._scene && SceneManager._scene._optionsWindow;
        if (w && w.refresh) w.refresh();
        say('Saves already stay on your phone. Back them up in the library, under Options');
        nothing(id);
      }
    };
  }

  let closing = null, left = false;
  const leave = () => {
    if (left) return; left = true;
    if (!closing) return location.replace(home);
    closing(); setTimeout(() => location.replace(home), 350);
  };
  const need = u => [u.el('p', { textContent: 'Start a new game or load a save first, then open this again.' })];
  // Names in another writing system are shown in English, with the original kept in the note below.
  const named = (list, fallback) => (list || []).map((n, id) => ({ id, name: typeof n === 'string' ? n : n && n.name || '' })).filter(i => i.id && (i.name || fallback)).map(i => { const en = RPNames.en(i.name); return { id: i.id, name: en || i.name || fallback + ' ' + i.id, was: en ? i.name : '' }; });
  const who = n => { const en = RPNames.en(n); return en ? `${en} (${n})` : n; };
  const note = (it, t) => [it.was, t].filter(Boolean).join(' \u00b7 ') || null;
  const learnNames = () => RPNames.prepare([$dataSystem.variables, $dataSystem.switches, ...[$dataItems, $dataWeapons, $dataArmors, $dataActors, $dataMapInfos].map(l => (l || []).map(o => o && o.name))]).then(on => { if (on) pad.refresh(); }, () => {});
  const say = m => pad.toast(m, [], 1800);

  const inGame = () => has() && $gameMap.mapId() > 0;
  const gallery = RPGallery({
    wrap, say: m => say(m), onMap, playing: inGame, choice: B.opts.gallery,
    saveChoice: g => { B.opts = { ...B.opts, gallery: g }; RPDB.patchGame(B.id, { opts: B.opts }).catch(() => {}); }
  });

  const values = RPValues({ wrap, playing: inGame, onMap, panelOpen: () => pad.open });

  const tabs = u => [
    { name: 'Cheats', build: () => !has() ? need(u) : [
      u.actions(
        u.button('Heal party', () => { $gameParty.allMembers().forEach(a => a.recoverAll()); say('Party healed'); }),
        u.button('Win battle', () => { if (!$gameParty.inBattle()) return say('You\u2019re not in a battle'); $gameTroop.members().forEach(e => { if (e.isAlive()) { e.setHp(0); e.addState(e.deathStateId()); e.performCollapse(); } }); pad.toggle(false); BattleManager.processVictory(); }),
        u.button('Escape battle', () => { if (!$gameParty.inBattle()) return say('You\u2019re not in a battle'); pad.toggle(false); BattleManager.processAbort(); }),
        u.button('Save now', () => { if (!onMap()) return say('You can save from the map'); pad.toggle(false); SceneManager.push(Scene_Save); })),
      u.row('Gold', null, u.number(() => $gameParty.gold(), v => $gameParty.gainGold(Math.round(v) - $gameParty.gold()), 1000, 'gold')),
      u.toggle('God mode', 'Your party can\u2019t lose HP, MP or TP', () => C.god, v => C.god = v),
      u.toggle('One-hit kills', 'Any damage you deal defeats the enemy', () => C.oneHit, v => C.oneHit = v),
      u.toggle('Walk through walls', null, () => C.noclip, v => C.noclip = v),
      u.toggle('No random battles', null, () => C.calm, v => C.calm = v),
      u.toggle('Skip dialogue', 'Text runs by itself until you turn this off', () => C.skip, v => C.skip = v),
      u.row('Game speed', '1 is normal', u.number(() => C.speed, v => C.speed = Math.max(1, Math.min(10, Math.round(v))), 1, 'game speed')),
      u.row('Walking speed', '0 is normal', u.number(() => C.walk, v => C.walk = Math.max(-2, Math.min(4, v)), 0.5, 'walking speed'))
    ] },
    { name: 'Gallery', build: () => gallery.build(u, () => pad.toggle(false)) },
    { name: 'Find values', build: () => inGame() ? values.build(u) : need(u) },
    { name: 'Items', build: () => {
      if (!has()) return need(u);
      const kinds = [['Items', $dataItems], ['Weapons', $dataWeapons], ['Armor', $dataArmors]], out = u.el('div');
      const show = i => out.replaceChildren(u.search(named(kinds[i][1]), 'Search ' + kinds[i][0].toLowerCase(), it => { const o = kinds[i][1][it.id]; return u.row(it.name, note(it), u.number(() => $gameParty.numItems(o), v => $gameParty.gainItem(o, Math.round(v) - $gameParty.numItems(o)), 1, it.name)); }));
      show(0);
      return [u.actions(...kinds.map((k, i) => u.button(k[0], () => show(i)))), out];
    } },
    { name: 'Party', build: () => {
      if (!has()) return need(u);
      const names = ['Max HP', 'Max MP', 'Attack', 'Defense', 'M.Attack', 'M.Defense', 'Agility', 'Luck'];
      return [...$gameParty.allMembers().flatMap(a => [
        u.el('h3', { textContent: who(a.name()) }),
        u.row('Level', null, u.number(() => a.level, v => a.changeLevel(Math.max(1, Math.min(a.maxLevel(), Math.round(v))), false), 1, 'level')),
        u.row('HP', null, u.number(() => a.hp, v => a.setHp(Math.round(v)), 100, 'HP')), u.row('MP', null, u.number(() => a.mp, v => a.setMp(Math.round(v)), 50, 'MP')),
        ...names.map((n, i) => u.row(n, null, u.number(() => a.param(i), v => a.addParam(i, Math.round(v) - a.param(i)), i < 2 ? 100 : 10, n))),
        u.actions(u.button('Remove from party', () => { $gameParty.removeActor(a.actorId()); pad.redraw(); }))
      ]), u.el('h3', { textContent: 'Add someone' }), u.search(named($dataActors), 'Search characters', it => u.row(it.name, note(it), u.button('Add', () => { $gameParty.addActor(it.id); pad.redraw(); })))];
    } },
    { name: 'Switches', build: () => !has() ? need(u) : [u.el('p', { textContent: 'Switches record story progress. Save before you change them.' }), u.search(named($dataSystem.switches, 'Switch'), 'Search switches', it => u.toggle(it.name, note(it, '#' + it.id), () => $gameSwitches.value(it.id), v => $gameSwitches.setValue(it.id, v)))] },
    { name: 'Variables', build: () => !has() ? need(u) : [u.search(named($dataSystem.variables, 'Variable'), 'Search variables', it => {
      const v = $gameVariables.value(it.id);
      return typeof v === 'number' ? u.row(it.name, note(it, '#' + it.id), u.number(() => $gameVariables.value(it.id), n => $gameVariables.setValue(it.id, n), 1, it.name)) : u.row(it.name, note(it, '#' + it.id) + ', not a number: ' + String(JSON.stringify(v)).slice(0, 80));
    })] },
    { name: 'Travel', build: () => {
      if (!has()) return need(u);
      let x = $gamePlayer.x, y = $gamePlayer.y;
      return [u.el('p', { textContent: `You are at ${x}, ${y} on map ${$gameMap.mapId()}.` }),
        u.row('X', null, u.number(() => x, v => x = Math.max(0, Math.round(v)), 1, 'X')), u.row('Y', null, u.number(() => y, v => y = Math.max(0, Math.round(v)), 1, 'Y')),
        u.search(named($dataMapInfos), 'Search maps', it => u.row(it.name, note(it, '#' + it.id), u.button('Go', () => { if (!onMap()) return say('Go back to the map first'); pad.toggle(false); $gamePlayer.reserveTransfer(it.id, x, y, $gamePlayer.direction(), 0); })))];
    } }
  ];

  const pad = RPOverlay.create({ home, tabs, frames: () => looks, onExit: leave, savedAt: () => savedAt, onGesture: wakeAudio, onPanel: on => { paused = on; if (on && window.$dataSystem && window.$dataMapInfos) learnNames(); } });
  window.RPPad = pad;

  // ---- Errors a player can act on ----
  let told = 0, offered = false;
  const report = m => {
    if (offered || told++ > 2) return;
    if (!B.opts.desktop && /\b(require|process|nw)\b is not defined|Can't find variable: (require|process|nw)\b/.test(m)) {
      offered = true;
      return pad.toast('This game expects PC-only features. Desktop mode fills in for them.', [['Turn on and restart', () => RPDB.patchGame(B.id, { opts: { ...B.opts, desktop: true } }).then(() => location.reload())], ['Not now']]);
    }
    pad.toast('Game error: ' + m, [['OK']]);
  };
  window.addEventListener('error', e => { if (e.message && e.message !== 'Script error.') report(e.message); });
  window.addEventListener('unhandledrejection', e => { const m = e.reason && e.reason.message; if (m) console.warn('unhandled', m); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeAudio(); });
  RPDB.patchGame(B.id, { played: Date.now() }).catch(() => {});
})();
