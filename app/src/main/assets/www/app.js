const FIRST_YEAR = 2019, DEFAULT_CURRENCY = 'PHP';
const app = $('#app'), sheet = $('#sheet'), viewer = $('#viewer'), picker = $('#picker');
let tab = 'media', viewList = [], pickTrip = null, toastT = 0;

const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3800); };
const attempt = async (fn, msg) => { try { return await fn(); } catch (e) { console.error(e); toast(e && e.name === 'QuotaExceededError' ? 'Your phone is out of storage space. Free some up and try again.' : msg); } };
const byDate = (a, b) => a.date.localeCompare(b.date) || (a.added || 0) - (b.added || 0);
const load = async id => {
  const [trip, media, ex] = await Promise.all([Store.get('trips', id), Store.forTrip('media', id), Store.forTrip('expenses', id)]);
  return { trip, media: media.sort(byDate), ex: ex.sort(byDate) };
};
const coverOf = (t, media) => media.find(m => m.id === t.coverId && urlOf(m)) || media.find(m => urlOf(m));
const counts = (media, ex, t) => {
  const p = media.filter(m => m.kind === 'photo').length, v = media.length - p;
  return [plural(daysBetween(t.start, t.end), 'day'), p && plural(p, 'photo'), v && plural(v, 'video'), ex.length && `${money(Math.round(sum(ex)), t.currency, true)} spent`].filter(Boolean);
};
const postmark = t => `<svg class="postmark" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="56"/><circle cx="60" cy="60" r="38"/><text x="60" y="56">${esc(fmtDate(t.start).toUpperCase())}</text><text x="60" y="76">${t.start.slice(0, 4)}</text><path d="M4 48h18M4 60h18M4 72h18M98 48h18M98 60h18M98 72h18"/></svg>`;

/* ---------- Timeline ---------- */
async function renderHome() {
  const [trips, media, ex] = await Promise.all([Store.all('trips'), Store.all('media'), Store.all('expenses')]);
  trips.sort((a, b) => b.start.localeCompare(a.start)); media.sort(byDate);
  const years = trips.map(t => +t.start.slice(0, 4)), from = Math.min(FIRST_YEAR, ...years), to = Math.max(new Date().getFullYear(), ...years);
  const days = trips.reduce((n, t) => n + daysBetween(t.start, t.end), 0);
  const list = Array.from({ length: to - from + 1 }, (_, i) => to - i);
  /* During a trip the floating button would cover that trip's own buttons, so it moves up into the header. */
  const during = trips.some(t => t.ongoing), newTrip = top => top === during ? `<button class="fab ${top ? 'up' : ''}" data-act="new-trip">${ICON.plus}New trip</button>` : '';
  app.className = 'home';
  app.innerHTML = `<header class="top"><h1>My Travels</h1><button class="round lookbtn" data-act="settings" aria-label="Settings">${ICON.gear}</button>
      <p>${trips.length ? `${plural(trips.length, 'trip')}, ${plural(days, 'day')} away and ${plural(media.length, 'memory').replace('memorys', 'memories')} so far` : 'Add your first trip to start the timeline'}</p>${newTrip(true)}</header>
    <nav class="years" aria-label="Jump to year">${list.map(y => `<button data-act="year" data-y="${y}" class="${years.includes(y) ? 'has' : ''}">${y}</button>`).join('')}</nav>
    <div class="line">${list.map(y => {
      const mine = trips.filter(t => +t.start.slice(0, 4) === y);
      return `<section class="year ${mine.length ? '' : 'empty'}" id="y${y}"><h2>${y}</h2>${mine.length ? mine.map(t => card(t, media.filter(m => m.tripId === t.id), ex.filter(e => e.tripId === t.id))).join('')
        : `<button class="ghost" data-act="new-trip" data-y="${y}">${ICON.plus}Add a trip</button>`}</section>`;
    }).join('')}</div>
    ${trips.length ? '' : '<p class="center"><button class="btn" data-act="sample">Load the sample trip</button></p>'}
    ${Store.persistent ? '' : '<p class="center note">Storage is blocked here, so changes will be lost when you close this page.</p>'}
    ${newTrip(false)}`;
}
function card(t, media, ex) {
  const c = coverOf(t, media);
  return `<article class="trip"><button class="stampwrap" data-act="${t.ongoing ? 'open' : 'wrap'}" data-id="${esc(t.id)}" aria-label="${t.ongoing ? `Open ${esc(t.name)}` : `Play ${esc(t.name)} Wrapped`}">
      <span class="stamp">${c ? `<img src="${urlOf(c)}" alt="">` : `<span class="blank">${ICON.photo}</span>`}</span>${postmark(t)}${t.ongoing ? '' : `<span class="playtag">${ICON.play}Play Wrapped</span>`}</button>
    <button class="info" data-act="open" data-id="${esc(t.id)}"><span class="name">${esc(t.name)}</span>${t.sample ? '<span class="tag">Sample</span>' : ''}${t.ongoing ? `<span class="tag now">Day ${daysBetween(t.start, t.end)}</span>` : ''}
      <span class="when">${esc(where(t))}</span>
      ${rated(t)}<span class="stats">${counts(media, ex, t).join(', ')}</span><span class="go">Open trip${ICON.next}</span></button>
    ${t.ongoing ? quick(t) : ''}</article>`;
}

