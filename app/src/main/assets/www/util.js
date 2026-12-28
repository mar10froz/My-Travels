const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`;

/* Dates are plain YYYY-MM-DD strings, always read as local days. */
const toDate = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const toISO = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => toISO(new Date());
const daysBetween = (a, b) => Math.round((toDate(b) - toDate(a)) / 864e5) + 1;
const fmtDate = (s, o = { month: 'short', day: 'numeric' }) => toDate(s).toLocaleDateString(undefined, o);
const fmtDay = s => fmtDate(s, { weekday: 'long', month: 'long', day: 'numeric' });
const fmtRange = (a, b) => a === b ? fmtDate(a, { month: 'short', day: 'numeric', year: 'numeric' })
  : `${fmtDate(a, a.slice(0, 4) === b.slice(0, 4) ? undefined : { month: 'short', day: 'numeric', year: 'numeric' })} to ${fmtDate(b, { month: 'short', day: 'numeric', year: 'numeric' })}`;

const span = t => t.ongoing ? `since ${fmtDate(t.start, t.start.slice(0, 4) === today().slice(0, 4) ? undefined : { month: 'short', day: 'numeric', year: 'numeric' })}` : fmtRange(t.start, t.end);
const CURRENCIES = ['PHP', 'USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD', 'MXN', 'BRL', 'ARS', 'COP', 'CLP', 'PEN', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'TRY', 'INR', 'CNY', 'KRW', 'THB', 'VND', 'IDR', 'SGD', 'NZD', 'ZAR', 'MAD', 'AED'];
const money = (n, cur, whole) => {
  const o = { style: 'currency', currency: cur };
  if (whole || Number.isInteger(n)) { o.maximumFractionDigits = 0; o.minimumFractionDigits = 0; }
  try { return new Intl.NumberFormat(undefined, o).format(n); } catch { return `${n} ${cur}`; }
};
const sum = l => Math.round(l.reduce((a, e) => a + e.amount, 0) * 100) / 100;

const svg = (p, c = '') => `<svg class="i ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const ICON = {
  gear: svg('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/>'),
  theme: svg('<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.7-1.5.2-3 2-3H18a3 3 0 0 0 3-3c0-5.5-4-10-9-10z"/><path d="M7.5 12h.01M9.5 7.8h.01M14.5 7.8h.01"/>'),
  play: '<svg class="i" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z"/></svg>',
  back: svg('<path d="M15 5l-7 7 7 7"/>'), next: svg('<path d="M9 5l7 7-7 7"/>'), close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'), edit: svg('<path d="M4 20h4L19 9l-4-4L4 16z"/>'), trash: svg('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  photo: svg('<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M4 18l5-5 3 3 4-4 5 5"/>'),
};
const CATS = {
  Food: '<path d="M7 3v7a2 2 0 0 1-4 0V3M5 12v9M17 3c-2.5 1-3.5 4-3.5 7 0 2 1 3 3.5 3zM17 3v18"/>',
  Hotel: '<path d="M3 19V6M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-8v6"/><circle cx="6.5" cy="12" r="1.5"/>',
  Tickets: '<path d="M3 7h18v3.500a1.5 1.5 0 0 0 0 3V17H3v-3.500a1.5 1.5 0 0 0 0-3zM14 7v10"/>',
  Transport: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 17l-2 4M16 17l2 4M9 14h.01M15 14h.01"/>',
  Fun: '<path d="M12 3l2.6 5.7 6.2.7-4.6 4.2 1.3 6.100L12 16.6 6.5 19.700l1.3-6.100L3.2 9.400l6.2-.700z"/>',
  Shopping: '<path d="M5 8h14l1 13H4zM9 8V6a3 3 0 0 1 6 0v2"/>',
  Other: '<circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>',
};
const catIcon = c => svg(Object.hasOwn(CATS, c) ? CATS[c] : '<path d="M4 4h8l8 8-8 8-8-8z"/><path d="M8 8h.01"/>');
const byCategory = ex => {
  const m = new Map();
  for (const e of ex) m.set(e.category, (m.get(e.category) || 0) + e.amount);
  return [...m].map(([name, total]) => ({ name, total })).sort((a, b) => b.total - a.total);
};

