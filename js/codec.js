// Opens game data and save files as editable trees, and writes them back.
// Every opener proves it can rebuild the file before the editor is allowed to change it.
import * as M from '../vendor/marshal.mjs';

const dec = new TextDecoder(), enc = new TextEncoder();
const bytesOf = d => d instanceof Uint8Array ? d : typeof d === 'string' ? enc.encode(d) : new Uint8Array(d);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

// ---- text encodings of 2000/2003 games ----
function transcoder(name) {
  if (/^(utf-?8|65001)$/i.test(name)) return { decode: b => dec.decode(b), encode: t => enc.encode(t) };
  const d = new TextDecoder(name), back = new Map();
  for (let i = 0; i < 256; i++) { const c = d.decode(new Uint8Array([i])); if (c && c !== '\ufffd' && !back.has(c)) back.set(c, [i]); }
  if (/jis|gb|big5|euc/i.test(name)) for (let a = 0x81; a < 0xff; a++) for (let b = 0x40; b < 0xff; b++) { const c = d.decode(new Uint8Array([a, b])); if ([...c].length === 1 && c !== '\ufffd' && !back.has(c)) back.set(c, [a, b]); }
  return { decode: b => d.decode(b), encode: t => Uint8Array.from([...t].flatMap(c => back.get(c) || [63])) };
}
const PAGES = { 932: 'shift_jis', 936: 'gbk', 949: 'euc-kr', 950: 'big5', 1250: 'windows-1250', 1251: 'windows-1251', 1252: 'windows-1252' };
export function lcfEncoding(ini, sample) {
  const m = ini && /^\s*Encoding\s*=\s*(\S+)/im.exec(dec.decode(bytesOf(ini)));
  if (m) return PAGES[m[1]] || m[1];
  // Kana in Shift-JIS is lead byte 82/83 followed by a trail byte: a strong Japanese signal.
  let kana = 0; const b = bytesOf(sample || []);
  for (let i = 0; i < b.length - 1 && i < 400000; i++) if ((b[i] === 0x82 && b[i + 1] >= 0x9f && b[i + 1] <= 0xf1) || (b[i] === 0x83 && b[i + 1] >= 0x40 && b[i + 1] <= 0x96)) kana++;
  return kana > 60 ? 'shift_jis' : 'windows-1252';
}

// ---- Ruby objects ----
const isObj = v => v instanceof M.RubyObject || v instanceof M.RubyStruct;
export const rubyClass = v => isObj(v) ? v.class.description : null;
const symName = s => typeof s === 'symbol' ? s.description : String(s);
const rubyText = v => { try { return new TextDecoder('utf-8', { fatal: true }).decode(v); } catch (e) { return null; } };

// A node's children, as {label, get, set}. Works for plain JSON, Ruby and LCF trees alike.
export function kids(v) {
  if (Array.isArray(v)) return v.map((_, i) => ({ label: String(i), get: () => v[i], set: x => { v[i] = x; } }));
  if (v instanceof M.RubyHash) return v.entries.map(e => ({ label: symName(typeof e[0] === 'object' && e[0] !== null && 'value' in e[0] ? e[0].value : e[0] instanceof Uint8Array ? rubyText(e[0]) : e[0]), get: () => e[1], set: x => { e[1] = x; } }));
  if (isObj(v)) return Object.getOwnPropertySymbols(v).filter(s => s.description[0] === '@').map(s => ({ label: s.description.slice(1), get: () => v[s], set: x => { v[s] = x; } }));
  if (v && typeof v === 'object' && !(v instanceof Uint8Array) && !leaf(v)) return Object.keys(v).filter(k => k !== '@c').map(k => ({ label: k, get: () => v[k], set: x => { v[k] = x; } }));
  return [];
}
// What kind of field to show for a value: number, text, bool, null, or false for "has children".
export function leaf(v) {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number' || v instanceof M.RubyInteger || v instanceof M.RubyFloat) return 'number';
  if (typeof v === 'string') return 'text';
  if (typeof v === 'boolean') return 'bool';
  if (v instanceof Uint8Array) return rubyText(v) === null ? 'binary' : 'text';
  if (typeof v === 'symbol' || typeof v === 'bigint' || (v && v.userDefined)) return 'binary';
  return false;
}
export const show = v => v instanceof M.RubyInteger || v instanceof M.RubyFloat ? v.value : v instanceof Uint8Array ? rubyText(v) : v;
export function parse(old, input) {
  if (typeof old === 'boolean') return !!input;
  if (typeof old === 'number' || old instanceof M.RubyInteger || old instanceof M.RubyFloat) {
    let n = Number(input); if (!Number.isFinite(n) || String(input).trim() === '') throw new Error('That needs to be a number');
    if (old instanceof M.RubyInteger) return new M.RubyInteger(Math.round(n));
    if (old instanceof M.RubyFloat) return new M.RubyFloat(n);
    return n;
  }
  return old instanceof Uint8Array ? enc.encode(input) : String(input);
}
export function nameOf(v) {
  if (!v || typeof v !== 'object') return '';
  const k = kids(v).find(k => k.label === 'name' || k.label === 'title');
  const n = k && show(k.get()); return typeof n === 'string' ? n : '';
}
// First object of a class, anywhere in a Ruby or MV/MZ save.
export function findClass(root, cls) {
  const seen = new Set(), queue = [root];
  while (queue.length && seen.size < 20000) {
    const v = queue.shift();
    if (!v || typeof v !== 'object' || seen.has(v)) continue; seen.add(v);
    if (rubyClass(v) === cls || v['@'] === cls) return v;
    for (const k of kids(v)) queue.push(k.get());
  }
  return null;
}
export const child = (v, label) => kids(v).find(k => k.label === label) || null;
export const listOf = v => Array.isArray(v) ? v : v && Array.isArray(v['@a']) ? v['@a'] : null;