const where = t => { const s = [t.place, span(t)].filter(Boolean).join(', '); return s[0].toUpperCase() + s.slice(1); };
const quick = t => `<div class="row quick"><button class="btn solid" data-act="new-exp" data-id="${esc(t.id)}">${ICON.plus}Expense</button><button class="btn solid" data-act="add-media" data-id="${esc(t.id)}">${ICON.plus}Photos</button></div>`;

/* ---------- Trip ---------- */
async function renderTrip(id) {
  const { trip: t, media, ex } = await load(id);
  if (!t) { location.hash = ''; return; }
  const c = coverOf(t, media);
  app.className = 'tripview';
  app.innerHTML = `<header class="hero">${c ? `<img src="${urlOf(c, c.kind === 'photo')}" alt="">` : ''}
      <div class="bar"><button class="round" data-act="home" aria-label="Back to timeline">${ICON.back}</button><button class="round" data-act="edit-trip" data-id="${esc(id)}" aria-label="Edit trip">${ICON.edit}</button></div>
      <div class="herotext"><h1>${esc(t.name)}</h1><p>${esc(where(t))}</p>${rated(t)}</div></header>
    <div class="pad">${t.ongoing ? `<div class="going"><p><b>Day ${daysBetween(t.start, t.end)}.</b> Wrapped unlocks when you finish the trip.</p><button class="btn" data-act="ask-finish" data-id="${esc(id)}">Finish trip</button></div>`
      : `<button class="btn wrapbtn" data-act="wrap" data-id="${esc(id)}">${ICON.play}Play Wrapped</button>`}
      ${t.notes ? `<p class="notes">${esc(t.notes)}</p>` : ''}</div>
    <div class="tabs" role="tablist">${[['media', 'Photos'], ['money', 'Spending'], ['stars', 'Ratings']].map(([k, l]) => `<button role="tab" aria-selected="${tab === k}" data-act="tab" data-t="${k}">${l}</button>`).join('')}</div>
    <div class="pad panel">${tab === 'media' ? gallery(t, media) : tab === 'money' ? spending(t, ex) : ratings(t, ex)}</div>
    ${tab === 'stars' ? '' : `<button class="fab" data-act="${tab === 'media' ? 'add-media' : 'new-exp'}" data-id="${esc(id)}">${ICON.plus}${tab === 'media' ? 'Add photos or videos' : 'Add expense'}</button>`}`;
  viewList = media;
}
function groupBy(l) { const m = new Map(); l.forEach(x => m.set(x.date, [...(m.get(x.date) || []), x])); return [...m]; }
function dayLabel(t, d) { const n = daysBetween(t.start, d); return n >= 1 && d <= t.end ? `Day ${n}, ${fmtDay(d)}` : fmtDate(d, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }); }
function gallery(t, media) {
  if (!media.length) return '<p class="empty-note">No photos yet. Add some and they will be sorted by the day they were taken.</p>';
  const cr = media.filter(m => m.credit);
  return groupBy(media).map(([d, l]) => `<h3>${esc(dayLabel(t, d))}</h3><div class="grid">${l.map(m => `<button data-act="view" data-id="${esc(m.id)}" aria-label="${esc(m.caption || (m.kind === 'video' ? 'Video' : 'Photo'))}">${urlOf(m) ? `<img loading="lazy" src="${urlOf(m)}" alt="">` : ''}${m.kind === 'video' ? `<span class="vid">${ICON.play}</span>` : ''}</button>`).join('')}</div>`).join('')
    + (cr.length ? `<details class="credits"><summary>Sample photo credits</summary>${cr.map(m => `<p>${esc(m.caption)}: ${esc(m.credit)}</p>`).join('')}<p>From Wikimedia Commons, resized.</p></details>` : '');
}
function spending(t, ex) {
  if (!ex.length) return '<p class="empty-note">Nothing recorded yet. Add what you spent on food, hotels, tickets and more.</p>';
  const total = sum(ex), cats = byCategory(ex), max = cats[0].total, days = daysBetween(t.start, t.end);
  return `<p class="total">${money(total, t.currency)}</p><p class="sub">${money(Math.round(total / days), t.currency, true)} a day over ${plural(days, 'day')}</p>
    <ul class="bars">${cats.map(c => `<li style="--w:${c.total / max * 100}%">${catIcon(c.name)}<span>${esc(c.name)}</span><small>${Math.round(c.total / total * 100)}%</small><b>${money(c.total, t.currency)}</b><i></i></li>`).join('')}</ul>
    ${groupBy(ex).map(([d, l]) => `<h3>${esc(dayLabel(t, d))}</h3><ul class="exp">${l.map(e => `<li><button data-act="edit-exp" data-id="${esc(e.id)}">${catIcon(e.category)}<span>${esc(e.note || e.category)}<small>${esc(e.category)}</small></span><b>${money(e.amount, t.currency)}</b></button></li>`).join('')}</ul>`).join('')}`;
}

