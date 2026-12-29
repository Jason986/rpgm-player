// Zip reading straight from a File (only the needed slices are loaded, so a 2 GB zip
// does not have to fit in memory) and store-only zip writing.
(function (g) {
  'use strict';
  const u16 = (v, o) => v.getUint16(o, true), u32 = (v, o) => v.getUint32(o, true);
  const u64 = (v, o) => u32(v, o) + u32(v, o + 4) * 4294967296;
  const slice = async (blob, a, b) => new DataView(await blob.slice(a, b).arrayBuffer());

  // Japanese games are often zipped with Shift-JIS names and no UTF-8 flag.
  function decodeName(bytes, utf8) {
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) {}
    if (!utf8) for (const enc of ['shift_jis', 'gbk']) {
      try { return new TextDecoder(enc, { fatal: true }).decode(bytes); } catch (e) {}
    }
    return new TextDecoder('windows-1252').decode(bytes);
  }

  async function list(blob) {
    const tailStart = Math.max(0, blob.size - 65557);
    const tail = await slice(blob, tailStart, blob.size);
    let e = tail.byteLength - 22;
    while (e >= 0 && u32(tail, e) !== 0x06054b50) e--;
    if (e < 0) throw new Error('This zip looks cut off or damaged. Try downloading it again.');
    let count = u16(tail, e + 10), size = u32(tail, e + 12), start = u32(tail, e + 16);
    if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) {
      const loc = await slice(blob, tailStart + e - 20, tailStart + e);
      if (u32(loc, 0) === 0x07064b50) {
        const z = await slice(blob, u64(loc, 8), u64(loc, 8) + 56);
        count = u64(z, 32); size = u64(z, 40); start = u64(z, 48);
      }
    }
    const d = await slice(blob, start, start + size);
    const out = [];
    for (let p = 0, i = 0; i < count && p + 46 <= d.byteLength; i++) {
      if (u32(d, p) !== 0x02014b50) throw new Error('The zip file list is damaged.');
      const flags = u16(d, p + 8), method = u16(d, p + 10), nl = u16(d, p + 28), xl = u16(d, p + 30), cl = u16(d, p + 32);
      let csize = u32(d, p + 20), usize = u32(d, p + 24), off = u32(d, p + 42);
      let name = null;
      for (let x = p + 46 + nl, end = x + xl; x + 4 <= end;) {
        const id = u16(d, x), len = u16(d, x + 2);
        if (id === 1) {
          let q = x + 4;
          if (usize === 0xffffffff) { usize = u64(d, q); q += 8; }
          if (csize === 0xffffffff) { csize = u64(d, q); q += 8; }
          if (off === 0xffffffff) off = u64(d, q);
        } else if (id === 0x7075 && len > 5) {
          name = new TextDecoder().decode(new Uint8Array(d.buffer, d.byteOffset + x + 9, len - 5));
        }
        x += 4 + len;
      }
      if (name === null) name = decodeName(new Uint8Array(d.buffer, d.byteOffset + p + 46, nl), flags & 0x800);
      if (!/[\\/]$/.test(name)) out.push({ path: name.replace(/\\/g, '/'), size: usize, csize, off, method, locked: !!(flags & 1) });
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  async function read(blob, entry) {
    if (entry.locked) throw new Error('This zip is password protected. Unzip it first, then import the folder.');
    const h = await slice(blob, entry.off, entry.off + 30);
    if (u32(h, 0) !== 0x04034b50) throw new Error('Damaged zip entry: ' + entry.path);
    const at = entry.off + 30 + u16(h, 26) + u16(h, 28);
    const raw = blob.slice(at, at + entry.csize);
    if (entry.method === 0) return raw.arrayBuffer();
    if (entry.method !== 8) throw new Error('Unsupported zip compression in ' + entry.path);
    let unzip;
    try { unzip = new DecompressionStream('deflate-raw'); } catch (e) { throw new Error('this needs iOS 16.4 or newer. You can update in Settings, General, Software Update.'); }
    const out = await new Response(raw.stream().pipeThrough(unzip)).arrayBuffer().catch(() => null);
    if (!out || out.byteLength !== entry.size) throw new Error('Part of this zip is damaged. Try downloading it again.');
    return out;
  }

  const TABLE = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  function crc32(bytes) {
    let c = -1;
    for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8);
    return (c ^ -1) >>> 0;
  }

  // Store-only writer. `push(Uint8Array)` receives the bytes in order.
  function writer(push) {
    const dir = []; let at = 0;
    const emit = async b => { await push(b); at += b.length; };
    const head = (sig, n) => { const v = new DataView(new ArrayBuffer(n)); v.setUint32(0, sig, true); return v; };
    const bytes = v => new Uint8Array(v.buffer);
    return {
      async add(path, data) {
        const name = new TextEncoder().encode(path), crc = crc32(data), h = head(0x04034b50, 30);
        h.setUint16(4, 20, true); h.setUint16(6, 0x800, true); h.setUint16(12, 0x21, true);
        h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
        dir.push({ name, crc, size: data.length, at });
        await emit(bytes(h)); await emit(name); await emit(data);
      },
      async end() {
        const start = at;
        for (const f of dir) {
          const big = f.at >= 0xffffffff, h = head(0x02014b50, 46 + f.name.length + (big ? 12 : 0));
          h.setUint16(4, 45, true); h.setUint16(6, big ? 45 : 20, true); h.setUint16(8, 0x800, true); h.setUint16(14, 0x21, true);
          h.setUint32(16, f.crc, true); h.setUint32(20, f.size, true); h.setUint32(24, f.size, true);
          h.setUint16(28, f.name.length, true); h.setUint16(30, big ? 12 : 0, true); h.setUint32(42, big ? 0xffffffff : f.at, true);
          bytes(h).set(f.name, 46);
          if (big) { const o = 46 + f.name.length; h.setUint16(o, 1, true); h.setUint16(o + 2, 8, true); h.setBigUint64(o + 4, BigInt(f.at), true); }
          await emit(bytes(h));
        }
        const size = at - start, z = at;
        const e64 = head(0x06064b50, 56);
        e64.setBigUint64(4, 44n, true); e64.setUint16(12, 45, true); e64.setUint16(14, 45, true);
        e64.setBigUint64(24, BigInt(dir.length), true); e64.setBigUint64(32, BigInt(dir.length), true);
        e64.setBigUint64(40, BigInt(size), true); e64.setBigUint64(48, BigInt(start), true);
        await emit(bytes(e64));
        const loc = head(0x07064b50, 20); loc.setBigUint64(8, BigInt(z), true); loc.setUint32(16, 1, true); await emit(bytes(loc));
        const e = head(0x06054b50, 22), n = Math.min(dir.length, 0xffff);
        e.setUint16(8, n, true); e.setUint16(10, n, true); e.setUint32(12, Math.min(size, 0xffffffff), true); e.setUint32(16, Math.min(start, 0xffffffff), true);
        await emit(bytes(e));
      }
    };
  }

  g.RPZip = { list, read, writer, crc32 };
})(self);
