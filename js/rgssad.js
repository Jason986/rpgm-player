// Reads the encrypted archives of XP (.rgssad), VX (.rgss2a) and VX Ace (.rgss3a).
(function (g) {
  'use strict';
  const next = k => (Math.imul(k, 7) + 3) >>> 0;
  function data(src, at, size, key) {
    const out = src.slice(at, at + size);
    for (let i = 0; i < size; i += 4) {
      for (let j = 0; j < 4 && i + j < size; j++) out[i + j] ^= (key >>> (8 * j)) & 255;
      key = next(key);
    }
    return out;
  }
  const text = b => { try { return new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (e) { return new TextDecoder('shift_jis').decode(b); } };

  function* read(buffer) {
    const src = new Uint8Array(buffer), v = new DataView(buffer), end = src.length;
    if (String.fromCharCode(...src.subarray(0, 6)) !== 'RGSSAD') throw new Error('The game archive is damaged or uses custom encryption.');
    if (src[7] === 3) {
      const k = (Math.imul(v.getUint32(8, true), 9) + 3) >>> 0;
      for (let p = 12; p + 16 <= end;) {
        const at = (v.getUint32(p, true) ^ k) >>> 0; if (!at) return;
        const size = (v.getUint32(p + 4, true) ^ k) >>> 0, key = (v.getUint32(p + 8, true) ^ k) >>> 0, n = (v.getUint32(p + 12, true) ^ k) >>> 0;
        if (n > 4096 || at + size > end) throw new Error('The game archive uses custom encryption.');
        const name = src.slice(p + 16, p + 16 + n);
        for (let i = 0; i < n; i++) name[i] ^= (k >>> (8 * (i % 4))) & 255;
        yield { path: text(name).replace(/\\/g, '/'), data: data(src, at, size, key) };
        p += 16 + n;
      }
    } else {
      let k = 0xDEADCAFE;
      for (let p = 8; p + 4 <= end;) {
        const n = (v.getUint32(p, true) ^ k) >>> 0; k = next(k); p += 4;
        if (n > 4096 || p + n > end) throw new Error('The game archive uses custom encryption.');
        const name = src.slice(p, p + n);
        for (let i = 0; i < n; i++) { name[i] ^= k & 255; k = next(k); }
        p += n;
        const size = (v.getUint32(p, true) ^ k) >>> 0; k = next(k); p += 4;
        yield { path: text(name).replace(/\\/g, '/'), data: data(src, p, size, k) };
        p += size;
      }
    }
  }
  g.RPArchive = { read };
})(self);