const rated = t => { const o = overall(t); return o ? `<span class="rated">${starRow(o.avg)}<b>${score(o.avg)}</b></span>` : ''; };
function ratings(t, ex) {
  const r = t.ratings || {}, o = overall(t);
  const cats = [...new Set([...Object.keys(CATS).filter(c => c !== 'Other'), ...ex.map(e => e.category), ...Object.keys(r)])];
  return `<div class="overall">${o ? `<p class="total">${score(o.avg)}</p><div>${starRow(o.avg)}<p class="sub">Average of ${o.n} rated ${o.n === 1 ? 'category' : 'categories'}</p></div>` : '<p class="sub">Tap the stars to rate each part of the trip. The overall rating is worked out for you.</p>'}</div>
    <ul class="rate">${cats.map(c => {
      const n = Object.hasOwn(r, c) ? r[c] : 0;
      return `<li>${catIcon(c)}<span>${esc(c)}</span><div role="group" aria-label="${esc(c)} rating">${[1, 2, 3, 4, 5].map(i => `<button class="${i <= n ? 'on' : ''}" data-act="rate" data-id="${esc(t.id)}" data-c="${esc(c)}" data-n="${i}" aria-pressed="${i === n}" aria-label="${plural(i, 'star')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR}"/></svg></button>`).join('')}</div></li>`;
    }).join('')}</ul>
    <p class="sub">Tap the same star again to clear a rating.</p>`;
}

/* ---------- Sheets (forms) ---------- */
const openSheet = html => { sheet.innerHTML = html; if (!sheet.open) sheet.showModal(); sheet.scrollTop = 0; };
const closeSheet = () => { if (!sheet.open) return false; sheet.close(); sheet.innerHTML = ''; return true; };
const head = t => `<div class="shead"><h2>${esc(t)}</h2><button type="button" class="plain" data-act="close-sheet" aria-label="Close">${ICON.close}</button></div>`;
const confirmSheet = (title, text, act, id, label) => openSheet(`${head(title)}<p>${esc(text)}</p><div class="row"><button class="btn" data-act="close-sheet">Keep it</button><button class="btn danger" data-act="${act}" data-id="${esc(id)}">${esc(label)}</button></div>`);

