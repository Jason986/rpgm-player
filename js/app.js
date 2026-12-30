// The library: your games, adding new ones, and each game's options.
import { el, sheet, toast, confirmBox } from './ui.js';
import { editData, editSaves } from './editor.js';

const $ = id => document.getElementById(id);
const ENGINE = { mv: 'RPG Maker MV', mz: 'RPG Maker MZ', ace: 'RPG Maker VX Ace', vx: 'RPG Maker VX', xp: 'RPG Maker XP', '2k': 'RPG Maker 2000/2003', rtp: 'Shared graphics and sound (RTP)' };
const size = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 1e6)) + ' MB';
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
const covers = new Map();

function playUrl(g) {
  if (g.engine === '2k') return `engine/easyrpg/index.html?game=${g.id}&test-play`;
  if (/^(xp|vx|ace)$/.test(g.engine)) return `engine/mkxp/index.html?game=${g.id}`;
  return `play/${g.id}/index.html`;
}

async function play(g) {
  if (!navigator.serviceWorker || !navigator.serviceWorker.controller) return toast('The app is still setting up. Close it, open it again and retry.');
  location.replace(playUrl(g));   // nothing to go back to, so a swipe from the screen edge can't leave the game
}

async function draw() {
  const games = (await RPDB.games()).sort((a, b) => (b.played || b.added) - (a.played || a.added));
  $('empty').hidden = games.length > 0 || !$('job').hidden;
  $('games').replaceChildren(...games.map(g => {
    let url = covers.get(g.id);
    if (g.cover && !url) covers.set(g.id, url = URL.createObjectURL(new Blob([g.cover], { type: 'image/jpeg' })));
    const rtp = g.engine === 'rtp', start = () => g.broken ? add(g.id) : play(g);
    return el('li', { className: 'game' },
      rtp ? null : el('button', { className: 'cover', type: 'button', 'aria-label': (g.broken ? 'Update ' : 'Play ') + g.title, onclick: start }, url ? el('img', { src: url, alt: '' }) : el('span', { textContent: g.title })),
      el('div', { className: 'info' }, el('h2', { textContent: g.title }), el('p', { textContent: g.broken ? 'The last update didn\u2019t finish. Your saves are safe.' : `${ENGINE[g.engine]} \u00b7 ${size(g.bytes)}` }),
        el('div', {}, rtp ? null : el('button', { className: 'act main', type: 'button', textContent: g.broken ? 'Update again' : 'Play', onclick: start }), el('button', { className: 'act', type: 'button', textContent: 'Options', onclick: () => options(g) }))));
  }));
  if (navigator.storage && navigator.storage.estimate) { const e = await navigator.storage.estimate(); $('space').textContent = e.quota && games.length ? `Using ${size(e.usage || 0)}. About ${size(e.quota - e.usage)} free for games.` : ''; }
}

function options(g) {
  const s = sheet(g.title), go = (label, note, fn) => el('button', { type: 'button', className: 'row go', onclick: fn }, el('span', {}, label, note ? el('small', { textContent: note }) : null), el('b', { textContent: '\u203a' }));
  const set = (k, v) => { g.opts = { ...g.opts, [k]: v }; return RPDB.patchGame(g.id, { opts: g.opts }); };
  const tog = (label, note, k) => { const b = el('button', { className: 'tog', type: 'button', role: 'switch', 'aria-label': label, 'aria-checked': String(!!g.opts[k]) }); b.onclick = () => { set(k, !g.opts[k]); b.setAttribute('aria-checked', String(!!g.opts[k])); }; return el('div', { className: 'row' }, el('span', {}, label, el('small', { textContent: note })), b); };
  const name = el('input', { className: 'field', value: g.title, 'aria-label': 'Name', async onchange() { g.title = name.value.trim() || g.title; await RPDB.patchGame(g.id, { title: g.title }); draw(); } });
  s.body.append(el('label', { className: 'row' }, el('span', { textContent: 'Name' }), name));
  if (g.engine !== 'rtp') s.body.append(
    go('Saves', 'Edit, back up or add save files', () => editSaves(g)),
    g.broken ? '' : go('Edit game data', 'Items, enemies, characters, maps and more', () => editData(g)),
    go('Update this game', 'Import a newer version and keep your saves', () => { s.close(); add(g.id); }));
  if (/^m[vz]$/.test(g.engine)) s.body.append(tog('Desktop mode', 'Try this if the game stops with an error about \u201crequire\u201d or \u201cprocess\u201d', 'desktop'));
  s.body.append(el('p', { className: 'fine', textContent: `${ENGINE[g.engine]}, ${g.files.toLocaleString()} files, ${size(g.bytes)}` }));
  s.foot.append(el('button', { className: 'act', type: 'button', textContent: 'Delete game', async onclick() {
    if (!await confirmBox(`Delete ${g.title} and its saves from this phone?`, 'Delete game', 'Cancel')) return;
    s.close(); toast('Deleting'); await RPDB.removeGame(g.id); covers.delete(g.id); await draw(); toast('Game deleted');
  } }));
}

