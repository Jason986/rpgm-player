// Small DOM helpers for the library page.
export const el = (tag, props, ...kids) => {
  const n = document.createElement(tag);
  for (const k in props || {}) k in n ? n[k] = props[k] : n.setAttribute(k, props[k]);
  n.append(...kids.flat().filter(k => k !== null && k !== undefined && k !== false));
  return n;
};
export function toast(message) {
  const t = document.getElementById('toast'); t.textContent = message;
  // An open dialog covers everything outside it, so the message has to live inside.
  ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t); t.classList.add('on');
  clearTimeout(t.timer); t.timer = setTimeout(() => t.classList.remove('on'), 3200);
}
const rescue = d => { const t = d.querySelector('#toast'); if (t) ([...document.querySelectorAll('dialog[open]')].pop() || document.body).append(t); };
export function sheet(title, opts = {}) {
  const d = el('dialog', { className: 'sheet' }), body = el('div', { className: 'body' }), foot = el('footer');
  const close = async (ask = true) => { if (ask && opts.canClose && !await opts.canClose()) return; d.close(); rescue(d); d.remove(); if (opts.onClose) opts.onClose(); };
  d.append(el('header', {}, el('h2', { textContent: title }), el('button', { type: 'button', className: 'act', textContent: 'Close', onclick: () => close() })), body, foot);
  d.addEventListener('cancel', e => { e.preventDefault(); close(); });
  document.body.append(d); d.showModal();
  return { body, foot, el: d, close: () => close(false) };
}
export const confirmBox = (question, yes, no) => new Promise(done => {
  const d = el('dialog', { className: 'ask' }), end = v => { d.close(); rescue(d); d.remove(); done(v); };
  d.append(el('p', { textContent: question }), el('div', { className: 'acts' }, el('button', { type: 'button', className: 'act', textContent: no, onclick: () => end(false) }), el('button', { type: 'button', className: 'act main', textContent: yes, onclick: () => end(true) })));
  d.addEventListener('cancel', e => { e.preventDefault(); end(false); });
  document.body.append(d); d.showModal();
});