async function tripForm(id, year) {
  const t = id ? await Store.get('trips', id) : {};
  const y = year && +year !== new Date().getFullYear() ? `${year}-01-01` : today();
  const cur = t.currency || DEFAULT_CURRENCY;
  openSheet(`<form id="f-trip" data-id="${esc(id || '')}">${head(id ? 'Edit trip' : 'New trip')}
    <label>Trip name<input id="t-name" name="name" required maxlength="60" value="${esc(t.name)}" placeholder="Summer in Portugal"></label>
    <label>Where<input id="t-place" name="place" maxlength="60" value="${esc(t.place)}" placeholder="Portugal"></label>
    <label class="check"><input id="t-now" type="checkbox" name="ongoing" ${t.ongoing ? 'checked' : ''}><span>I'm on this trip now<small>No last day needed. You can finish the trip later.</small></span></label>
    <div class="row"><label>First day<input id="t-start" type="date" name="start" required value="${esc(t.start || y)}"></label><label class="lastday" ${t.ongoing ? 'hidden' : ''}>Last day<input id="t-end" type="date" name="end" required value="${esc(t.end || y)}"></label></div>
    <label>Currency<select id="t-cur" name="currency">${[...new Set([cur, ...CURRENCIES])].map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <label>Notes<textarea id="t-notes" name="notes" rows="3" maxlength="2000">${esc(t.notes)}</textarea></label>
    <p class="err" role="alert"></p><button class="btn solid wide">${id ? 'Save changes' : 'Create trip'}</button>
    ${id ? `<button type="button" class="btn danger wide" data-act="ask-del-trip" data-id="${esc(id)}">Delete trip</button>` : ''}</form>`);
}
/* ---------- Looks ---------- */
const LOOKS = [['journal', 'Travel journal', 'Paper, taped photo prints and handwriting'], ['airmail', 'Airmail', 'Blue and red stripes with postage stamps']];
const look = () => LOOKS.some(l => l[0] === localGet('look')) ? localGet('look') : 'journal';
function setLook(l) { localSet('look', l); document.documentElement.dataset.look = l; }
/* The preview on claude.ai cannot save files, so backing up is only offered where it works. */
const canSave = !!window.AndroidFiles || self === top;
let busy = '';
const settings = () => openSheet(`${head('Settings')}<h3>Theme</h3><div class="looks">${LOOKS.map(([k, n, about]) => `<button data-act="set-look" data-l="${k}" data-look="${k}" aria-pressed="${document.documentElement.dataset.look === k}"><span class="swatch"><i></i><i></i><i></i></span><b>${n}</b><small>${about}</small></button>`).join('')}</div>
  <h3>Backup</h3><p>Save every trip, photo and video to one file. Keep it somewhere other than this phone, such as Google Drive.</p>
  <p id="b-state" class="sub" role="status">${busy || (localGet('backedUp') ? `Last backup: ${esc(fmtDate(localGet('backedUp'), { month: 'long', day: 'numeric', year: 'numeric' }))}` : 'No backup yet')}</p>
  ${canSave ? `<button class="btn solid wide" data-act="backup" ${busy ? 'disabled' : ''}>Back up to a file</button>` : '<p class="sub">Backing up works in the installed app.</p>'}
  <button class="btn wide" data-act="pick-restore" ${busy ? 'disabled' : ''}>Restore from a file</button>`);
const setBusy = s => { busy = s; const e = $('#b-state'); if (e && s) e.textContent = s; $$('[data-act=backup],[data-act=pick-restore]', sheet).forEach(b => { b.disabled = !!s; }); };
const percent = w => p => setBusy(`${w}, ${Math.floor(p * 100)}%. Keep the app open.`);

