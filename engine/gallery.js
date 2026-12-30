// The "Gallery" cheats for MV and MZ games.
// Galleries come in two shapes: a room to walk around in, where every scene is an event with a
// locked and an unlocked version, and a menu from a plugin that looks up one switch per entry.
// Both often go by the same records as the story, so this never changes them. The game is only
// told "unlocked" while it asks on behalf of the gallery.
(function () {
  'use strict';
  const NAME = /galler|galer[ií]a|галере|recollect|reminisc|воспоминан|replay|\balbum\b|memories|memory (room|hall)|scenes? (room|select|viewer|archive|theat)|\bcg[ _-]?(room|mode|view|list)|回想|ギャラリー|鑑賞|[思想]い出|画廊|畫廊|相册|相冊|鉴赏|鑒賞|갤러리|회상/i;
  const SWITCH = /galler|galer[ií]a|recollect|reminisc|\bcg[ _-]?\d|\bcg\b|回想|ギャラリー|鑑賞|鉴赏|갤러리|회상/i;
  const PLUGIN = /galler|recollect|reminisc|replay|album|\bCG|CG(gallery|view|list|mode)|回想|ギャラリー|鑑賞|回忆|鉴赏/i;
  const SCENE = /galler|recollect|reminisc|replay|album|CG/;
  const LOCKED = /\b(locked|not unlocked|haven't (seen|unlocked))\b|未解[放锁鎖禁]|未開放|未閲覧|잠겨/i, OPENED = /\b(unlocked|watch|replay|review|view (this|the) scene)\b|再生|閲覧|回想|观看|觀看/i;
  const SAYS = new Set([101, 102, 117, 231, 261, 355, 356, 357]);   // text, choices, common event, picture, movie, script, plugin
  const cmds = p => p && p.list || [];
  const textOf = p => cmds(p).filter(c => c.code === 401 || c.code === 102).map(c => String(c.parameters[0])).join(' ');
  const pressed = p => p.trigger <= 2;   // the player starts it, rather than the game
  const gated = p => { const c = p.conditions || {}; return c.switch1Valid || c.switch2Valid || c.variableValid || c.selfSwitchValid || c.itemValid || c.actorValid; };

  // Which page of an event is its unlocked version? The last one that has something to show.
  function openPage(ev) {
    const pages = ev && ev.pages || [];
    for (let i = pages.length - 1; i > 0; i--) if (pressed(pages[i]) && gated(pages[i]) && cmds(pages[i]).some(c => SAYS.has(c.code))) return i;
    return 0;
  }
  const checks = ev => ev.pages.some(p => pressed(p) && cmds(p).some(c => c.code === 111 && c.parameters[0] <= 2)
    && cmds(p).some(c => c.code === 411) && LOCKED.test(textOf(p)));

  // What has to look unlocked in a room, leaving alone whatever the room itself switches on and off
  // to run its scenes.
  function planRoom(id, map) {
    const plan = { id, open: {}, sw: new Set(), self: new Set(), vars: new Map() }, ownSw = new Set(), ownVar = new Set(), ownSelf = new Set(), seen = new Set(), exact = {};
    const events = (map.events || []).filter(Boolean);
    const range = (set, c) => { for (let i = c.parameters[0]; i <= c.parameters[1]; i++) set.add(i); };
    const uses = (list, ev, called) => {
      for (const c of list) {
        const a = c.parameters;
        if (c.code === 121 && (!called || a[2] === 1)) range(ownSw, c);
        if (c.code === 122) range(ownVar, c);
        if (c.code === 103 || c.code === 104) ownVar.add(a[0]);
        if (c.code === 123 && ev) ownSelf.add(ev + a[0]);
        if (c.code === 117 && !seen.has(a[0])) { seen.add(a[0]); uses(cmds($dataCommonEvents[a[0]]), 0, true); }
      }
    };
    for (const ev of events) for (const p of ev.pages) {
      uses(cmds(p), ev.id, false);
      const c = p.conditions;
      if (!pressed(p)) { if (c.switch1Valid) ownSw.add(c.switch1Id); if (c.switch2Valid) ownSw.add(c.switch2Id); if (c.variableValid) ownVar.add(c.variableId); }
    }
    for (const ce of $dataCommonEvents || []) if (ce && ce.trigger) ownSw.add(ce.switchId);
    const least = (v, n) => { if (!plan.vars.has(v) || plan.vars.get(v) < n) plan.vars.set(v, n); };
    for (const ev of events) {
      const want = openPage(ev);
      if (want) plan.open[ev.id] = want;
      if (!want && !checks(ev)) continue;
      ev.pages.forEach((p, at) => {
        const c = p.conditions;
        if (at && at <= want && c.switch1Valid) plan.sw.add(c.switch1Id);
        if (at && at <= want && c.switch2Valid) plan.sw.add(c.switch2Id);
        for (const { code, parameters: a } of cmds(p)) if (code === 111) {
          if (a[0] === 0) plan.sw.add(a[1]);
          if (a[0] === 1 && a[2] === 0) { if (a[4] === 1) least(a[1], a[3]); if (a[4] === 3) least(a[1], a[3] + 1); if (a[4] === 0) (exact[a[1]] = exact[a[1]] || new Set()).add(a[3]); }
          if (a[0] === 2 && !ownSelf.has(ev.id + a[1])) plan.self.add([id, ev.id, a[1]].join());
          if (a[0] === 12) for (const m of String(a[1]).matchAll(/\$gameSwitches\.value\((\d+)\)/g)) plan.sw.add(+m[1]);
        }
      });
    }
    for (const v in exact) if (exact[v].size === 1 && !plan.vars.has(+v)) plan.vars.set(+v, [...exact[v]][0]);
    ownSw.forEach(i => plan.sw.delete(i)); ownVar.forEach(i => plan.vars.delete(i));
    return plan;
  }

  window.RPGallery = function ({ wrap, say, onMap, playing, saveChoice, choice }) {
    const on = Object.assign({ rooms: {}, menu: false }, choice), proto = n => window[n] && window[n].prototype;
    const infoName = id => { const i = $dataMapInfos && $dataMapInfos[id]; return i ? i.name : ''; };
    // Remembered by name as well as number, because an updated game can move its maps around.
    const isOn = id => id in on.rooms && on.rooms[id] === infoName(id);
    let here = null, found = null, finding = null, progress = '', repaint = null;
    const enter = id => { here = isOn(id) && window.$dataMap && $dataMap.events ? planRoom(id, $dataMap) : null; };
    const room = () => here && window.$gameMap && $gameMap.mapId() === here.id ? here : null;

    // ---- gallery menus ----
    const lists = { mv: () => typeof rngd_recollection_mode_settings !== 'undefined' && rngd_recollection_mode_settings.rec_cg_set, mz: () => typeof rngdRecollectionModeMZSettings !== 'undefined' && window[rngdRecollectionModeMZSettings.recoCgSettingList] };
    const recIds = k => { try { return Object.values(lists[k]() || {}).map(e => e && +e.switch_id).filter(Boolean); } catch (e) { return []; } };
    let fromPlugins = null;
    function menuIds() {
      if (!fromPlugins) {
        fromPlugins = new Set();
        const dig = (v, key) => {
          if (typeof v === 'string' && /^\s*[[{"]/.test(v)) { try { v = JSON.parse(v); } catch (e) {} }
          if (v && typeof v === 'object') for (const k in v) dig(v[k], Array.isArray(v) ? key : k);
          else if (/switch|スイッチ/i.test(key) && +v > 0 && Number.isInteger(+v)) fromPlugins.add(+v);
        };
        for (const p of window.$plugins || []) if (p && p.status && PLUGIN.test(p.name + ' ' + p.description)) dig(p.parameters, '');
      }
      return new Set([...fromPlugins, ...recIds('mv'), ...recIds('mz')]);
    }
    let menu = null;
    const inMenu = () => { const s = window.SceneManager && SceneManager._scene; return !!(menu && s && s.constructor && SCENE.test(s.constructor.name)); };
    // The most common gallery plugin reads its switches straight out of the save files.
    const added = new Set();
    function openMenu() {
      menu = on.menu ? menuIds() : null;
      if (typeof rngdRecollectionGlobalContents === 'undefined') return;
      const known = rngdRecollectionGlobalContents.switches;
      if (menu) { for (const i of recIds('mz')) if (!known[i]) { known[i] = true; added.add(i); } }
      else { added.forEach(i => delete known[i]); added.clear(); }
    }

    function install() {
      wrap(proto('Game_Map'), 'setup', f => function (id) { enter(id); return f.apply(this, arguments); });
      wrap(proto('Scene_Map'), 'onMapLoaded', f => function () { if (!$gamePlayer.isTransferring()) { enter($gameMap.mapId()); if (here) $gameMap.requestRefresh(); } return f.apply(this, arguments); });
      wrap(proto('Game_Event'), 'findProperPageIndex', f => function () {
        const i = f.apply(this, arguments), r = room(), want = r && this._mapId === r.id ? r.open[this._eventId] : 0;
        return want > i ? want : i;
      });
      wrap(proto('Game_Switches'), 'value', f => function (id) { const v = f.call(this, id); if (v) return v; const r = room(); return r && r.sw.has(id) || inMenu() && menu.has(id) ? true : v; });
      wrap(proto('Game_SelfSwitches'), 'value', f => function (key) { const v = f.call(this, key); if (v) return v; const r = room(); return r && r.self.has(String(key)) ? true : v; });
      wrap(proto('Game_Variables'), 'value', f => function (id) { const v = f.call(this, id), r = room(), least = r && r.vars.get(id); return typeof least === 'number' && typeof v === 'number' && v < least ? least : v; });
      wrap(window.SceneManager, 'goto', f => function () { openMenu(); return f.apply(this, arguments); });
      wrap(proto('Window_RecList'), 'get_global_variables', f => function () {
        try { f.apply(this, arguments); } catch (e) { if (!menu) throw e; this._global_variables = { switches: {} }; }   // some versions stop when there are no saves yet
        if (menu) for (const i of recIds('mv')) this._global_variables.switches[i] = true;
      });
    }

    // ---- finding them ----
    async function find() {
      const maps = $dataMapInfos.filter(Boolean), out = { rooms: [], ways: {}, on: new Set(), off: new Set() }; let done = 0, unread = 0;
      const look = list => { for (const { code, parameters: a } of list) {
        if (code === 201 && a[0] === 0 && !out.ways[a[1]]) out.ways[a[1]] = [a[2], a[3], a[4]];
        if (code === 121) for (let i = a[0]; i <= a[1]; i++) out[a[2] === 0 ? 'on' : 'off'].add(i);
      } };
      for (const ce of $dataCommonEvents) look(cmds(ce));
      for (const t of $dataTroops) for (const p of t && t.pages || []) look(cmds(p));
      const one = async info => {
        let map = null;
        try { const r = await fetch('data/Map' + String(info.id).padStart(3, '0') + '.json'); if (r.ok) map = await r.json(); } catch (e) {}
        progress = `Looking for the gallery: ${++done} of ${maps.length} maps`; if (repaint) repaint();
        if (!map) { unread++; if (NAME.test(info.name)) out.rooms.push({ id: info.id, name: info.name, count: 0 }); return; }
        const events = (map.events || []).filter(Boolean); let count = 0, marked = 0, spot = null;
        for (const ev of events) {
          for (const p of ev.pages) look(cmds(p));
          const want = openPage(ev), branch = checks(ev);
          if (!want && !branch) continue;
          count++; spot = spot || [ev.x, Math.min(ev.y + 1, map.height - 1), 8];
          if (branch || LOCKED.test(ev.pages.slice(0, want).map(textOf).join(' ')) && OPENED.test(textOf(ev.pages[want]))) marked++;
        }
        const name = map.displayName || info.name;
        if (count > 1 && NAME.test(info.name + ' ' + map.displayName) || marked > 2) out.rooms.push({ id: info.id, name, count: marked > 2 ? marked : count, spot });
      };
      const queue = maps.slice(); await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()); }));
      out.rooms.sort((a, b) => b.count - a.count); out.unread = unread;
      return out;
    }

    // ---- the panel ----
    const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
    function remember() { saveChoice({ rooms: on.rooms, menu: on.menu }); }
    function setRoom(r, v) {
      if (v) on.rooms[r.id] = infoName(r.id); else delete on.rooms[r.id];
      remember();
      if (onMap() && $gameMap.mapId() === r.id) { enter(r.id); $gameMap.requestRefresh(); }
    }
    const free = () => { if (!onMap()) { say('Start or load a game, then go from the map'); return false; } if ($gameMap.isEventRunning() || $gamePlayer.isTransferring()) { say('Finish what\u2019s happening first'); return false; } return true; };
    function rows(u, close) {
      const out = [], back = playing() && $gameSystem._rpBack, ids = menuIds();
      if (back && $gameMap.mapId() !== back[0]) out.push(u.row('Go back', 'To where you were before visiting the gallery', u.button('Go back', () => { if (!free()) return; delete $gameSystem._rpBack; close(); $gamePlayer.reserveTransfer(back[0], back[1], back[2], back[3], 0); })));
      for (const r of found.rooms) {
        const at = found.ways[r.id] || r.spot, inside = playing() && $gameMap.mapId() === r.id;
        out.push(u.toggle('Unlock ' + r.name, (r.count ? plural(r.count, 'scene') + '. ' : '') + 'Only this room is affected, so your story stays as it is', () => isOn(r.id), v => setRoom(r, v)));
        if (at && !inside) out.push(u.row('Visit ' + r.name, 'Save first. Afterwards, a Go back button here returns you to this spot', u.button('Go', () => {
          if (!free()) return;
          if (!$gameSystem._rpBack) $gameSystem._rpBack = [$gameMap.mapId(), $gamePlayer.x, $gamePlayer.y, $gamePlayer.direction()];
          close(); $gamePlayer.reserveTransfer(r.id, at[0], at[1], at[2] || 2, 0);
        })));
      }
      if (ids.size) out.push(u.toggle('Unlock the gallery menu', plural(ids.size, 'entry').replace('entrys', 'entries') + '. Open the gallery from the title screen or the game\u2019s menu', () => on.menu, v => { on.menu = v; openMenu(); remember(); }));
      const left = ($dataSystem.switches || []).map((n, i) => i).filter(i => i && SWITCH.test($dataSystem.switches[i] || '') && found.on.has(i) && !found.off.has(i) && !ids.has(i));
      if (left.length) out.push(u.el('h3', { textContent: 'Gallery switches' }), !playing() ? u.el('p', { textContent: `This game has ${plural(left.length, 'switch').replace('switchs', 'switches')} named like gallery unlocks. Start or load a game to turn them on.` })
        : u.row(`${left.filter(i => $gameSwitches._data[i]).length} of ${left.length} on`, 'For galleries the options above don\u2019t open. These are part of your save, so save in a spare slot first', u.button('Turn all on', () => { left.forEach(i => $gameSwitches.setValue(i, true)); say(`${left.length} switches turned on`); if (repaint) repaint(); })));
      if (!out.length) out.push(u.el('p', { textContent: 'No gallery found in this game.' + (found.unread ? ' Some of its maps couldn\u2019t be read.' : '') }), u.el('p', { textContent: 'If you know it has one, look for its name under Switches or Travel.' }));
      return out;
    }
    const build = (u, close) => {
      const box = u.el('div');
      repaint = () => { if (found) box.replaceChildren(...rows(u, close)); else box.replaceChildren(u.el('p', { textContent: progress || 'Looking for the gallery' })); };
      if (!window.$dataMapInfos || !window.$dataSystem || !window.$dataCommonEvents || !window.$dataTroops) return [u.el('p', { textContent: 'The game is still loading.' })];
      if (!found && !finding) finding = find().then(r => { found = r; }, e => { progress = 'The search failed: ' + e.message; finding = null; }).then(() => repaint());
      repaint(); return [box];
    };
    openMenu();
    return { install, build, find };
  };
})();