// ---- adding games ----
let target = null;
const canPickFolder = 'webkitdirectory' in $('pick-dir');
function add(replace) {
  target = replace || null;
  if (!canPickFolder) return $('pick-file').click();
  const s = sheet(replace ? 'Update game' : 'Add game'), go = (label, note, input) => el('button', { type: 'button', className: 'row go', onclick() { s.close(); input.click(); } }, el('span', {}, label, el('small', { textContent: note })), el('b', { textContent: '\u203a' }));
  s.body.append(go('Choose a download', '.zip, .7z or .rar from the Files app', $('pick-file')), go('Choose a folder', 'A game you already unpacked', $('pick-dir')));
}
for (const id of ['pick-file', 'pick-dir']) $(id).onchange = e => { const files = [...e.target.files]; e.target.value = ''; if (files.length) run(files, target); };

let busy = null;
function run(files, replace) {
  if (busy) return toast('Another game is still being added');
  const bar = $('job-bar'), text = $('job-text'); $('job').hidden = false; $('empty').hidden = true; $('add').disabled = true;
  $('job-title').textContent = replace ? 'Updating game' : 'Adding game'; bar.style.width = '0'; text.textContent = 'Opening'; $('job').scrollIntoView({ block: 'nearest' });
  const w = busy = new Worker('js/import-worker.js', { type: 'module' });
  let info = '', lock = null;
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then(l => lock = l).catch(() => {});
  const end = async () => { w.terminate(); busy = null; if (lock) lock.release().catch(() => {}); $('job').hidden = true; $('add').disabled = false; await draw(); };
  w.onmessage = async ({ data: m }) => {
    if (m.type === 'phase') text.textContent = m.text;
    if (m.type === 'found') { info = `${ENGINE[m.engine]}, ${m.files.toLocaleString()} files, ${size(m.bytes)}`; text.textContent = info; }
    if (m.type === 'progress') { bar.style.width = m.value * 100 + '%'; text.textContent = `${info} \u00b7 ${Math.round(m.value * 100)}%`; }
    if (m.type === 'done') { covers.delete(m.game.id); await end(); toast(`${m.game.title} is ready`); }
    if (m.type === 'error') { await end(); const s = sheet('That didn\u2019t work'); s.body.append(el('p', { textContent: m.text })); }
  };
  w.onerror = async e => { await end(); const s = sheet('That didn\u2019t work'); s.body.append(el('p', { textContent: 'The import stopped: ' + (e.message || 'the phone may have run out of memory') })); };
  w.postMessage({ files, replace });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// ---- start ----
$('add').onclick = () => add();
$('tip').hidden = !ios || installed || sessionStorage.tip === '1';
$('tip-ok').onclick = () => { sessionStorage.tip = '1'; $('tip').hidden = true; };
window.addEventListener('pageshow', e => { if (e.persisted) draw(); });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(e => toast('Offline setup failed: ' + e.message));
RPDB.tidy().catch(() => {}).then(draw).catch(e => toast('Storage isn\u2019t available: ' + e.message));