async function backup() {
  if (busy) return;
  setBusy('Preparing the backup');
  try {
    const r = await Backup.save(percent('Saving'));
    if (r) { localSet('backedUp', today()); toast(`Backed up ${plural(r.trips, 'trip')} and ${r.media.toLocaleString()} photos and videos`); }
  } catch (e) { console.error(e); toast('The backup could not be finished, so there is no usable file. Check your free space and try again.'); }
  setBusy(''); if ($('#b-state')) settings();
}
let opened = null;
$('#restorer').addEventListener('change', async e => {
  const f = e.target.files[0]; if (!f || busy) return;
  setBusy('Reading the backup');
  try {
    opened = await Backup.open(f);
    const when = /^\d{4}-\d\d-\d\d/.test(opened.savedAt) ? ` from ${fmtDate(toISO(new Date(opened.savedAt)), { month: 'long', day: 'numeric', year: 'numeric' })}` : '';
    openSheet(`${head('Restore this backup?')}<p>This backup${esc(when)} has ${plural(opened.trips.length, 'trip')}, ${opened.media.length} photos and videos, and ${plural(opened.expenses.length, 'expense')}.</p><p class="gap">They will be added to this app. If a trip is already here, its details go back to how they were in the backup. Nothing is deleted.</p><div class="row"><button class="btn" data-act="close-sheet">Cancel</button><button class="btn solid" data-act="restore">Restore</button></div>`);
  } catch (err) {
    console.error(err);
    toast(err.message === 'newer' ? 'This backup was made by a newer version of the app. Update the app first.' : err.message === 'not-a-backup' ? 'That file is not a complete My Travels backup.' : 'That file could not be read. Copy it to this phone and try again.');
  }
  e.target.value = ''; busy = ''; setBusy('');
});
async function restore() {
  if (busy || !opened) return;
  const b = opened; settings(); setBusy('Restoring');
  try {
    const missing = await Backup.restore(b, percent('Restoring'));
    toast(missing ? `Restored, but ${missing.toLocaleString()} of the photos and videos in the file were damaged.` : `Restored ${plural(b.trips.length, 'trip')}`);
  } catch (e) { console.error(e); toast(e?.name === 'QuotaExceededError' ? 'Your phone ran out of storage space before everything was restored. Free some up and restore again.' : 'The restore stopped early. Nothing you had was deleted. Try again.'); }
  opened = null; setBusy(''); if ($('#b-state')) settings();
  await route(true);
}
const localGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const localSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* optional convenience */ } };

async function expForm(tripId, id) {
  const e = id ? await Store.get('expenses', id) : {}, t = await Store.get('trips', tripId || e.tripId);
  const used = (await Store.all('expenses')).map(x => x.category), cats = [...new Set([...Object.keys(CATS), ...used])], sel = e.category || 'Food';
  const now = today(), date = e.date || (now >= t.start && now <= t.end ? now : t.start);
  openSheet(`<form id="f-exp" data-id="${esc(id || '')}" data-trip="${esc(t.id)}">${head(id ? 'Edit expense' : 'Add expense')}
    <label>Amount in ${esc(t.currency)}<input id="e-amt" name="amount" required inputmode="decimal" autocomplete="off" class="amt" value="${esc(e.amount)}" placeholder="0"></label>
    <fieldset><legend>Category</legend><div class="chips">${cats.map(c => `<label><input type="radio" name="category" value="${esc(c)}" ${c === sel ? 'checked' : ''}><span>${catIcon(c)}${esc(c)}</span></label>`).join('')}<label><input type="radio" name="category" value=""><span>${ICON.plus}New category</span></label></div></fieldset>
    <label class="newcat" hidden>New category name<input id="e-new" name="newcat" maxlength="24" placeholder="Souvenirs"></label>
    <label>What was it?<input id="e-note" name="note" maxlength="80" value="${esc(e.note)}" placeholder="Dinner by the river"></label>
    <label>Date<input id="e-date" type="date" name="date" required value="${esc(date)}"></label>
    <p class="err" role="alert"></p><button class="btn solid wide">${id ? 'Save changes' : 'Add expense'}</button>
    ${id ? `<button type="button" class="btn danger wide" data-act="del-exp" data-id="${esc(id)}">Delete expense</button>` : ''}</form>`);
}
/* Accepts 1234.50, 1,234.50 and 1.234,50. */
function parseAmount(s) {
  s = s.replace(/[^\d.,]/g, '');
  const i = Math.max(s.lastIndexOf('.'), s.lastIndexOf(','));
  if (i >= 0) {
    const dec = s.slice(i + 1), both = s.includes('.') && s.includes(','), many = s.split(s[i]).length > 2;
    s = (!both && (dec.length === 3 || many)) ? s.replace(/[.,]/g, '') : s.slice(0, i).replace(/[.,]/g, '') + '.' + dec;
  }
  const n = Math.round(parseFloat(s) * 100) / 100;
  return n > 0 && n < 1e12 ? n : null;
}

sheet.addEventListener('change', e => {
  if (e.target.name === 'ongoing') {
    const on = e.target.checked, start = $('[name=start]', sheet), end = $('[name=end]', sheet);
    $('.lastday', sheet).hidden = on;
    if (start.value > today()) start.value = today();
    if (!on && end.value < start.value) end.value = start.value;
  }
  if (e.target.name === 'category') { const n = $('.newcat', sheet); n.hidden = e.target.value !== ''; if (!n.hidden) $('input', n).focus(); } });