/* A trip's overall rating is the plain average of the categories that have stars. */
const STAR = 'M12 2.6l2.9 6.1 6.7.8-5 4.6 1.3 6.6L12 17.4l-5.9 3.3 1.3-6.6-5-4.6 6.7-.8z';
const overall = t => { const v = Object.values(t.ratings || {}).filter(n => n >= 1); return v.length ? { avg: v.reduce((a, b) => a + b, 0) / v.length, n: v.length } : null; };
const score = n => n.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
/* Five stars filled to any fraction, for showing a score. */
const starRow = n => `<span class="stars" role="img" aria-label="${score(n)} out of 5 stars">${[0, 1, 2, 3, 4].map(i => `<svg viewBox="0 0 24 24" aria-hidden="true"><path class="off" d="${STAR}"/><path class="on" style="clip-path:inset(0 ${100 - Math.max(0, Math.min(1, n - i)) * 100}% 0 0)" d="${STAR}"/></svg>`).join('')}</span>`;

/* Object URLs are cached per media item and released when the item goes. */
const urls = new Map();
const urlOf = (m, full) => {
  const k = m.id + (full ? ':f' : ':t');
  const blob = full ? m.blob : (m.thumb || (m.kind === 'photo' ? m.blob : null));
  if (!blob) return '';
  if (!urls.has(k)) urls.set(k, URL.createObjectURL(blob));
  return urls.get(k);
};
const dropUrls = id => { for (const k of [id + ':f', id + ':t']) if (urls.has(k)) { URL.revokeObjectURL(urls.get(k)); urls.delete(k); } };

/* Reads the date a JPEG was taken from its EXIF block, or null. */
async function exifDate(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (v.getUint16(0) !== 0xFFD8) return null;
    let p = 2;
    while (p + 4 < v.byteLength && v.getUint8(p) === 0xFF) {
      const mark = v.getUint8(p + 1), len = v.getUint16(p + 2);
      if (mark === 0xE1 && v.getUint32(p + 4) === 0x45786966) {
        const t = p + 10, le = v.getUint16(t) === 0x4949;
        const u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
        const find = (ifd, tag) => { for (let i = 0, n = u16(ifd); i < n; i++) if (u16(ifd + 2 + i * 12) === tag) return u32(ifd + 2 + i * 12 + 8); return null; };
        const sub = find(u32(4), 0x8769);
        const at = (sub && find(sub, 0x9003)) || find(u32(4), 0x0132);
        if (!at) return null;
        let s = ''; for (let i = 0; i < 10; i++) s += String.fromCharCode(v.getUint8(t + at + i));
        return /^(19|20)\d\d:[01]\d:[0-3]\d$/.test(s) ? s.replaceAll(':', '-') : null;
      }
      p += 2 + len;
    }
  } catch { /* unreadable header: treat as no date */ }
  return null;
}

const toJpeg = (src, w, h, max = 900) => {
  const k = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return new Promise(r => c.toBlob(r, 'image/jpeg', .82));
};
/* Makes the small preview used in lists. Throws when the file cannot be shown. */
function makeThumb(blob, kind) {
  const u = URL.createObjectURL(blob);
  const work = kind === 'photo'
    ? new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(toJpeg(i, i.naturalWidth, i.naturalHeight)); i.onerror = () => no(new Error('unsupported')); i.src = u; })
    : new Promise((ok, no) => {
      const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto';
      v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 0) / 3); };
      v.onseeked = () => ok(toJpeg(v, v.videoWidth, v.videoHeight));
      v.onerror = () => no(new Error('unsupported')); v.src = u;
      setTimeout(() => ok(null), 8000);
    });
  return work.finally(() => URL.revokeObjectURL(u));
}
