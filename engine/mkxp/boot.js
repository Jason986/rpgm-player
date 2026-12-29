// Runs XP, VX and VX Ace games with the mkxp-z engine (inside RetroArch, driven by Nostalgist).
(async function () {
  'use strict';
  const $ = i => document.getElementById(i), id = new URLSearchParams(location.search).get('game'), home = '../../', MOUNT = '/rp/data';
  const status = $('status'), show = (text, value) => {
    status.hidden = false; status.replaceChildren(text);
    if (value !== undefined) { const p = document.createElement('progress'); p.value = value; status.append(p); }
  };
  const contexts = [];
  for (const n of ['AudioContext', 'webkitAudioContext']) if (window[n]) { const Real = window[n]; window[n] = class extends Real { constructor(...a) { super(...a); contexts.push(this); } }; }

  // Overlay buttons are named after keyboard keys. The engine listens for key codes, and its
  // own button list (see input_player1_* below) uses the same keys, so a real keyboard works too.
  const CODES = { ok: 'Enter', cancel: 'Escape', shift: 'ShiftLeft', pageup: 'KeyQ', pagedown: 'KeyW', ctrl: 'ControlLeft', alt: 'AltLeft', tab: 'Tab', space: 'Space', del: 'Delete', up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
  const codeOf = k => CODES[k] || (/^[a-z]$/.test(k) ? 'Key' + k.toUpperCase() : /^\d$/.test(k) ? 'Digit' + k : k.toUpperCase());
  let emu = null, fast = false;
  const press = (k, on) => {
    if (!emu) return;
    const type = on ? 'keydown' : 'keyup', ev = { code: codeOf(k), key: '', target: $('canvas'), preventDefault() {}, stopPropagation() {} };
    for (const h of emu.getEmscripten().JSEvents.eventHandlers) if (h.eventTypeString === type) try { h.eventListenerFunc(ev); } catch (e) { console.warn(e); }
  };
  const worker = new Worker('pack-worker.js');
  const pull = final => worker.postMessage({ cmd: 'pull', id, final });
  let leaving = null;
  const leave = () => { if (leaving) return; const go = () => location.replace(home); if (!emu) return go(); show('Saving'); leaving = go; pull(true); setTimeout(go, 2500); };

  const pad = RPOverlay.create({
    home, press, onExit: leave, onGesture: () => contexts.forEach(c => { if (c.state !== 'running') c.resume().catch(() => {}); }),
    tabs: u => [{ name: 'Cheats', build: () => [
      u.actions(u.button('Open cheat menu', () => { pad.toggle(false); setTimeout(() => { press('f11', true); setTimeout(() => press('f11', false), 250); }, 60); })),
      u.el('p', { textContent: 'The cheat menu opens inside the game: gold, items, levels, healing, no damage, walk through walls, no random battles, win battle, switches, variables and save anywhere. Pressing L and R together opens it too.' }),
      u.toggle('Fast forward', null, () => fast, () => { fast = !fast; emu && emu.sendCommand('FAST_FORWARD'); })
    ] }]
  });

  const fail = (m, why) => { show(m); if (why) console.error(why); };
  let game;
  try { game = await RPDB.get('games', id); } catch (e) { return fail('Storage error: ' + e.message); }
  if (!game) return fail('This game is no longer in your library.');
  document.title = game.title;
  if (!window.crossOriginIsolated) {
    // The first visit after installing can arrive before our service worker does.
    if (!sessionStorage.rpIso) { sessionStorage.rpIso = 1; return location.reload(); }
    return fail('This browser can\u2019t run XP, VX or VX Ace games. It needs iOS 17 or newer.');
  }
  delete sessionStorage.rpIso;
  if (!navigator.storage || !navigator.storage.getDirectory) return fail('XP, VX and VX Ace games can\u2019t run in private browsing. Open the app normally and try again.');

  // The engine draws from a background thread, which Safari has allowed since iOS 17.
  if (!window.OffscreenCanvas || !new OffscreenCanvas(1, 1).getContext('webgl2')) return fail('XP, VX and VX Ace games need iOS 17 or newer. MV, MZ and 2000/2003 games will still work.');

  let ready, failed;
  const prepared = new Promise((ok, no) => { ready = ok; failed = no; });
  let label = 'Loading';
  worker.onerror = e => failed(new Error(e.message || 'The game couldn\u2019t be prepared.'));
  worker.onmessage = ({ data: m }) => {
    if (m.type === 'step') show(label = m.text);
    if (m.type === 'progress') show(label, m.value);
    if (m.type === 'ready') ready(m);
    if (m.type === 'saved' && m.final && leaving) leaving();
    if (m.type === 'error') m.cmd === 'prepare' ? failed(new Error(m.message)) : pad.toast('Saving to your library failed: ' + m.message, [['OK']]);
  };
  worker.postMessage({ cmd: 'prepare', id });

  // The engine explains itself in its log. Keep the end of it, and show crashes from the game's scripts.
  const debug = /[?&]debug/.test(location.search), log = [];
  const said = line => { log.push(line); if (log.length > 300) log.shift(); if (debug) console.log(line); };
  window.RPLog = log;

  // The engine asks for up to 2 GB of address space, which some iPhones refuse. Offer less.
  function memory() {
    for (const mb of [2048, 1536, 1024, 768, 512]) try { return new WebAssembly.Memory({ initial: 2048, maximum: mb * 16, shared: true }); } catch (e) {}
    throw new Error('There isn\u2019t enough free memory. Close other apps and try again.');
  }

  try {
    const info = await prepared;
    show(await caches.match('mkxp-z_libretro.wasm') ? 'Loading the engine' : 'Downloading the engine (44 MB, first time only)');
    // A quick new thread can say "I'm ready" before its creator has set up the flag it uses, which
    // then gets wiped, and the game stays black forever (about one start in four). Hold threads back a moment.
    const js = new Blob([(await (await fetch('mkxp-z_libretro.js')).text())
      .replace('else if(cmd==="run"){', 'else if(cmd==="run"){Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,80);')], { type: 'text/javascript' });
    const off = {};
    for (const k of ['menu_toggle', 'save_state', 'load_state', 'state_slot_decrease', 'state_slot_increase', 'screenshot', 'toggle_fast_forward', 'hold_fast_forward', 'toggle_slowmotion', 'hold_slowmotion',
      'pause_toggle', 'frame_advance', 'reset', 'rewind', 'audio_mute', 'volume_up', 'volume_down', 'shader_next', 'shader_prev', 'cheat_toggle', 'cheat_index_plus', 'cheat_index_minus', 'toggle_fullscreen', 'exit_emulator', 'grab_mouse_toggle', 'game_focus_toggle', 'osk_toggle', 'fps_toggle', 'netplay_player_chat', 'netplay_game_watch', 'desktop_menu_toggle', 'movie_record_toggle']) off['input_' + k] = 'nul';
    let awake; const threads = new Promise(ok => { awake = ok; });
    const e = await Nostalgist.prepare({
      core: { name: 'mkxp-z', js, wasm: new Blob([new Uint8Array(8)]) },
      element: '#canvas', size: { width: 1280, height: 960 },
      emscriptenModule: {
        wasmMemory: memory(),
        // Compiling while it downloads keeps the 43 MB engine from being held in memory twice.
        instantiateWasm: (imports, done) => {
          WebAssembly.instantiateStreaming(fetch('mkxp-z_libretro.wasm'), imports).then(r => done(r.instance, r.module)).catch(err => fail('The engine couldn\u2019t start: ' + err.message, err));
        },
        preRun: [m => { m.ENV.OPFS_MOUNT = MOUNT; }],
        print: said, printErr: said,
        onExit: () => leave(), quit: () => leave(),   // the player chose Quit inside the game
        onRuntimeInitialized: () => awake()   // its worker threads are up; starting sooner hangs it
      },
      retroarchConfig: Object.assign(off, {
        savefile_directory: MOUNT + '/saves', savestate_directory: MOUNT + '/states', system_directory: MOUNT + '/system',
        sort_savefiles_enable: false, sort_savefiles_by_content_enable: false, savefiles_in_content_dir: false, systemfiles_in_content_dir: false,
        input_player1_a: 'enter', input_player1_b: 'escape', input_player1_x: 'shift', input_player1_y: 'a', input_player1_l3: 's', input_player1_r3: 'd',
        input_player1_l: 'q', input_player1_r: 'w', input_player1_l2: 'ctrl', input_player1_r2: 'nul', input_player1_start: 'alt', input_player1_select: 'nul',
        input_player1_up: 'up', input_player1_down: 'down', input_player1_left: 'left', input_player1_right: 'right',
        log_verbosity: true, libretro_log_level: debug ? 0 : 2, frontend_log_level: debug ? 0 : 2, video_smooth: true, video_font_enable: true, fastforward_ratio: 4, rewind_enable: false, run_ahead_enabled: false, menu_enable_widgets: false, load_dummy_on_core_shutdown: false, quit_press_twice: false, audio_latency: 96
      }),
      retroarchCoreConfig: {
        'mkxp-z_saveStateSize': '100',
        // Extra scripts are off unless switched on, by a setting named after the file name in hex.
        ['mkxp-z_preload-' + [...'rp_cheats.rb'].map(c => c.charCodeAt(0).toString(16)).join('')]: 'enabled'
      }
    });
    const M = e.getEmscripten().Module;
    M.arguments = [...(M.arguments || []), `${MOUNT}/games/${info.file}`];
    await threads;
    show(info.wants && !info.kit ? 'This game needs the shared RPG Maker files (RTP). You can try without them, but it may stop with a \u201cfile not found\u201d message.' : '');
    status.hidden = !status.textContent;
    const go = $('go'); go.hidden = false;
    await new Promise(ok => go.addEventListener('click', ok, { once: true }));
    go.hidden = true; show('Starting. This can take a minute the first time.');
    await e.start();
    emu = e; window.RPEmu = e; status.hidden = true; $('canvas').focus();
    contexts.forEach(c => c.resume().catch(() => {}));
    RPDB.patchGame(id, { played: Date.now() }).catch(() => {});
    setInterval(() => pull(), 2500);
    addEventListener('pagehide', () => pull()); document.addEventListener('visibilitychange', () => { if (document.hidden) pull(); });
    if (navigator.wakeLock) navigator.wakeLock.request('screen').catch(() => {});
  } catch (err) { fail(err.message || String(err), err); }
})();
