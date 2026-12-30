// Two jobs: keep the app working offline, and act as the "disc drive":
// anything under play/<game id>/ is answered from the phone's storage.
importScripts('js/db.js');
const VERSION = 'v8';   // raise this with every change you publish, or phones keep the old files
const SHELL = 'shell-' + VERSION, ENGINES = 'engines-1';   // raise the number when an engine file itself is replaced
const BASE = new URL('./', self.location).pathname;
const SHELL_FILES = [
  './', 'index.html', 'css/app.css', 'js/db.js', 'js/zip.js', 'js/detect.js', 'js/rgssad.js', 'js/codec.js', 'js/editor.js', 'js/ui.js', 'js/app.js', 'vendor/lcf.mjs', 'vendor/dotgothic16-latin-400-normal.woff2',
  'js/import-worker.js', 'engine/overlay.js', 'engine/names.js', 'engine/maps.js', 'engine/gallery.js', 'engine/values.js', 'engine/mvmz.js', 'engine/stage.css',
  'engine/easyrpg/index.html', 'engine/easyrpg/boot.js', 'engine/mkxp/index.html', 'engine/mkxp/boot.js', 'engine/mkxp/pack-worker.js', 'engine/mkxp/cheats.rb', 'engine/mkxp/nostalgist.umd.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-512.png',
  'vendor/lz-string.min.js', 'vendor/pako.umd.min.js', 'vendor/marshal.mjs', 'vendor/ogg-vorbis-decoder.min.js',
  'vendor/libarchive/index.js', 'vendor/libarchive/libarchive.wasm'
];

self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(SHELL).then(c => Promise.all(SHELL_FILES.map(f => c.add(new Request(f, { cache: 'reload' }))))));
});
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if ((k.startsWith('shell-') && k !== SHELL) || (k.startsWith('engines-') && k !== ENGINES)) await caches.delete(k);
  await self.clients.claim();
})()));

const TYPES = {
  html: 'text/html', htm: 'text/html', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm',
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml',
  ogg: 'audio/ogg', m4a: 'audio/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', mp4: 'video/mp4', webm: 'video/webm',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2', txt: 'text/plain', csv: 'text/csv'
};
// PC downloads often ship only one of each pair, while a phone asks for the other.
const SWAPS = [['m4a', 'ogg'], ['ogg', 'm4a'], ['rpgmvm', 'rpgmvo'], ['rpgmvo', 'rpgmvm'], ['m4a_', 'ogg_'], ['ogg_', 'm4a_'], ['mp4', 'webm'], ['webm', 'mp4']];
const ext = p => (/\.([^./]+)$/.exec(p) || ['', ''])[1].toLowerCase();

async function find(id, path) {
  let hit = await RPDB.file(id, path);
  if (hit) return [hit, path];
  const x = ext(path);
  for (const [from, to] of SWAPS) if (x === from) {
    const other = path.slice(0, -from.length) + to;
    if ((hit = await RPDB.file(id, other))) return [hit, other];
  }
  if (/%[0-9a-f]{2}/i.test(path)) {   // some plugins encode names twice
    try { const again = decodeURIComponent(path); if ((hit = await RPDB.file(id, again))) return [hit, again]; } catch (e) {}
  }
  return null;
}

