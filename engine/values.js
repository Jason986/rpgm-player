// "Find values" for MV and MZ games: which of the game's numbers just moved, which ones it looks at
// most, whose they are, and which one is showing on screen.
(function () {
  'use strict';
  const READ = /(?:\\?\bv\[|\$gameVariables\.value\()\s*(\d+)/gi, WRITE = /\$gameVariables\.setValue\(\s*(\d+)/g;
  const SPOKEN = /\\n[cr]?<([^>]{1,40})>/gi;   // the usual way MV games name who is talking
  const SCRATCH = /^\W*([Tt]e?mp|[Dd]ummy|[Ss]cratch)(?![a-z])|^\W*(TE?MP|DUMMY)(?![A-Za-z])|作業用|一時|テンポラリ|暂存|暫存|临时|臨時|임시/;
  const TITLES = new Set('the old young man woman girl boy guard lady lord sir miss mister master princess prince king queen captain and'.split(' '));
  const STATS = ['Max HP', 'Max MP', 'Attack', 'Defense', 'M.Attack', 'M.Defense', 'Agility', 'Luck'];
  const ROLES = [['Heroine', /女主|ヒロイン|여주|히로인|\bheroine\b/i], ['Hero', /男主|남주|\bhero\b/i], ['Main character', /主角|主人公|주인공|\bprotagonist\b/i]];
  const wordsIn = s => s.replace(/(\p{Ll})(\p{Lu})/gu, '$1 $2').toLowerCase().split(/[^\p{L}]+/u);
  const tokens = name => name.split(/[^\p{L}]+/u).filter(t => /[^\u0000-\u024f]/.test(t) ? t.length > 1 : t.length > 2 && !TITLES.has(t.toLowerCase()));
  const ago = at => {
    const s = Math.round((Date.now() - at) / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60);
    return s < 10 ? 'just now' : s < 60 ? s + ' seconds ago' : m < 2 ? 'a minute ago' : m < 60 ? m + ' minutes ago' : h < 2 ? 'an hour ago' : h + ' hours ago';
  };

  window.RPValues = function ({ wrap, playing, onMap, panelOpen }) {
    // ---- the values themselves ----
    const data = () => window.$gameVariables && $gameVariables._data || [];
    const isNumber = id => { const v = data()[id]; return v === undefined || v === null || typeof v === 'number'; };
    const label = n => { const en = RPNames.en(n); return en ? { name: en, was: n } : { name: n }; }, short = n => RPNames.en(n) || n;
    const variable = id => ({ key: 'v' + id, id, ...label($dataSystem.variables[id] || 'Variable ' + id), get: () => data()[id] || 0, set: n => $gameVariables.setValue(id, Math.round(n)) });
    const gold = { key: 'gold', name: 'Gold', step: 100, get: () => $gameParty.gold(), set: n => $gameParty.gainGold(Math.round(n) - $gameParty.gold()) };
    const stats = a => [
      { key: 'l' + a.actorId(), name: 'Level', get: () => a.level, set: n => a.changeLevel(Math.max(1, Math.min(a.maxLevel(), Math.round(n))), false) },
      ...STATS.map((n, i) => ({ key: `p${i}-${a.actorId()}`, name: short(TextManager.param(i)) || n, step: i < 2 ? 100 : 10, get: () => a.param(i), set: v => a.addParam(i, Math.round(v) - a.param(i)) }))
    ];
    const pools = a => [{ key: 'hp' + a.actorId(), name: 'HP', step: 100, get: () => a.hp, set: n => a.setHp(Math.round(n)) }, { key: 'mp' + a.actorId(), name: 'MP', step: 50, get: () => a.mp, set: n => a.setMp(Math.round(n)) }];
    const owned = (a, list) => list.map(v => ({ ...v, name: `${short(a.name())}: ${v.name}`, was: RPNames.en(a.name()) ? a.name() : '' }));
    const ids = () => $dataSystem.variables.map((n, i) => i).slice(1);

    // ---- what just moved ----
    const log = new Map(); let owner = null, last = null, lastParty = null;
    function moved(key, from, to) {
      if (owner !== $gameVariables) { log.clear(); owner = $gameVariables; }   // another save was loaded
      const now = Date.now(), e = log.get(key) || { from, at: now, heat: 0 };
      if (now - e.at > 8000) e.from = from;   // several steps in a row count as one change
      e.heat = e.heat * Math.pow(0.5, (now - e.at) / 10000) + 1;
      e.to = to; e.at = now; log.set(key, e);
    }
    const constant = key => { const e = log.get(key); return !!e && e.heat > 12; };   // clocks, step counters and the like
    function lookAtParty() {
      if (!playing() || !onMap() || panelOpen()) return;
      const now = {}; now.gold = $gameParty.gold();
      for (const a of $gameParty.allMembers()) for (const s of stats(a)) now[s.key] = s.get();
      if (last && lastParty === $gameParty) for (const k in now) if (k in last && last[k] !== now[k]) moved(k, last[k], now[k]);
      last = now; lastParty = $gameParty;
    }
    function install() {
      wrap(window.Game_Variables && Game_Variables.prototype, 'setValue', f => function (id) {
        const was = this._data[id] || 0, r = f.apply(this, arguments), is = this._data[id];
        if (this === window.$gameVariables && !panelOpen() && typeof is === 'number' && typeof was === 'number' && is !== was) moved('v' + id, was, is);
        return r;
      });
      setInterval(() => { try { lookAtParty(); } catch (e) {} }, 1000);
    }

    // ---- what the game looks at most ----
    let use = null, speakers = null, counted = false;
    const add = (kind, id, n = 1) => { id = +id; if (!id) return; const u = use[id] || (use[id] = { read: 0, shown: 0, set: 0 }); u[kind] += n; };
    const scan = (text, kind) => { for (const m of text.matchAll(READ)) add(kind, m[1]); for (const m of text.matchAll(WRITE)) add('set', m[1]); };
    const deep = (v, f) => { if (typeof v === 'string') f(v); else if (v && typeof v === 'object') for (const k in v) deep(v[k], f); };
    const heard = n => { n = String(n || '').replace(/\\[a-z]+(\[[^\]]*\]|<[^>]*>)?/gi, '').trim(); if (n) speakers.add(n); };
    RPMaps.add({
      start() {
        use = {}; speakers = new Set();
        for (const list of [$dataSkills, $dataItems, $dataWeapons, $dataArmors, $dataStates, $dataEnemies, $dataActors, $dataClasses]) for (const o of list || []) if (o) { scan(o.note || '', 'read'); if (o.damage) scan(o.damage.formula || '', 'read'); }
        for (const p of window.$plugins || []) if (p && p.status) deep(p.parameters, s => scan(s, 'read'));
      },
      list(list, always) {
        for (const { code, parameters: a } of list) {
          if (code === 122) { if (!always) for (let i = a[0]; i <= a[1]; i++) add('set', i); if (a[3] === 1) add('read', a[4]); if (a[3] === 4) scan(String(a[4]), 'read'); }
          else if (code === 111) { if (a[0] === 1) { add('read', a[1]); if (a[2] === 1) add('read', a[3]); } if (a[0] === 12) scan(String(a[1]), 'read'); }
          else if (code === 103 || code === 104) add('set', a[0]);
          else if (code === 101) heard(a[4]);
          else if (code === 401 || code === 405 || code === 102) deep(a, s => { scan(s, 'shown'); for (const m of s.matchAll(SPOKEN)) heard(m[1]); });
          else if (code === 355 || code === 655 || code === 356 || code === 357) deep(a, s => scan(s, 'read'));
        }
      },
      map(info, map) { for (const ev of map && map.events || []) for (const p of ev && ev.pages || []) if (p.conditions && p.conditions.variableValid) add('read', p.conditions.variableId); }
    });
    const weight = id => { const u = counted && use[id]; return u ? u.read + u.shown : 0; };
    const usage = id => {
      const u = counted && use[id]; if (!u) return '';
      const list = [['checked', u.read], ['shown', u.shown], ['changed', u.set]].filter(p => p[1]).map(([w, n], i) => `${w} in ${n}${i ? '' : n === 1 ? ' place' : ' places'}`).join(', ');
      return list && list[0].toUpperCase() + list.slice(1);
    };

    // ---- whose they are ----
    const named = who => { const t = tokens(who).map(x => x.toLowerCase()); return ids().filter(id => { const n = $dataSystem.variables[id]; if (!n || !isNumber(id)) return false; const w = wordsIn(n); return t.some(x => w.includes(x) || /[^\u0000-\u024f]/.test(x) && n.toLowerCase().includes(x)); }); };
    function people() {
      const out = [], taken = new Set(), party = $gameParty.allMembers();
      const push = (name, actor) => { const list = named(name); if (!actor && !list.length) return; tokens(name).forEach(t => taken.add(t.toLowerCase())); out.push({ name, actor, ids: list }); };
      party.forEach(a => push(a.name(), a));
      // Many games name values after a role rather than the character's own name.
      for (const [name, word] of ROLES) { const list = ids().filter(id => isNumber(id) && word.test($dataSystem.variables[id] || '')).filter(id => !out.some(o => o.ids.includes(id))); if (list.length) out.push({ name, ids: list }); }
      const others = [];
      for (const n of [...$dataActors.filter(Boolean).map(a => a.name || ''), ...counted ? speakers : []]) for (const t of tokens(n)) if (!taken.has(t.toLowerCase())) { taken.add(t.toLowerCase()); const list = named(t); if (list.length) others.push({ name: t, ids: list }); }
      return [...out, ...others.sort((a, b) => b.ids.length - a.ids.length)];
    }

    // ---- the panel ----
    let view = 'changed', who = null, everything = false, step = null;
    function build(u) {
      const box = u.el('div'), query = u.el('input', { className: 'field', type: 'search', placeholder: 'Name, or the number you see in the game', 'aria-label': 'Find a value by name or number', autocomplete: 'off' });
      const p = t => u.el('p', { textContent: t }), h = t => u.el('h3', { textContent: t });
      const history = v => { const e = owner === $gameVariables && log.get(v.key); return e && e.from !== e.to ? `${e.from} \u2192 ${e.to}, ${ago(e.at)}` : ''; };
      const row = (v, note, share) => {
        const r = u.row(v.name, [v.was, note === undefined ? history(v) || (v.id ? usage(v.id) : '') : note].filter(Boolean).join(' \u00b7 '), u.number(v.get, v.set, v.step || 1, v.name));
        if (share) { const b = u.el('i'); b.style.cssText = `display:block;height:4px;border-radius:2px;margin-top:6px;background:linear-gradient(90deg,var(--cur) ${Math.max(3, share * 100)}%,#ffffff2b 0)`; r.firstChild.append(b); }
        return r;
      };
      // Long lists come in parts, so opening them stays quick.
      const long = (list, make) => {
        const d = u.el('div'); let n = 0;
        const more = () => { const b = d.querySelector('.act'); if (b) b.parentNode.remove(); d.append(...list.slice(n, n += 30).map(make)); if (list.length > n) d.append(u.actions(u.button(`Show more (${list.length - n})`, more))); };
        more(); return d;
      };
      const leftOut = n => everything ? [u.actions(u.button('Hide temporary values', () => { everything = false; draw(); }))] : n ? [p(`${n === 1 ? '1 value that changes' : n + ' values that change'} all the time or only ${n === 1 ? 'holds' : 'hold'} temporary numbers ${n === 1 ? 'is' : 'are'} left out.`), u.actions(u.button('Show everything', () => { everything = true; draw(); }))] : [];
      const plain = id => !SCRATCH.test($dataSystem.variables[id] || '') && !constant('v' + id);
      let waiting = null;
      const wait = () => waiting = p(RPMaps.progress);
      // Show the new results, but never while someone is typing in one of the boxes.
      const refresh = () => { if (box.contains(box.getRootNode().activeElement)) box.addEventListener('focusout', draw, { once: true }); else draw(); };
      const count = () => {
        if (counted) return;
        if (step) RPMaps.unwatch(step);
        const mine = step = () => { if (waiting) waiting.textContent = RPMaps.progress; };
        RPMaps.watch(mine); RPMaps.read().then(() => { counted = true; RPNames.prepare([[...speakers].flatMap(n => [n, ...tokens(n)])]).then(on => { if (on) refresh(); }, () => {}); refresh(); }, () => {}).then(() => RPMaps.unwatch(mine));
      };

      const views = {
        changed() {
          const everyone = {}; everyone.gold = gold; for (const a of $gameParty.allMembers()) for (const s of owned(a, stats(a))) everyone[s.key] = s;
          // A level-up moves every stat at once. The level alone says it, and the rest is under By character.
          const levelled = (k, e) => { const l = k[0] === 'p' && log.get('l' + k.split('-')[1]); return !!l && Math.abs(l.at - e.at) < 1500; };
          const all = owner === $gameVariables ? [...log].filter(([k, e]) => e.from !== e.to && !levelled(k, e) && (k[0] === 'v' ? isNumber(+k.slice(1)) : everyone[k])).sort((a, b) => b[1].at - a[1].at).map(([k]) => k[0] === 'v' ? variable(+k.slice(1)) : everyone[k]) : [];
          const show = all.filter(v => everything || (v.id ? plain(v.id) : !constant(v.key)));
          return [p('Do something in the game, then look here to see which values moved.'), show.length ? long(show, v => row(v, history(v))) : p('Nothing has moved since you opened the game.'), ...leftOut(all.length - show.length)];
        },
        used() {
          if (!counted) return [wait()];
          const all = Object.keys(use).map(Number).filter(id => weight(id) && id < $dataSystem.variables.length && isNumber(id)).sort((a, b) => weight(b) - weight(a)), show = all.filter(id => everything || plain(id));
          if (!all.length) return [p('This game doesn\u2019t check any variables in its events. Its values may be kept by custom code instead. Try Just changed, or search for a number.')];
          return [p('Values the game checks most often come first. Those steer the story.'), long(show, id => row(variable(id), usage(id), weight(id) / weight(show[0]))), ...leftOut(all.length - show.length)];
        },
        who() {
          const list = people(), one = list.find(x => x.name === who) || list[0], pick = u.el('div');
          if (!one) return [counted ? p('There\u2019s nobody in your party, and no value has a character\u2019s name in it.') : wait()];
          pick.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 8px';
          pick.append(...list.slice(0, 40).map(x => { const b = u.button(short(x.name), () => { who = x.name; draw(); }); b.setAttribute('aria-pressed', String(x === one)); if (x === one) b.style.background = 'var(--cur)'; return b; }));
          return [list.length > 1 ? pick : null, h(RPNames.en(one.name) ? `${short(one.name)} (${one.name})` : one.name), counted ? null : wait(),
            ...one.ids.slice().sort((a, b) => weight(b) - weight(a)).map(id => row(variable(id))),
            one.ids.length || !counted ? null : p(`No value has ${short(one.name)} in its name.`),
            ...one.actor ? stats(one.actor).map(s => row(s, history(s))) : []];
        }
      };
      function search(q) {
        const out = [], number = /^[\d.,\s]+%?$/.test(q) ? Number(q.replace(/[,\s%]/g, '')) : NaN, low = q.toLowerCase();
        const seen = id => { const e = owner === $gameVariables && log.get('v' + id); return e ? e.at : 0; }, best = (a, b) => seen(b) - seen(a) || weight(b) - weight(a) || a - b;
        const everyone = [gold, ...$gameParty.allMembers().flatMap(a => owned(a, [...stats(a), ...pools(a)]))];
        if (Number.isFinite(number)) {
          const items = number > 0 ? $gameParty.allItems().filter(i => $gameParty.numItems(i) === number).map(i => ({ key: 'i' + i.id, ...label(i.name), item: true, get: () => $gameParty.numItems(i), set: n => $gameParty.gainItem(i, Math.round(n) - $gameParty.numItems(i)) })) : [];
          const same = [...everyone.filter(v => v.get() === number), ...ids().filter(id => isNumber(id) && (data()[id] || 0) === number && (number || $dataSystem.variables[id])).sort(best).map(variable), ...items];
          out.push(h(`At ${number} right now`));
          if (same.length > 8) out.push(p('To narrow it down, change the number in the game, then search for the new one.'));
          out.push(same.length ? long(same, v => row(v, v.item ? 'How many you have' : undefined)) : p('No value is at this number. The game may work it out from other values.'));
        }
        const hits = [...everyone.filter(v => (v.name + ' ' + (v.was || '')).toLowerCase().includes(low)), ...ids().filter(id => isNumber(id) && (($dataSystem.variables[id] || 'Variable ' + id) + ' ' + RPNames.en($dataSystem.variables[id])).toLowerCase().includes(low)).sort(best).map(variable)];
        if (Number.isFinite(number)) { if (hits.length) out.push(h(`With ${q} in the name`), long(hits, v => row(v))); }
        else out.push(hits.length ? long(hits, v => row(v)) : p('Nothing matches.'));
        return out;
      }

      const chips = u.el('div'); chips.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:10px 0 8px';
      function draw() {
        const q = query.value.trim();
        chips.replaceChildren(...[['changed', 'Just changed'], ['used', 'Used most'], ['who', 'By character']].map(([k, t]) => {
          const b = u.button(t, () => { view = k; query.value = ''; if (k !== 'changed') count(); draw(); }), on = !q && view === k;
          b.style.cssText = 'padding:0 4px;font-size:14.5px;' + (on ? 'background:var(--cur)' : ''); b.setAttribute('aria-pressed', String(on)); return b;
        }));
        box.replaceChildren(...(q ? search(q) : views[view]()).filter(Boolean));
      }
      query.addEventListener('input', draw);
      if (view !== 'changed') count();
      draw(); return [query, chips, box];
    }
    return { install, build };
  };
})();