// ---- openers: return {root, encode()} or throw ----
function json(text) {
  const root = JSON.parse(text.replace(/^\uFEFF/, ''));
  return { root, encode: () => enc.encode(JSON.stringify(root)) };
}
function ruby(data) {
  const src = bytesOf(data), opt = { numeric: 'wrap', hash: 'wrap', regexp: 'wrap' };
  const root = M.loadAll(src, opt), write = () => { const parts = root.map(r => M.dump(r)); const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
  const once = write();
  if (!same(once, src)) {   // byte layout may differ, so check that the content survives a full round trip
    const again = M.loadAll(once, opt).map(r => M.dump(r)); let at = 0;
    if (!again.every(p => { const ok = same(p, once.subarray(at, at + p.length)); at += p.length; return ok; }) || Math.abs(once.length - src.length) > src.length * .2) return { root: root.length === 1 ? root[0] : root, readonly: true, encode() { throw new Error('Read only'); } };
  }
  return { root: root.length === 1 ? root[0] : root, encode: write };
}
async function lcf(kind, data, encoding) {
  const L = await import('../vendor/lcf.mjs'), src = bytesOf(data), name = { ldb: 'Database', lmu: 'MapUnit', lmt: 'TreeMap', lsd: 'Save' }[kind];
  let last;
  for (const engine of ['2k3', '2k']) try {
    const options = { engine, transcoder: transcoder(encoding || 'windows-1252') };
    const root = L['decode' + name](src, options), out = L['encode' + name](root, options);
    if (same(bytesOf(out), src)) return { root, encode: () => L['encode' + name](root, options) };
    last = { root, readonly: true, encode() { throw new Error('Read only'); } };
  } catch (e) { if (!last) last = e; }
  if (last instanceof Error) throw last;
  return last;
}
export function open(path, data, hint = {}) {
  const x = path.split('.').pop().toLowerCase();
  if (x === 'json') return json(typeof data === 'string' ? data : dec.decode(data));
  if (/^r[xv]data2?$/.test(x)) return ruby(data);
  if (/^(ldb|lmu|lmt|lsd)$/.test(x)) return lcf(x, data, hint.encoding);
  throw new Error('This file type can\u2019t be edited here');
}

const bin = s => Uint8Array.from(s, c => c.charCodeAt(0));
const str = b => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
export async function openSave(engine, name, value, id) {
  if (engine === 'mv') {
    const t = LZString.decompressFromBase64(value); if (!t) throw new Error('This save is empty or uses custom encryption');
    const f = json(t); return { root: f.root, encode: () => LZString.compressToBase64(JSON.stringify(f.root)) };
  }
  if (engine === 'mz') {
    const f = json(dec.decode(pako.inflate(bin(value)))); return { root: f.root, encode: () => str(pako.deflate(JSON.stringify(f.root), { level: 1 })) };
  }
  return open(name, value, await hintFor(engine === '2k' ? id : null));
}
export async function hintFor(id) {
  if (!id) return {};
  const [ini, ldb] = await Promise.all([RPDB.file(id, 'RPG_RT.ini'), RPDB.file(id, 'RPG_RT.ldb')]);
  return ldb ? { encoding: lcfEncoding(ini && ini.d, ldb.d) } : {};
}
