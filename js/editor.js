// The editor sheet: browse a game's database or a save file and change values.
import { open, openSave, hintFor, kids, leaf, show, parse, nameOf, findClass, child, listOf } from './codec.js';
import { el, sheet, toast, confirmBox } from './ui.js';

const FRIENDLY = { actors: 'Characters', items: 'Items', weapons: 'Weapons', armors: 'Armor', skills: 'Skills', enemies: 'Enemies', troops: 'Enemy groups', states: 'Status effects', classes: 'Classes',
  system: 'Game settings', commonevents: 'Common events', tilesets: 'Tilesets', animations: 'Animations', mapinfos: 'Map list', areas: 'Areas', scripts: 'Scripts', plugins: 'Plugins', rpg_rt: 'Database' };
const base = p => p.replace(/^.*\//, '').replace(/\.[^.]+$/, '');
const input = (value, type, set) => {
  if (type === 'bool') { const b = el('button', { className: 'tog', type: 'button', role: 'switch', 'aria-checked': String(!!value) }); b.onclick = () => { value = !value; b.setAttribute('aria-checked', String(value)); set(value); }; return b; }
  const i = el(type === 'text' && String(value).length > 40 ? 'textarea' : 'input', { className: 'field ' + type, value: String(value), autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
  if (type === 'number') i.inputMode = 'decimal';
  i.onchange = () => { try { set(i.value); i.removeAttribute('aria-invalid'); } catch (e) { i.setAttribute('aria-invalid', 'true'); toast(e.message); } };
  return i;
};
const field = (label, value, type, set, note) => { const c = input(value, type, set); c.setAttribute('aria-label', label); return el('label', { className: 'row' + (type === 'text' && String(value).length > 24 ? ' tall' : '') }, el('span', {}, label, note ? el('small', { textContent: note }) : null), c); };

// Generic tree browser. `path` is a list of {label, value}.
function tree(host, file, title, onDirty, quick) {
  const path = [{ label: title, value: file.root }];
  const draw = () => {
    const here = path[path.length - 1], items = kids(here.value), many = items.length > 40, list = el('div');
    const crumbs = el('nav', { className: 'crumbs' }, ...path.map((p, i) => el('button', { type: 'button', textContent: p.label, disabled: i === path.length - 1, onclick() { path.length = i + 1; draw(); } })));
    const fill = q => {
      const rows = [];
      for (const k of items) {
        const v = k.get(), kind = leaf(v), name = kind ? '' : nameOf(v);
        if (q && !(k.label + ' ' + name + ' ' + (kind && kind !== 'binary' ? show(v) : '')).toLowerCase().includes(q)) continue;
        if (Array.isArray(here.value) && v === null) continue;
        if (rows.length >= 150) { rows.push(el('p', { textContent: 'Showing the first 150. Search to find the rest.' })); break; }
        if (kind === 'null' || kind === 'binary') rows.push(el('div', { className: 'row dim' }, el('span', { textContent: k.label }), el('span', { textContent: kind === 'null' ? 'empty' : 'can\u2019t be edited' })));
        else if (kind) rows.push(file.readonly ? el('div', { className: 'row' }, el('span', { textContent: k.label }), el('span', { textContent: String(show(v)) })) : field(k.label, show(v), kind, x => { k.set(parse(k.get(), x)); onDirty(); }));
        else { const n = kids(v).length; rows.push(el('button', { type: 'button', className: 'row go', onclick() { path.push({ label: name || k.label, value: v }); draw(); } }, el('span', {}, name || k.label, el('small', { textContent: name ? '#' + k.label : `${n} ${n === 1 ? 'value' : 'values'}` })), el('b', { textContent: '\u203a' }))); }
      }
      list.replaceChildren(...rows, rows.length ? '' : el('p', { textContent: q ? 'Nothing matches.' : 'This list is empty.' }));
    };
    const q = many ? el('input', { className: 'field', type: 'search', placeholder: 'Search this list', 'aria-label': 'Search this list', oninput() { fill(q.value.trim().toLowerCase()); } }) : null;
    host.replaceChildren(...(path.length > 1 ? [crumbs] : []), ...(file.readonly ? [el('p', { textContent: 'View only: this file can\u2019t be rebuilt exactly, so editing it could break the game.' })] : []), ...(path.length === 1 && quick ? quick : []), ...(q ? [q] : []), list);
    fill(''); host.scrollTop = 0;
  };
  draw();
}

async function editSheet(title, file, save, quick, extra) {
  let dirty = false;
  const s = sheet(title, { async canClose() { return !dirty || confirmBox('Leave without saving your changes?', 'Leave', 'Keep editing'); } });
  const btn = el('button', { className: 'act main', type: 'button', textContent: 'Save changes', disabled: true, async onclick() {
    btn.disabled = true;
    try { await save(file.encode()); dirty = false; toast('Changes saved'); } catch (e) { btn.disabled = false; toast('Couldn\u2019t save: ' + e.message); }
  } });
  const mark = () => { dirty = true; btn.disabled = false; };
  s.foot.append(...(extra ? extra(s, () => { dirty = false; }) : []), ...(file.readonly ? [] : [btn]));
  tree(s.body, file, title, mark, quick ? quick(mark) : null);
}

// ---- Game database ----
export async function editData(game) {
  const s = sheet('Edit game data'); s.body.append(el('p', { textContent: 'Reading files\u2026' }));
  const list = await RPDB.get('lists', game.id) || [], edited = new Set(await RPDB.editKeys(game.id)), hint = await hintFor(game.engine === '2k' ? game.id : null);
  const re = game.engine === '2k' ? /^[^/]+\.(ldb|lmt|lmu)$/i : /^data\/[^/]+\.(json|r[xv]data2?)$/i;
  const files = list.map(f => f[0]).filter(p => re.test(p) && !/scripts\.r/i.test(p));
  let maps = {};
  try { const m = files.find(p => /mapinfos\./i.test(p)); if (m) { const f = await open(m, (await RPDB.file(game.id, m)).d, hint); for (const k of kids(f.root)) maps[+k.label] = nameOf(k.get()); } } catch (e) {}
  const label = p => { const b = base(p), m = /^map0*(\d+)$/i.exec(b); return m ? [`Map ${m[1]}`, maps[+m[1]] || ''] : [FRIENDLY[b.toLowerCase()] || b, '']; };
  const rows = files.map(p => ({ p, l: label(p) })).sort((a, b) => /^map \d/i.test(a.l[0]) - /^map \d/i.test(b.l[0]) || a.l[0].localeCompare(b.l[0], undefined, { numeric: true }));
  const out = el('div'), q = el('input', { className: 'field', type: 'search', placeholder: 'Search files and map names', 'aria-label': 'Search files and map names', oninput: () => draw() });
  const draw = () => { const t = q.value.trim().toLowerCase(); out.replaceChildren(...rows.filter(r => (r.l.join(' ') + r.p).toLowerCase().includes(t)).slice(0, 200).map(r =>
    el('button', { type: 'button', className: 'row go', onclick: () => go(r) }, el('span', {}, r.l[0] + (r.l[1] ? ': ' + r.l[1] : ''), el('small', { textContent: r.p + (edited.has(RPDB.key(r.p)) ? ' \u00b7 changed by you' : '') })), el('b', { textContent: '\u203a' })))); };
  async function go(r) {
    try {
      const f = await open(r.p, (await RPDB.file(game.id, r.p)).d, hint), key = [game.id, RPDB.key(r.p)];
      editSheet(r.l[1] || r.l[0], f, async b => { const d = b.buffer.byteLength === b.length ? b.buffer : b.slice().buffer; await RPDB.put('edits', { p: r.p, d }, key); edited.add(key[1]); await RPDB.patchGame(game.id, { dirty: Date.now() }); draw(); }, null,
        (s2, clean) => edited.has(key[1]) ? [el('button', { className: 'act', type: 'button', textContent: 'Restore original', async onclick() { if (!await confirmBox('Undo all your changes to this file?', 'Restore original', 'Cancel')) return; await RPDB.del('edits', key); edited.delete(key[1]); await RPDB.patchGame(game.id, { dirty: Date.now() }); clean(); s2.close(); draw(); toast('Original restored'); } })] : []);
    } catch (e) { toast('Couldn\u2019t open this file: ' + e.message); }
  }
  s.body.replaceChildren(el('p', { textContent: 'Your changes sit on top of the original files, so you can always restore them. They apply the next time you start the game.' }), q, out); draw();
  if (!files.length) s.body.append(el('p', { textContent: 'No editable data files were found.' }));
}

// ---- Saves ----
const data = (v, ...names) => { for (const n of names) { const c = v && child(v, n); if (c) return c; } return null; };
async function names(game, file) {
  try { const f = await RPDB.file(game.id, file); return f ? (await open(file, f.d)).root : null; } catch (e) { return null; }
}
async function quickSave(game, file) {
  const mvz = game.engine === 'mv' || game.engine === 'mz', ext = { ace: 'rvdata2', vx: 'rvdata', xp: 'rxdata' }[game.engine];
  if (!mvz && !ext) return null;
  const get = n => names(game, 'Data/' + n + '.' + (mvz ? 'json' : ext)), sys = await get('System');
  return mark => {
    const party = findClass(file.root, 'Game_Party'), actors = findClass(file.root, 'Game_Actors'), sw = findClass(file.root, 'Game_Switches'), va = findClass(file.root, 'Game_Variables'), out = [];
    const num = (label, c, note) => c && leaf(c.get()) === 'number' && out.push(field(label, show(c.get()), 'number', x => { c.set(parse(c.get(), x)); mark(); }, note));
    const f = n => mvz ? ['_' + n] : [n];
    if (party) { out.push(el('h3', { textContent: 'Quick edits' })); num('Gold', data(party, ...f('gold'))); }
    const people = actors && data(actors, ...f('data')), list = people && listOf(people.get());
    for (const a of (list || []).filter(a => a && typeof a === 'object')) {
      const n = data(a, ...f('name')); out.push(el('h3', { textContent: n ? String(show(n.get())) : 'Character' }));
      for (const [l, k] of [['Level', 'level'], ['HP', 'hp'], ['MP', 'mp'], ['SP', 'sp']]) num(l, data(a, ...f(k)));
    }
    const table = (title, obj, sysKeys) => {
      const d = obj && data(obj, ...f('data')), vals = d && listOf(d.get()); if (!vals) return;
      const nm = sys && data(sys, ...sysKeys), labels = nm && listOf(nm.get()) || [];
      const box = el('div'), q = el('input', { className: 'field', type: 'search', placeholder: 'Search ' + title.toLowerCase(), 'aria-label': 'Search ' + title.toLowerCase(), oninput: () => fill() });
      const fill = () => { const t = q.value.trim().toLowerCase(); let n = 0; const rows = [];
        for (let i = 1; i < Math.max(vals.length, labels.length) && n < 60; i++) { const l = String(show(labels[i] === undefined ? '' : labels[i]) || ''); if (!l && vals[i] == null) continue; if (t && !(i + ' ' + l).toLowerCase().includes(t)) continue; n++;
          const isSw = title === 'Switches', v = vals[i] ?? (isSw ? false : 0), k = leaf(v); if (k === 'number' || k === 'bool' || k === 'text') rows.push(field(l || `${title.slice(0, -1)} ${i}`, show(v), k, x => { while (vals.length <= i) vals.push(null); vals[i] = parse(v, x); mark(); }, '#' + i)); }
        box.replaceChildren(...rows, rows.length ? '' : el('p', { textContent: 'Nothing matches.' })); };
      fill(); out.push(el('details', {}, el('summary', { textContent: title }), q, box));
    };
    table('Switches', sw, ['switches']); table('Variables', va, ['variables']);
    if (out.length) out.push(el('h3', { textContent: 'Everything in this save' }));
    return out;
  };
}

const slot = n => { const m = /(\d+)/.exec(n); return /global/i.test(n) ? 'Save list' : /config/i.test(n) ? 'Options' : m ? 'Save ' + Number(m[1]) : n; };
const PC = { mv: k => k.replace(/^RPG File(\d+)$/, 'file$1.rpgsave').replace(/^RPG Global$/, 'global.rpgsave').replace(/^RPG Config$/, 'config.rpgsave'), mz: k => k + '.rmmzsave' };
export async function listSaves(game) { return Object.entries(await RPDB.saves(game.id)).filter(([k]) => ({ mv: /^RPG (File\d+|Global|Config)$/, mz: /^(file\d+|global|config)$/ }[game.engine] || /./).test(k)).map(([k, s]) => ({ key: k, ...s })).sort((a, b) => a.key.localeCompare(b.key, undefined, { numeric: true })); }

export async function editSaves(game) {
  const s = sheet('Saves');
  const pick = el('input', { type: 'file', multiple: true, hidden: true, async onchange() {
    let n = 0;
    for (const f of pick.files) {
      const k = RPDetect.saveName('save/' + f.name, { engine: game.engine, root: '' }) || (/\.(rxdata|rvdata2?|lsd)$/i.test(f.name) ? f.name : null);
      if (!k) { toast(f.name + ' isn\u2019t a save for this kind of game'); continue; }
      await RPDB.putSave(game.id, k, /^m[vz]$/.test(game.engine) ? await f.text() : await f.arrayBuffer()); n++;
    }
    pick.value = ''; if (n) toast(n === 1 ? 'Save added' : n + ' saves added'); draw();
  } });
  async function draw() {
    const all = await listSaves(game);
    s.body.replaceChildren(all.length ? '' : el('p', { textContent: 'No saves yet. Save inside the game, or add save files from a PC.' }), ...all.map(v => el('button', { type: 'button', className: 'row go', async onclick() {
      try {
        const f = await openSave(game.engine, v.key, v.v, game.id), q = await quickSave(game, f);
        editSheet(slot(v.key), f, async out => { await RPDB.putSave(game.id, v.key, out instanceof Uint8Array ? out.slice().buffer : out); draw(); }, q,
          (s2, clean) => [el('button', { className: 'act', type: 'button', textContent: 'Delete save', async onclick() { if (!await confirmBox(`Delete ${slot(v.key)}? This can\u2019t be undone.`, 'Delete save', 'Cancel')) return; await RPDB.delSave(game.id, v.key); clean(); s2.close(); draw(); } })]);
      } catch (e) { toast('Couldn\u2019t open this save: ' + e.message); }
    } }, el('span', {}, slot(v.key), el('small', { textContent: new Date(v.t).toLocaleString() })), el('b', { textContent: '\u203a' }))));
  }
  s.foot.append(pick, el('button', { className: 'act', type: 'button', textContent: 'Add save files', onclick: () => pick.click() }), el('button', { className: 'act', type: 'button', textContent: 'Back up saves', async onclick() {
    const all = await listSaves(game); if (!all.length) return toast('There are no saves to back up');
    const parts = [], w = RPZip.writer(async b => parts.push(b.slice()));
    for (const v of all) await w.add('save/' + (PC[game.engine] ? PC[game.engine](v.key) : v.key), typeof v.v === 'string' ? new TextEncoder().encode(v.v) : new Uint8Array(v.v));
    await w.end();
    const file = new File(parts, game.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim() + ' saves.zip', { type: 'application/zip' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) navigator.share({ files: [file] }).catch(() => {});
    else { const a = el('a', { href: URL.createObjectURL(file), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  } }));
  draw();
}