sheet.addEventListener('input', e => {
  const err = $('.err', sheet); if (err) err.textContent = '';
  if (e.target.name === 'start') { const end = $('[name=end]', sheet); if (end.value < e.target.value) end.value = e.target.value; } });
sheet.addEventListener('click', e => { if (e.target === sheet) closeSheet(); });
sheet.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, d = Object.fromEntries(new FormData(f)), err = m => { $('.err', f).textContent = m; };
  if (f.id === 'f-trip') {
    if (!d.name.trim()) return err('Give the trip a name.');
    if (d.ongoing && d.start > today()) return err('A trip you are on now cannot start in the future.');
    if (d.ongoing) d.end = today();
    if (d.end < d.start) return err('The last day is before the first day.');
    const old = f.dataset.id ? await Store.get('trips', f.dataset.id) : { id: uid() };
    const t = { ...old, name: d.name.trim(), place: d.place.trim(), start: d.start, end: d.end, currency: d.currency, notes: d.notes.trim(), ongoing: !!d.ongoing };
    await attempt(async () => { await Store.put('trips', t); closeSheet(); if (f.dataset.id) await route(); else { tab = 'media'; location.hash = 'trip-' + t.id; } }, 'The trip could not be saved.');
  } else if (f.id === 'f-finish') {
    const t = await Store.get('trips', f.dataset.id);
    if (d.end < t.start) return err('The last day is before the first day.');
    await attempt(async () => { await Store.put('trips', { ...t, end: d.end, ongoing: false }); closeSheet(); await route(true); toast('Trip finished. Play Wrapped to look back on it.'); }, 'The trip could not be finished.');
  } else if (f.id === 'f-exp') {
    const amount = parseAmount(d.amount), category = (d.category || d.newcat || '').trim();
    if (!amount) return err('Enter an amount above zero.');
    if (!category) return err('Name the new category.');
    const old = f.dataset.id ? await Store.get('expenses', f.dataset.id) : { id: uid(), tripId: f.dataset.trip, added: Date.now() };
    await attempt(async () => { await Store.put('expenses', { ...old, amount, category, note: d.note.trim(), date: d.date }); closeSheet(); await route(); }, 'The expense could not be saved.');
  } else if (f.id === 'f-media') {
    const m = await Store.get('media', f.dataset.id);
    await attempt(async () => { await Store.put('media', { ...m, caption: d.caption.trim(), date: d.date }); closeSheet(); await route(); if (!viewer.hidden) openViewer(m.id); }, 'The details could not be saved.');
  }
});

/* ---------- Adding media ---------- */
picker.addEventListener('change', async () => {
  const files = [...picker.files], t = await Store.get('trips', pickTrip); picker.value = '';
  if (!files.length || !t) return;
  let ok = 0, bad = 0, n = 0;
  for (const f of files) {
    toast(`Adding ${++n} of ${files.length}`);
    const kind = f.type.startsWith('video/') ? 'video' : f.type.startsWith('image/') ? 'photo' : null;
    if (!kind) { bad++; continue; }
    try {
      const thumb = await makeThumb(f, kind);
      const mod = f.lastModified ? toISO(new Date(f.lastModified)) : '';
      const date = (kind === 'photo' && await exifDate(f)) || (mod >= t.start && mod <= t.end ? mod : t.start);
      await Store.put('media', { id: uid(), tripId: t.id, kind, blob: f, thumb, date, caption: '', added: Date.now() + n });
      ok++;
    } catch (e) {
      console.error(e);
      if (e && e.name === 'QuotaExceededError') { toast(`Your phone ran out of storage space after ${ok} of ${files.length}.`); await route(); return; }
      bad++;
    }
  }
  toast(bad ? `Added ${ok}. ${plural(bad, 'file')} could not be opened.` : `Added ${plural(ok, 'item')}`);
  await route();
});

