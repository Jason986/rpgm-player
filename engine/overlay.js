// On-screen gamepad and the slide-up cheat panel. Used by every engine.
// It lives in a shadow root so game styles can't break it, and it swallows its own
// touches so pressing a button never makes the hero walk there.
(function () {
  'use strict';
  const KEYS = {
    up: [38, 'ArrowUp'], down: [40, 'ArrowDown'], left: [37, 'ArrowLeft'], right: [39, 'ArrowRight'],
    ok: [13, 'Enter'], z: [90, 'z', 'KeyZ'], cancel: [27, 'Escape'], x: [88, 'x', 'KeyX'], shift: [16, 'Shift', 'ShiftLeft'],
    ctrl: [17, 'Control', 'ControlLeft'], alt: [18, 'Alt', 'AltLeft'], space: [32, ' ', 'Space'], tab: [9, 'Tab'],
    pageup: [33, 'PageUp'], pagedown: [34, 'PageDown'], backspace: [8, 'Backspace'], del: [46, 'Delete']
  };
  for (let i = 1; i <= 12; i++) KEYS['f' + i] = [111 + i, 'F' + i];
  for (const c of 'abcdefghijklmnopqrstuvwxyz') KEYS[c] = KEYS[c] || [c.toUpperCase().charCodeAt(0), c, 'Key' + c.toUpperCase()];
  for (const c of '0123456789') KEYS[c] = [48 + +c, c, 'Digit' + c];

  function sendKey(name, down) {
    const [keyCode, key, code] = KEYS[name];
    const ev = new KeyboardEvent(down ? 'keydown' : 'keyup', { key, code: code || key, bubbles: true, cancelable: true });
    for (const p of ['keyCode', 'which']) Object.defineProperty(ev, p, { get: () => keyCode });
    (document.querySelector('canvas') || document.body || document).dispatchEvent(ev);
  }

  const el = (tag, props, ...kids) => {
    const n = document.createElement(tag);
    for (const k in props || {}) k === 'on' ? Object.entries(props.on).forEach(([e, f]) => n.addEventListener(e, f)) : k in n ? n[k] = props[k] : n.setAttribute(k, props[k]);
    n.append(...kids.flat().filter(k => k !== null && k !== undefined));
    return n;
  };

  const CSS = `
  :host{all:initial;position:fixed;inset:0;z-index:2147483000;pointer-events:none;font:16px/1.35 -apple-system,system-ui,sans-serif;color:#fff;
    -webkit-user-select:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;
    --win:#1f35b8;--deep:#142377;--line:#fff;--cur:#ff5a4e;--t:env(safe-area-inset-top,0px);--b:env(safe-area-inset-bottom,0px);--l:env(safe-area-inset-left,0px);--r:env(safe-area-inset-right,0px)}
  *{box-sizing:border-box}
  button,input,select{font:inherit;color:inherit;margin:0}
  button{cursor:pointer;touch-action:manipulation}
  .pad{--s:var(--size);--rise:var(--lift);position:absolute;inset:0;opacity:var(--fade,.62)}
  .pad>*{position:absolute;pointer-events:auto;touch-action:none}
  .hide .pad{display:none}
  .dpad{width:calc(var(--s)*2.7);height:calc(var(--s)*2.7);left:calc(var(--l) + 14px);bottom:calc(var(--b) + var(--rise));border-radius:50%;background:#ffffff1c;border:2px solid #ffffff55}
  .dpad i{position:absolute;width:0;height:0;left:50%;top:50%;border:calc(var(--s)*.2) solid transparent;border-bottom-color:#fff;border-top:0;margin:calc(var(--s)*-.1) calc(var(--s)*-.2);
    transform:rotate(var(--a)) translateY(calc(var(--s)*-.96));opacity:.75}
  .dpad.u i:nth-child(1),.dpad.r i:nth-child(2),.dpad.d i:nth-child(3),.dpad.l i:nth-child(4){border-bottom-color:var(--cur);opacity:1}
  .btn{width:var(--s);height:var(--s);border-radius:50%;background:#ffffff1c;border:2px solid #ffffff66;color:#fff;font-weight:700;display:grid;place-items:center;padding:0;font-size:calc(var(--s)*.34)}
  .btn.on{background:var(--cur);border-color:#fff}
  .a{right:calc(var(--r) + 14px);bottom:calc(var(--b) + var(--rise) + var(--s)*1.0)}
  .b{right:calc(var(--r) + 14px + var(--s)*1.12);bottom:calc(var(--b) + var(--rise) + var(--s)*.18)}
  .x{right:calc(var(--r) + 14px + var(--s)*1.12);bottom:calc(var(--b) + var(--rise) + var(--s)*1.55)}
  .sm{height:36px;width:58px;border-radius:18px;font-size:15px}
  .lb{left:calc(var(--l) + 14px);bottom:calc(var(--b) + var(--rise) + var(--s)*2.7 + 14px)}
  .rb{right:calc(var(--r) + 14px);bottom:calc(var(--b) + var(--rise) + var(--s)*2.7 + 14px)}
  .bar{position:absolute;top:calc(var(--t) + 4px);right:calc(var(--r) + 6px);display:flex;gap:6px;pointer-events:auto}
  .bar button{height:40px;min-width:40px;padding:0 13px;border-radius:9px;border:1.5px solid #ffffff80;background:#0b1240b0;font-size:15px;font-weight:600}
  @media(orientation:portrait){.bar{top:auto;bottom:calc(var(--b) + 6px);left:0;right:0;justify-content:center}}
  @media(orientation:landscape){.pad{--s:min(var(--size),13.4vh);--rise:calc(var(--lift) - 34px);--l:max(0px,calc(env(safe-area-inset-left,0px) - 36px));--r:max(0px,calc(env(safe-area-inset-right,0px) - 36px))}
    .bar{right:6px;gap:5px}.bar button{padding:0 9px;font-size:13px;height:38px}}
  .sheet{position:absolute;left:0;right:0;bottom:0;margin:auto;max-width:720px;height:min(74%,640px);pointer-events:auto;display:flex;flex-direction:column;
    background:linear-gradient(var(--win),var(--deep));border:3px solid var(--line);border-bottom:0;border-radius:14px 14px 0 0;box-shadow:inset 0 0 0 2px #00000040;padding-bottom:var(--b)}
  @media(orientation:landscape){.sheet{height:calc(100% - 10px);max-width:680px}}
  .sheet[hidden]{display:none}
  .tabs{display:flex;gap:2px;overflow-x:auto;padding:8px 8px 0;border-bottom:2px solid #ffffff40;flex:none;scrollbar-width:none}
  .tabs button{flex:none;min-height:44px;padding:0 13px;border:0;background:none;font-weight:600;opacity:.75;border-bottom:4px solid transparent}
  .tabs button[aria-selected=true]{opacity:1;border-color:var(--cur)}
  .tabs .close{margin-left:auto;position:sticky;right:-8px;background:var(--win);opacity:1;padding:0 16px}
  .body{flex:1;overflow-y:auto;overscroll-behavior:contain;padding:12px 14px 20px;-webkit-overflow-scrolling:touch;touch-action:pan-y}
  .row{display:flex;align-items:center;gap:10px;min-height:52px;border-bottom:1px solid #ffffff2b;padding:6px 0}
  .row>span:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
  .row small{display:block;opacity:.8;font-size:13px}
  .act{min-height:44px;padding:0 14px;border:2px solid #fff;border-radius:9px;background:#0b124055;font-weight:600}
  .act:active{background:var(--cur)}
  .acts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:9px;margin:4px 0 12px}
  .tog{width:58px;height:34px;border-radius:17px;border:2px solid #fff;background:#0b1240;position:relative;flex:none;padding:0}
  .tog::after{content:"";position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:50%;background:#fff;transition:left .12s}
  .tog[aria-checked=true]{background:var(--cur)}.tog[aria-checked=true]::after{left:27px}
  .step{display:flex;align-items:center;gap:4px;flex:none}
  .step button{width:44px;height:44px;border-radius:9px;border:2px solid #fff;background:#0b124055;font-size:20px;font-weight:700;padding:0}
  .field,.step input{height:44px;border-radius:9px;border:2px solid #ffffffb0;background:#0b1240;padding:0 10px;font-size:16px;-webkit-user-select:text;user-select:text;width:100%}
  .field::placeholder{color:#fff;opacity:.7}
  .step input{width:92px;text-align:center;font-variant-numeric:tabular-nums}
  select.field{appearance:none}
  h3{font-size:17px;margin:16px 0 4px}h3:first-child{margin-top:2px}
  p{margin:6px 0 10px}
  .keys{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:6px}
  .keys button{min-height:44px;border-radius:8px;border:1.5px solid #ffffff90;background:#0b124055;padding:0}
  .toast{position:absolute;top:calc(var(--t) + 10px);left:12px;right:12px;margin:auto;max-width:520px;background:#0b1240f0;border:2px solid #fff;border-radius:10px;padding:10px 14px;pointer-events:auto;font-size:15px}
  .toast button{margin:8px 8px 0 0}
  .ask{position:absolute;inset:0;pointer-events:auto;touch-action:none;display:grid;place-items:center;padding:16px;background:#000000a6}
  .ask[hidden]{display:none}
  .ask>div{width:min(100%,360px);padding:16px 18px;border:3px solid var(--line);border-radius:14px;background:linear-gradient(var(--win),var(--deep))}
  .ask p{margin:4px 0 14px}.ask .acts{margin:0;grid-template-columns:1fr 1fr}
  button:focus-visible,input:focus-visible,select:focus-visible{outline:3px solid var(--cur);outline-offset:2px}
  @media(prefers-reduced-motion:reduce){*{transition:none!important}}`;

  const PREF = 'rp-pad';
  const realStore = (() => { try { return window.localStorage; } catch (e) { return null; } })();
  const pref = Object.assign({ size: 62, fade: 62, hidden: false, rise: 58 }, (() => { try { return JSON.parse(realStore.getItem(PREF)) || {}; } catch (e) { return {}; } })());
  const savePref = () => { try { realStore.setItem(PREF, JSON.stringify(pref)); } catch (e) {} };

  // ---- building blocks for panels ----
  const ui = {
    el,
    row: (label, note, ...ctl) => el('div', { className: 'row' }, el('span', {}, label, note ? el('small', { textContent: note }) : null), ...ctl),
    toggle(label, note, get, set) {
      const b = el('button', { className: 'tog', role: 'switch', type: 'button', 'aria-label': label, 'aria-checked': String(!!get()), on: { click() { set(!get()); b.setAttribute('aria-checked', String(!!get())); } } });
      return ui.row(label, note, b);
    },
    button: (label, fn) => el('button', { className: 'act', type: 'button', textContent: label, on: { click: fn } }),
    actions: (...b) => el('div', { className: 'acts' }, ...b),
    number(get, set, step = 1, label = 'Value') {
      const i = el('input', { type: 'text', inputMode: 'numeric', value: String(get()), 'aria-label': label, on: {
        change() { const n = Number(i.value.replace(/[^\d.-]/g, '')); if (Number.isFinite(n)) set(n); i.value = String(get()); }, focus() { i.select(); } } });
      const nudge = d => () => { set(Number(get()) + d); i.value = String(get()); };
      return el('span', { className: 'step' }, el('button', { type: 'button', textContent: '\u2212', 'aria-label': 'Less ' + label, on: { click: nudge(-step) } }), i, el('button', { type: 'button', textContent: '+', 'aria-label': 'More ' + label, on: { click: nudge(step) } }));
    },
    // A searchable list that only builds the rows on screen-ish (first 60 matches).
    search(items, placeholder, build) {
      const list = el('div'), q = el('input', { className: 'field', type: 'search', placeholder, 'aria-label': placeholder, autocomplete: 'off' });
      const draw = () => {
        const t = q.value.trim().toLowerCase(), hits = items.filter(i => !t || (i.id + ' ' + i.name + ' ' + (i.was || '')).toLowerCase().includes(t));
        list.replaceChildren(...hits.slice(0, 60).map(build), hits.length > 60 ? el('p', { textContent: `${hits.length - 60} more. Type to narrow it down.` }) : '', hits.length ? '' : el('p', { textContent: 'Nothing matches.' }));
      };
      q.addEventListener('input', draw); draw();
      return el('div', {}, q, list);
    }
  };

  function create(cfg) {
    const host = el('div', { id: 'rp-overlay' }), root = host.attachShadow({ mode: 'open' });
    const wrap = el('div'), press = cfg.press || sendKey, held = new Set();
    const map = Object.assign({ a: 'ok', b: 'cancel', x: 'shift', l: 'pageup', r: 'pagedown' }, cfg.map);
    // Games only look at which keys are down once per frame, so a quick tap in a slow scene could
    // start and end unseen. Every press and release is kept until the game has had a look at it.
    const lanes = {};
    const seen = l => { const ms = performance.now() - l.at; return ms > 1200 || (cfg.frames ? ms > 30 && cfg.frames() > l.frame : ms > 80); };
    const run = (k, l) => {
      while (l.next.length && !l.timer) {
        if (!seen(l)) { l.timer = setTimeout(() => { l.timer = 0; run(k, l); }, 10); return; }
        press(k, l.next.shift()); l.at = performance.now(); l.frame = cfg.frames ? cfg.frames() : 0;
      }
    };
    const setKey = (k, on) => {
      if (on === held.has(k)) return;
      on ? held.add(k) : held.delete(k);
      const l = lanes[k] || (lanes[k] = { next: [], at: -1e4, frame: -1, timer: 0 });
      l.next.push(on); run(k, l);
    };

    const dpad = el('div', { className: 'dpad', 'aria-hidden': 'true' }, ...[0, 90, 180, 270].map(a => { const i = el('i'); i.style.setProperty('--a', a + 'deg'); return i; }));
    const steer = e => {
      const b = dpad.getBoundingClientRect(), dx = e.clientX - b.left - b.width / 2, dy = e.clientY - b.top - b.height / 2;
      const dead = Math.hypot(dx, dy) < b.width * .12, ax = Math.abs(dx), ay = Math.abs(dy);
      // Four-way with a little overlap, so diagonals work but straight lines stay straight.
      const h = !dead && ax > ay * .5, v = !dead && ay > ax * .5;
      const on = { up: v && dy < 0, down: v && dy > 0, left: h && dx < 0, right: h && dx > 0 };
      for (const k in on) { setKey(k, on[k]); dpad.classList.toggle(k[0], on[k]); }
    };
    let dp = null;
    const drop = e => { if (e.pointerId !== dp) return; dp = null; for (const k of ['up', 'down', 'left', 'right']) { setKey(k, false); dpad.classList.remove(k[0]); } };
    dpad.addEventListener('pointerdown', e => { dp = e.pointerId; try { dpad.setPointerCapture(dp); } catch (x) {} steer(e); });
    dpad.addEventListener('pointermove', e => { if (e.pointerId === dp) steer(e); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) dpad.addEventListener(t, drop);

    const btn = (cls, label, name) => {
      const b = el('button', { className: 'btn ' + cls, type: 'button', textContent: label, 'aria-label': name });
      const k = map[cls.split(' ').pop()[0]];
      const set = on => { b.classList.toggle('on', on); setKey(k, on); };
      b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId); } catch (x) {} set(true); });
      for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(false));
      return b;
    };
    const pad = el('div', { className: 'pad' }, dpad, btn('a', 'A', 'A, confirm'), btn('b', 'B', 'B, cancel or menu'), btn('x', 'X', 'X, dash'), btn('sm lb', 'L', 'L, previous'), btn('sm rb', 'R', 'R, next'));
    pad.children[4].classList.add('l'); pad.children[5].classList.add('r');
    pad.addEventListener('touchstart', e => e.preventDefault(), { passive: false });
    pad.addEventListener('contextmenu', e => e.preventDefault());

    const sheet = el('section', { className: 'sheet', hidden: true, role: 'dialog', 'aria-label': 'Cheats and settings' });
    const tabs = el('nav', { className: 'tabs' }), body = el('div', { className: 'body' });
    sheet.append(tabs, body);
    let current = 0;
    const padTab = { name: 'Controls', build: () => [
      ui.toggle('Show buttons', 'Turn off if you use a controller or tap to move', () => !pref.hidden, v => { pref.hidden = !v; apply(); }),
      ui.row('Button size', null, ui.number(() => pref.size, v => { pref.size = Math.max(40, Math.min(96, v)); apply(); }, 4, 'button size')),
      ui.row('Button height', 'Moves them up or down', ui.number(() => pref.rise, v => { pref.rise = Math.max(0, Math.min(300, v)); apply(); }, 10, 'button height')),
      ui.row('Visibility %', null, ui.number(() => pref.fade, v => { pref.fade = Math.max(10, Math.min(100, v)); apply(); }, 10, 'visibility')),
      el('h3', { textContent: 'Press a keyboard key' }), el('p', { textContent: 'For games with extra hotkeys. The panel closes and the key is pressed once.' }),
      el('div', { className: 'keys' }, ...['ctrl', 'alt', 'tab', 'space', 'del', ...'abcdefghijklmnopqrstuvwxyz0123456789', ...Array.from({ length: 12 }, (_, i) => 'f' + (i + 1))].map(k =>
        el('button', { type: 'button', textContent: k.length > 1 ? k[0].toUpperCase() + k.slice(1) : k.toUpperCase(), on: { click() { toggle(false); setKey(k, true); setKey(k, false); } } })))
    ] };
    const allTabs = () => [...(typeof cfg.tabs === 'function' ? cfg.tabs(ui) : cfg.tabs || []), padTab];
    function draw() {
      const list = allTabs(); if (current >= list.length) current = 0;
      tabs.replaceChildren(...list.map((t, i) => el('button', { type: 'button', role: 'tab', 'aria-selected': String(i === current), textContent: t.name, on: { click() { current = i; draw(); } } })),
        el('button', { className: 'close', type: 'button', textContent: 'Close', on: { click: () => toggle(false) } }));
      let content;
      try { content = list[current].build(); } catch (e) { content = [el('p', { textContent: 'This part isn\u2019t available right now: ' + e.message })]; }
      body.replaceChildren(...[content].flat().filter(Boolean)); body.scrollTop = 0;
    }
    function toggle(on) {
      sheet.hidden = !on; pad.style.display = on ? 'none' : '';
      if (on) { for (const k of [...held]) setKey(k, false); draw(); }
      if (cfg.onPanel) cfg.onPanel(on);
    }
    // Leaving drops whatever wasn't saved, so a stray tap on Library isn't enough. The question sits
    // away from that button and ignores the first moment, so a double tap can't answer it either.
    const lost = el('p'); let asked = 0;
    const ask = el('div', { className: 'ask', hidden: true, role: 'alertdialog', 'aria-label': 'Leave the game?' }, el('div', {},
      el('h3', { textContent: 'Leave the game?' }), lost,
      ui.actions(ui.button('Keep playing', () => question(false)), ui.button('Leave game', () => { if (performance.now() - asked > 450) cfg.onExit ? cfg.onExit() : location.replace(cfg.home); }))));
    function question(on) {
      ask.hidden = !on; pad.style.display = on || !sheet.hidden ? 'none' : '';
      if (on) {
        for (const k of [...held]) setKey(k, false);
        const at = cfg.savedAt ? cfg.savedAt() : null, min = Math.floor((Date.now() - at) / 60000);
        lost.textContent = 'Anything since your last save will be lost.' + (at === null ? '' : !at ? ' You haven\u2019t saved since opening it.' : ` You last saved ${min < 1 ? 'less than a minute' : min === 1 ? 'a minute' : min < 120 ? min + ' minutes' : Math.floor(min / 60) + ' hours'} ago.`);
        asked = performance.now();
      }
      if (cfg.onPanel) cfg.onPanel(on || !sheet.hidden);
    }
    const bar = el('div', { className: 'bar' },
      el('button', { type: 'button', textContent: 'Cheats', on: { click: () => toggle(sheet.hidden) } }),
      el('button', { type: 'button', textContent: 'Library', on: { click: () => question(true) } }));

    function apply() {
      wrap.style.setProperty('--size', pref.size + 'px'); wrap.style.setProperty('--fade', pref.fade / 100); wrap.style.setProperty('--lift', pref.rise + 'px');
      wrap.classList.toggle('hide', pref.hidden); savePref();
    }
    apply();
    root.append(el('style', { textContent: CSS }), wrap); wrap.append(pad, bar, sheet, ask);
    for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'mousemove', 'mouseup', 'click', 'dblclick', 'wheel', 'pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'keypress'])
      host.addEventListener(t, e => e.stopPropagation(), { passive: true });

    // iOS only lets sound start when a finger lifts, not when it lands.
    if (cfg.onGesture) for (const t of ['touchend', 'pointerup', 'click']) host.addEventListener(t, () => cfg.onGesture(), { passive: true });

    const attach = () => { (document.body || document.documentElement).append(host); };
    document.body ? attach() : document.addEventListener('DOMContentLoaded', attach);
    window.addEventListener('blur', () => { for (const k of [...held]) setKey(k, false); });

    let note = null;
    return {
      host, toggle, redraw: draw,
      // The same page again where it was, but not under someone who is typing.
      refresh() { if (sheet.hidden || root.activeElement && root.activeElement.tagName === 'INPUT') return; const at = body.scrollTop; draw(); body.scrollTop = at; }, get open() { return !sheet.hidden; },
      toast(message, buttons = [], ms = 0) {
        if (note) note.remove();
        note = el('div', { className: 'toast', role: 'status' }, message, buttons.length ? el('div', {}, ...buttons.map(([t, f]) => ui.button(t, () => { note && note.remove(); note = null; f && f(); }))) : null);
        wrap.append(note); const mine = note;
        if (ms) setTimeout(() => mine.remove(), ms);
      }
    };
  }

  window.RPOverlay = { create, ui, sendKey, KEYS };
})();
