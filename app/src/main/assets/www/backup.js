/* Backup and restore. A backup is an ordinary ZIP file: trips.json plus the original photos and videos,
   so the pictures can also be opened without this app. Files are streamed, never held in memory whole. */
const Backup = (() => {
  const CHUNK = 1 << 20, BIG = 0xFFFFFFFF;
  const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crcStep = (c, bytes) => { for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 255] ^ (c >>> 8); return c; };
  async function* chunks(blob) { for (let p = 0; p < blob.size; p += CHUNK) yield new Uint8Array(await blob.slice(p, p + CHUNK).arrayBuffer()); }
  async function crcOf(blob) { let c = -1; for await (const b of chunks(blob)) c = crcStep(c, b); return (c ^ -1) >>> 0; }

  /* Little-endian record writer: rec([2, value], [4, value], [8, value], bytes...) */
  const rec = (...parts) => {
    const n = parts.reduce((a, p) => a + (p instanceof Uint8Array ? p.length : p[0]), 0), out = new Uint8Array(n), v = new DataView(out.buffer);
    let o = 0;
    for (const p of parts) {
      if (p instanceof Uint8Array) { out.set(p, o); o += p.length; continue; }
      if (p[0] === 2) v.setUint16(o, p[1], true); else if (p[0] === 4) v.setUint32(o, p[1], true); else v.setBigUint64(o, BigInt(p[1]), true);
      o += p[0];
    }
    return out;
  };

  /* Yields the bytes of a ZIP that stores each file uncompressed. Uses ZIP64 fields only past 4 GB. */
  async function* zip(files) {
    const dir = [], enc = new TextEncoder(), d = new Date();
    const time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, date = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate();
    let at = 0;
    for (const f of files) {
      const name = enc.encode(f.name), size = f.blob.size, crc = await crcOf(f.blob), big = size >= BIG, s = big ? BIG : size;
      const extra = big ? rec([2, 1], [2, 16], [8, size], [8, size]) : new Uint8Array();
      const local = rec([4, 0x04034b50], [2, big ? 45 : 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc], [4, s], [4, s], [2, name.length], [2, extra.length], name, extra);
      dir.push({ name, size, crc, at });
      yield local; at += local.length;
      for await (const b of chunks(f.blob)) yield b;
      at += size;
    }
    const start = at;
    for (const e of dir) {
      const bs = e.size >= BIG, bo = e.at >= BIG, ex = [];
      if (bs) ex.push([8, e.size], [8, e.size]); if (bo) ex.push([8, e.at]);
      const extra = ex.length ? rec([2, 1], [2, ex.length * 8], ...ex) : new Uint8Array(), s = bs ? BIG : e.size;
      const r = rec([4, 0x02014b50], [2, 45], [2, bs || bo ? 45 : 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, e.crc], [4, s], [4, s], [2, e.name.length], [2, extra.length], [2, 0], [2, 0], [2, 0], [4, 0], [4, bo ? BIG : e.at], e.name, extra);
      yield r; at += r.length;
    }
    const len = at - start, n = dir.length, z64 = start >= BIG || n >= 0xFFFF;
    if (z64) yield rec([4, 0x06064b50], [8, 44], [2, 45], [2, 45], [4, 0], [4, 0], [8, n], [8, n], [8, len], [8, start], [4, 0x07064b50], [4, 0], [8, at], [4, 1]);
    yield rec([4, 0x06054b50], [2, 0], [2, 0], [2, z64 ? 0xFFFF : n], [2, z64 ? 0xFFFF : n], [4, len], [4, z64 ? BIG : start], [2, 0]);
  }

  /* Reads the file list of a ZIP made by zip(). Returns a map of name to { blob, crc }. */
  async function unzip(file) {
    const bad = () => new Error('not-a-backup');
    const view = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer());
    const base = Math.max(0, file.size - 65557 - 76), tail = await view(base, file.size);
    let e = tail.byteLength - 22;
    while (e >= 0 && tail.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw bad();
    let n = tail.getUint16(e + 10, true), len = tail.getUint32(e + 12, true), start = tail.getUint32(e + 16, true);
    if (start === BIG || n === 0xFFFF) {
      const z = e - 76; if (z < 0 || tail.getUint32(z, true) !== 0x06064b50) throw bad();
      n = Number(tail.getBigUint64(z + 32, true)); len = Number(tail.getBigUint64(z + 40, true)); start = Number(tail.getBigUint64(z + 48, true));
    }
    if (start + len > file.size) throw bad();
    const v = await view(start, start + len), dec = new TextDecoder(), out = new Map();
    for (let p = 0, i = 0; i < n; i++) {
      if (p + 46 > v.byteLength || v.getUint32(p, true) !== 0x02014b50 || v.getUint16(p + 10, true) !== 0) throw bad();
      const crc = v.getUint32(p + 16, true), nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
      let size = v.getUint32(p + 24, true), at = v.getUint32(p + 42, true), x = p + 46 + nl + 4;
      const name = dec.decode(new Uint8Array(v.buffer, v.byteOffset + p + 46, nl));
      if (size === BIG) { size = Number(v.getBigUint64(x, true)); x += 16; }
      if (at === BIG) at = Number(v.getBigUint64(x, true));
      const h = await view(at, at + 30); if (h.byteLength < 30 || h.getUint32(0, true) !== 0x04034b50) throw bad();
      const from = at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
      if (from + size > file.size) throw bad();
      out.set(name, { blob: file.slice(from, from + size), crc });
      p += 46 + nl + xl + cl;
    }
    return out;
  }

  const EXT = { 'image/jpeg': 'jpg', 'video/quicktime': 'mov', 'video/x-matroska': 'mkv', 'video/3gpp': '3gp' };
  const safe = s => (s || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').replace(/^[ .]+|[ .]+$/g, '').slice(0, 60) || 'Trip';

  async function collect() {
    const [trips, media, expenses] = await Promise.all([Store.all('trips'), Store.all('media'), Store.all('expenses')]);
    const names = new Map(trips.map(t => [t.id, safe(t.name)])), files = [];
    const list = media.filter(m => names.has(m.tripId)).map(({ blob, thumb, ...m }) => {
      const ext = EXT[blob.type] || (blob.type.split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '').slice(0, 5) || 'bin';
      const file = `media/${names.get(m.tripId)}/${m.date} ${m.id}.${ext}`;
      files.push({ name: file, blob });
      const r = { ...m, type: blob.type, file };
      if (thumb) { r.thumb = `thumbs/${m.id}.jpg`; files.push({ name: r.thumb, blob: thumb }); }
      return r;
    });
    const json = JSON.stringify({ app: 'my-travels', format: 1, savedAt: new Date().toISOString(), trips, media: list, expenses }, null, 1);
    return { files: [{ name: 'trips.json', blob: new Blob([json]) }, ...files], trips: trips.length, media: list.length };
  }

  const b64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768)); return btoa(s); };

  /* Writes the backup. In the Android app the person picks where; in a browser it downloads. Resolves to null when cancelled. */
  async function save(progress) {
    const all = await collect(), total = all.files.reduce((n, f) => n + f.blob.size, 0) || 1, name = `my-travels-${today()}.zip`;
    let done = 0;
    if (window.AndroidFiles) {
      const got = await new Promise(r => { window.onSaveFile = r; AndroidFiles.create(name); });
      if (got === 'cancel') return null;
      if (got !== 'ok') throw new Error('create');
      try {
        for await (const b of zip(all.files)) {
          if (!AndroidFiles.write(b64(b))) throw new Error('write');
          progress(Math.min(1, (done += b.length) / total));
          await new Promise(r => setTimeout(r));
        }
        if (!AndroidFiles.finish()) throw new Error('write');
      } catch (e) { AndroidFiles.discard(); throw e; }
    } else {
      const parts = []; for await (const b of zip(all.files)) { parts.push(new Blob([b])); progress(Math.min(1, (done += b.length) / total)); }
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(parts, { type: 'application/zip' })); a.download = name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    }
    return all;
  }

  /* A backup may come from anywhere, so every record is checked and rebuilt field by field. */
  const isId = s => typeof s === 'string' && /^[\w-]{1,64}$/.test(s);
  const isDay = s => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(toDate(s));
  const text = (s, n) => typeof s === 'string' ? s.slice(0, n) : '';
  const num = n => Number.isFinite(n) ? n : 0;
  const cleanTrip = t => isId(t?.id) && isDay(t.start) && isDay(t.end) && t.end >= t.start && {
    id: t.id, name: text(t.name, 60) || 'Trip', place: text(t.place, 60), start: t.start, end: t.end, notes: text(t.notes, 2000),
    currency: /^[A-Z]{3}$/.test(t.currency) ? t.currency : DEFAULT_CURRENCY, ...(isId(t.coverId) && { coverId: t.coverId }), ...(t.sample === true && { sample: true }), ...(t.ongoing === true && { ongoing: true }),
    ratings: Object.fromEntries(Object.entries(t.ratings || {}).filter(([k, n]) => k.length <= 24 && [1, 2, 3, 4, 5].includes(n))),
  };
  const cleanExp = e => isId(e?.id) && isId(e.tripId) && isDay(e.date) && e.amount > 0 && Number.isFinite(e.amount) && {
    id: e.id, tripId: e.tripId, date: e.date, amount: e.amount, category: text(e.category, 24) || 'Other', note: text(e.note, 80), added: num(e.added) };
  const cleanMedia = m => isId(m?.id) && isId(m.tripId) && isDay(m.date) && ['photo', 'video'].includes(m.kind) && {
    id: m.id, tripId: m.tripId, kind: m.kind, date: m.date, caption: text(m.caption, 120), added: num(m.added), ...(m.credit && { credit: text(m.credit, 200) }) };

  async function open(file) {
    const entries = await unzip(file), j = entries.get('trips.json');
    if (!j || await crcOf(j.blob) !== j.crc) throw new Error('not-a-backup');
    let d; try { d = JSON.parse(await j.blob.text()); } catch { throw new Error('not-a-backup'); }
    if (d?.app !== 'my-travels' || !Array.isArray(d.trips) || !Array.isArray(d.media) || !Array.isArray(d.expenses)) throw new Error('not-a-backup');
    if (d.format !== 1) throw new Error('newer');
    const trips = d.trips.map(cleanTrip).filter(Boolean), ids = new Set(trips.map(t => t.id));
    return { trips, entries, savedAt: text(d.savedAt, 40), expenses: d.expenses.map(cleanExp).filter(e => e && ids.has(e.tripId)), media: d.media.filter(m => ids.has(m?.tripId)) };
  }

  /* Adds everything from the backup. Same items are replaced, nothing else is removed. */
  async function restore(b, progress) {
    let missing = 0;
    for (const [i, raw] of b.media.entries()) {
      const m = cleanMedia(raw), src = m && b.entries.get(raw.file), th = m && b.entries.get(raw.thumb);
      if (!src || await crcOf(src.blob) !== src.crc) { missing++; continue; }
      const major = m.kind === 'photo' ? 'image/' : 'video/', type = typeof raw.type === 'string' && raw.type.startsWith(major) ? raw.type : major + (m.kind === 'photo' ? 'jpeg' : 'mp4');
      m.blob = src.blob.slice(0, src.blob.size, type); m.thumb = th ? th.blob.slice(0, th.blob.size, 'image/jpeg') : null;
      await Store.put('media', m); dropUrls(m.id);
      progress((i + 1) / b.media.length);
    }
    for (const e of b.expenses) await Store.put('expenses', e);
    for (const t of b.trips) await Store.put('trips', t);
    return missing;
  }
  return { save, open, restore };
})();