function respond(req, body, type) {
  const size = body.byteLength, head = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-store' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get('range') || '');
  if (m && (m[1] || m[2])) {   // Safari only plays video that supports ranges
    const a = m[1] ? +m[1] : Math.max(0, size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
    if (a >= size) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    return new Response(body.slice(a, b + 1), { status: 206, headers: { ...head, 'Content-Range': `bytes ${a}-${b}/${size}`, 'Content-Length': b - a + 1 } });
  }
  return new Response(body, { headers: { ...head, 'Content-Length': size } });
}

async function gamePage(id, html) {
  const [game, saves] = await Promise.all([RPDB.get('games', id), RPDB.saves(id)]);
  const opts = game.opts || {};
  const boot = { id, base: BASE, title: game.title, engine: game.engine, audio: game.audio, opts, saves: {} };
  for (const k in saves) boot.saves[k] = saves[k].v;
  let texts = '';
  if (opts.desktop) { boot.files = (await RPDB.get('lists', id) || []).map(f => f[0]); texts = `<script src="__rp_fs.js"></script>`; }
  const json = JSON.stringify(boot).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  const inject = `<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<script>window.__RP=${json}</script><script src="${BASE}js/db.js"></script>${texts}<script src="${BASE}engine/overlay.js"></script><script src="${BASE}engine/names.js"></script><script src="${BASE}engine/maps.js"></script><script src="${BASE}engine/gallery.js"></script><script src="${BASE}engine/values.js"></script><script src="${BASE}engine/mvmz.js"></script>`;
  html = html.replace(/<meta[^>]+name=["']?viewport["']?[^>]*>/ig, '');
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, m => m + inject) : inject + html;
}

// Desktop mode: every small text file in the game, as one script (see engine/mvmz.js).
async function textFiles(id) {
  const parts = []; let room = 60e6;
  for (const [p, size] of await RPDB.get('lists', id) || []) {
    if (size > 6e6 || size > room || !/\.(json|txt|csv|xml|ya?ml|ini|md|dat|tsv)$/i.test(p)) continue;
    const f = await RPDB.file(id, p); if (!f) continue;
    room -= size; parts.push(JSON.stringify(RPDB.key(p)) + ':' + JSON.stringify(new TextDecoder().decode(f.d)));
  }
  return new Response('window.__RP_FS={' + parts.join(',') + '};', { headers: { 'Content-Type': TYPES.js + '; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function play(req, url) {
  const rest = url.pathname.slice((BASE + 'play/').length), cut = rest.indexOf('/');
  if (cut < 0) return Response.redirect(url.pathname + '/index.html', 302);
  const id = rest.slice(0, cut);
  let path = rest.slice(cut + 1) || 'index.html';
  try { path = decodeURIComponent(path); } catch (e) {}
  if (path === '__rp_fs.js') return textFiles(id);
  const hit = await find(id, path);
  if (!hit) return new Response('Not in this game: ' + path, { status: 404 });
  const [file, real] = hit, x = ext(real);
  let body = file.d;
  const lower = real.toLowerCase();
  if (lower === 'index.html') return new Response(await gamePage(id, new TextDecoder().decode(body)), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  // Tell our shim the moment the engine's own classes exist.
  if (/^js\/(rpg|rmmz)_(core|managers)\.js$/.test(lower)) {
    const hook = `\n;window.RPHooks&&RPHooks.${lower.includes('_core') ? 'core' : 'managers'}();\n`;
    body = await new Blob([body, hook]).arrayBuffer();
  }
  const type = TYPES[x] || 'application/octet-stream';
  return respond(req, body, /^(text|application\/json)/.test(type) ? type + '; charset=utf-8' : type);
}

// 2000/2003 games: EasyRPG asks for an index first, then for files by their real names.
async function rtpId(test) { for (const g of await RPDB.games()) if (g.engine === 'rtp') { const l = await RPDB.get('lists', g.id) || []; if (l.some(f => test.test(f[0]))) return g.id; } return null; }
const LCF_RTP = /^(chipset|charset)\//i;
async function easyrpg(req, url) {
  const rest = url.pathname.slice((BASE + 'engine/easyrpg/games/').length), id = rest.slice(0, rest.indexOf('/'));
  const path = decodeURIComponent(rest.slice(id.length + 1)), rtp = await rtpId(LCF_RTP);
  if (path === 'index.json') {
    const root = {};
    for (const g of [rtp, id]) for (const [p] of g ? await RPDB.get('lists', g) || [] : []) {
      const parts = p.split('/'), file = parts.pop(), low = s => s.normalize('NFKC').toLowerCase(); let at = root;
      for (const d of parts) at = at[low(d)] || (at[low(d)] = { _dirname: d });
      at[low(file)] = file;
      if (parts.length) at[low(file).replace(/\.[^.]+$/, '')] = file;
    }
    return new Response(JSON.stringify({ metadata: { version: 2 }, cache: root }), { headers: { 'Content-Type': 'application/json' } });
  }
  const f = await RPDB.file(id, path) || (rtp && await RPDB.file(rtp, path));
  return f ? respond(req, f.d, TYPES[ext(path)] || 'application/octet-stream') : new Response('Not in this game', { status: 404 });
}

// XP/VX/Ace needs threads, which browsers only allow on isolated pages.
function isolate(res) {
  if (!res || res.type === 'opaque' || res.status === 0) return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

async function shell(req, url) {
  if (url.pathname.startsWith(BASE + 'engine/easyrpg/games/')) return isolate(await easyrpg(req, url));
  // The big engine files and word lists are fetched the first time a game needs them, then kept across app updates.
  const engine = /^vendor\/names\/\w+\.txt$|^engine\/(easyrpg\/index|mkxp\/mkxp-z_libretro|mkxp\/wqymicrohei)\.(js|wasm|ttf)$/.test(url.pathname.slice(BASE.length));
  const cache = await caches.open(engine ? ENGINES : SHELL);
  const hit = await cache.match(req, { ignoreSearch: true });
  let res = hit;
  if (!res) {
    res = await fetch(req);
    if (engine && res.ok && res.status === 200) await cache.put(url.pathname, res.clone());
  }
  return url.pathname.startsWith(BASE + 'engine/') ? isolate(res) : res;
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || !url.pathname.startsWith(BASE) || e.request.method !== 'GET') return;
  if (url.pathname.startsWith(BASE + 'play/')) e.respondWith(play(e.request, url).catch(err => new Response('Storage error: ' + err.message, { status: 500 })));
  else e.respondWith(shell(e.request, url));
});