/* ---------- Viewer ---------- */
function openViewer(id) {
  viewer.hidden = false; document.body.classList.add('locked');
  viewer.innerHTML = `<div class="reel">${viewList.map(m => `<figure data-id="${esc(m.id)}">${m.kind === 'video' ? `<video controls playsinline preload="none" ${urlOf(m) ? `poster="${urlOf(m)}"` : ''} data-src="1"></video>` : `<img loading="lazy" src="${urlOf(m, true)}" alt="${esc(m.caption)}">`}
      <figcaption>${m.caption ? `<b>${esc(m.caption)}</b>` : ''}<span>${esc(fmtDate(m.date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }))}</span></figcaption></figure>`).join('')}</div>
    <div class="vbar"><button class="round" data-act="close-view" aria-label="Close">${ICON.close}</button><span></span><button class="round" data-act="edit-media" aria-label="Edit details">${ICON.edit}</button></div>
    <button class="round vnav l" data-act="vprev" aria-label="Previous">${ICON.back}</button><button class="round vnav r" data-act="vnext" aria-label="Next">${ICON.next}</button>`;
  $$('video', viewer).forEach(v => { v.src = urlOf(viewList.find(m => m.id === v.closest('figure').dataset.id), true); });
  const reel = $('.reel', viewer);
  reel.scrollLeft = Math.max(0, viewList.findIndex(m => m.id === id)) * reel.clientWidth;
  let was = -1;
  reel.onscroll = () => { const i = vIndex(); if (i !== was) { was = i; $$('video', reel).forEach((v) => v.pause()); } };
}
const vIndex = () => { const r = $('.reel', viewer); return Math.round(r.scrollLeft / r.clientWidth); };
const vMove = d => { const r = $('.reel', viewer); r.scrollTo({ left: (vIndex() + d) * r.clientWidth, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
const closeViewer = () => { if (viewer.hidden) return false; viewer.hidden = true; viewer.innerHTML = ''; document.body.classList.remove('locked'); return true; };
addEventListener('keydown', e => { if (viewer.hidden || sheet.open) return; if (e.key === 'Escape') closeViewer(); if (e.key === 'ArrowRight') vMove(1); if (e.key === 'ArrowLeft') vMove(-1); });

/* ---------- Actions ---------- */
const ACT = {
  year: d => $('#y' + d.y).scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }),
  'new-trip': d => tripForm(null, d.y), 'edit-trip': d => tripForm(d.id),
  open: d => { tab = 'media'; location.hash = 'trip-' + d.id; }, home: () => { location.hash = ''; },
  wrap: async d => { const { trip, media, ex } = await load(d.id); Wrapped.open(trip, media, ex); },
  tab: async d => { const y = scrollY; tab = d.t; await route(true); scrollTo(0, Math.min(y, document.body.scrollHeight)); },
  rate: async d => {
    const t = await Store.get('trips', d.id), r = new Map(Object.entries(t.ratings || {})), n = +d.n;
    if (r.get(d.c) === n) r.delete(d.c); else r.set(d.c, n);
    await attempt(async () => {
      await Store.put('trips', { ...t, ratings: Object.fromEntries(r) });
      await ACT.tab({ t: 'stars' });
      $$('.rate button').find(b => b.dataset.c === d.c && b.dataset.n === d.n)?.focus({ preventScroll: true });
    }, 'The rating could not be saved.');
  },
  settings, 'set-look': d => { setLook(d.l); settings(); }, backup, restore,
  'pick-restore': () => $('#restorer').click(),
  'add-media': d => { pickTrip = d.id; picker.click(); },
  'new-exp': d => expForm(d.id), 'edit-exp': d => expForm(null, d.id),
  'del-exp': async d => { await attempt(() => Store.del('expenses', d.id), 'The expense could not be deleted.'); closeSheet(); await route(true); toast('Expense deleted'); },
  'ask-finish': async d => {
    const t = await Store.get('trips', d.id);
    openSheet(`<form id="f-finish" data-id="${esc(t.id)}">${head('Finish this trip?')}<label>Last day<input id="fin-end" type="date" name="end" required min="${esc(t.start)}" value="${esc(t.end)}"></label><p class="err" role="alert"></p><p class="sub gap">You can still add photos and expenses afterwards.</p><button class="btn solid wide">Finish trip</button></form>`);
  },
  'ask-del-trip': async d => { const { trip, media, ex } = await load(d.id); confirmSheet(`Delete ${trip.name}?`, `This removes ${media.length} photos and videos and ${plural(ex.length, 'expense')} from the app. It cannot be undone. Originals in your phone's gallery stay where they are.`, 'del-trip', d.id, 'Delete trip'); },
  'del-trip': async d => { const { media } = await load(d.id); await attempt(async () => { await Store.delTrip(d.id); media.forEach(m => dropUrls(m.id)); closeSheet(); if (location.hash) location.hash = ''; else await route(); toast('Trip deleted'); }, 'The trip could not be deleted.'); },
  'close-sheet': closeSheet, 'close-view': closeViewer, vprev: () => vMove(-1), vnext: () => vMove(1),
  view: d => openViewer(d.id),
  'edit-media': () => {
    const m = viewList[vIndex()];
    openSheet(`<form id="f-media" data-id="${esc(m.id)}">${head(m.kind === 'video' ? 'Edit video' : 'Edit photo')}<label>Caption<input id="m-cap" name="caption" maxlength="120" value="${esc(m.caption)}"></label><label>Date taken<input id="m-date" type="date" name="date" required value="${esc(m.date)}"></label>
      <button class="btn solid wide">Save changes</button><button type="button" class="btn wide" data-act="cover" data-id="${esc(m.id)}">Use as trip cover</button><button type="button" class="btn danger wide" data-act="ask-del-media" data-id="${esc(m.id)}">Delete</button></form>`);
  },
  cover: async d => { const m = await Store.get('media', d.id), t = await Store.get('trips', m.tripId); await attempt(async () => { await Store.put('trips', { ...t, coverId: m.id }); closeSheet(); await route(true); toast('Cover updated'); }, 'The cover could not be changed.'); },
  'ask-del-media': d => confirmSheet('Delete this from the trip?', 'It is removed from the app and cannot be undone. The original in your phone\'s gallery stays where it is.', 'del-media', d.id, 'Delete'),
  'del-media': async d => { await attempt(async () => { await Store.del('media', d.id); closeSheet(); closeViewer(); await route(true); dropUrls(d.id); toast('Deleted'); }, 'It could not be deleted.'); },
  sample: () => attempt(async () => { toast('Loading the sample trip'); await loadSample(); await route(); }, 'The sample trip could not be loaded.'),
};
document.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b.dataset); });

