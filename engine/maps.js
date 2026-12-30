// Reads all of a game's events once, for every part of the cheats panel that has to search them.
(function () {
  'use strict';
  const parts = [], watchers = new Set(); let going = null;
  const tell = t => { RPMaps.progress = t; watchers.forEach(f => f()); };
  async function run() {
    const maps = $dataMapInfos.filter(Boolean); let done = 0;
    parts.forEach(p => p.start());
    const list = (cmds, always) => { if (cmds) parts.forEach(p => p.list(cmds, always)); };   // always: runs over and over by itself
    for (const ce of $dataCommonEvents) if (ce) list(ce.list, ce.trigger === 2);
    for (const t of $dataTroops) for (const p of t && t.pages || []) list(p.list, false);
    const one = async info => {
      let map = null;
      try { const r = await fetch('data/Map' + String(info.id).padStart(3, '0') + '.json'); if (r.ok) map = await r.json(); } catch (e) {}
      if (map) for (const ev of map.events || []) for (const p of ev && ev.pages || []) list(p.list, p.trigger === 4);
      parts.forEach(p => p.map(info, map));
      tell(`Reading the game: ${++done} of ${maps.length} maps`);
    };
    const queue = maps.slice(); await Promise.all(Array.from({ length: 6 }, async () => { while (queue.length) await one(queue.shift()); }));
  }
  window.RPMaps = {
    progress: 'Reading the game',
    add: part => parts.push(part), watch: f => watchers.add(f), unwatch: f => watchers.delete(f),
    get loaded() { return !!(window.$dataMapInfos && window.$dataSystem && window.$dataCommonEvents && window.$dataTroops); },
    read: () => going || (going = run().catch(e => { going = null; tell('The search failed: ' + e.message); throw e; }))
  };
})();