/* The Android back button calls this. Returns true when the app handled it. */
window.appBack = () => { if (closeSheet() || Wrapped.close() || closeViewer()) return true; if (location.hash.length > 1) { location.hash = ''; return true; } return false; };

/* ---------- Sample trip ---------- */
async function loadSample() {
  const s = await (await fetch('sample/sample.json')).json();
  const media = await Promise.all(s.media.map(async (m, i) => {
    const blob = await (await fetch('sample/' + m.file)).blob();
    const typed = new Blob([blob], { type: m.type });
    return { id: `sample-m${i}`, tripId: s.trip.id, kind: m.kind, blob: typed, thumb: m.poster ? new Blob([await (await fetch('sample/' + m.poster)).blob()], { type: 'image/jpeg' }) : await makeThumb(typed, m.kind), date: m.date, caption: m.caption, credit: m.credit, added: i };
  }));
  for (const m of media) await Store.put('media', m);
  for (const [i, e] of s.expenses.entries()) await Store.put('expenses', { id: `sample-e${i}`, tripId: s.trip.id, added: i, ...e });
  await Store.put('trips', { ...s.trip, sample: true, coverId: `sample-m${s.cover}` });
  await Store.put('meta', { id: 'seeded', at: Date.now() });
}

/* A trip in progress gains a day at midnight, so refresh when the app comes back on a new day. */
let shownOn = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || shownOn === today()) return;
  shownOn = today();
  if (!sheet.open && viewer.hidden && $('#wrapped').hidden) route(true);
});

let homeY = 0;
async function route(keep) {
  const m = location.hash.match(/^#trip-([\w-]+)$/), was = app.className;
  if (m) { if (was === 'home') homeY = scrollY; await renderTrip(m[1]); if (was === 'home' && keep !== true) scrollTo(0, 0); }
  else { await renderHome(); if (was === 'tripview') scrollTo(0, homeY); }
}
addEventListener('hashchange', () => { closeSheet(); Wrapped.close(); closeViewer(); route(); });

(async () => {
  setLook(look());
  Wrapped.init();
  await Store.init();
  if (!(await Store.get('meta', 'seeded').catch(() => null))) {
    app.innerHTML = '<p class="center boot">Setting up your timeline</p>';
    await attempt(loadSample, 'The sample trip could not be loaded.');
  }
  await route();
  try { navigator.storage?.persist?.(); } catch { /* best effort */ }
})();
