/* Full-screen animated recap of one trip. Slides with no data behind them are left out. */
const Wrapped = (() => {
  const root = () => $('#wrapped');
  const MS = 5500;
  let slides = [], at = 0, raf = 0, elapsed = 0, last = 0, held = false, onClose = null, opener = null;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const stamp = (m, cls = '') => m ? `<figure class="stamp ${cls}"><img src="${urlOf(m)}" alt="${esc(m.caption || '')}"></figure>` : '';
  const count = (n, fmt = '') => `<span class="count" data-n="${n}" data-f="${fmt}">0</span>`;

  /* Picks photos spread evenly over the trip. */
  const spread = (l, n) => l.length <= n ? l : Array.from({ length: n }, (_, i) => l[Math.floor(i * l.length / n)]);

  function build(trip, media, ex) {
    const pics = media.filter(m => urlOf(m)), photos = media.filter(m => m.kind === 'photo'), vids = media.filter(m => m.kind === 'video');
    const cover = media.find(m => m.id === trip.coverId && urlOf(m)) || pics[0];
    const days = daysBetween(trip.start, trip.end), cur = trip.currency;
    const s = [];

    s.push({ cls: 'w-cover', html: `${cover ? `<img class="bleed" src="${urlOf(cover, cover.kind === 'photo')}" alt="">` : ''}
      <div class="w-body low"><h2 class="mega">${esc(trip.name)}</h2><p class="lead">${esc(fmtRange(trip.start, trip.end))}. Here is how it went.</p></div>` });

    s.push({ cls: 'w-blue', html: `<div class="w-body"><p class="lead">You were away for</p><p class="giant">${count(days)}</p><p class="lead big">${days === 1 ? 'day' : 'days'}${trip.place ? ` in ${esc(trip.place)}` : ''}</p></div>
      <div class="fan">${spread(pics, 3).map(m => stamp(m)).join('')}</div>` });

    if (media.length) {
      const parts = [photos.length && plural(photos.length, 'photo'), vids.length && plural(vids.length, 'video')].filter(Boolean).join(' and ');
      s.push({ cls: 'w-white', html: `<div class="w-body up"><h2 class="mega">${parts}</h2><p class="lead">made it home with you.</p></div>
        <div class="mosaic n${Math.min(9, pics.length)}">${spread(pics, 9).map((m, i) => `<img style="--i:${i}" src="${urlOf(m)}" alt="">`).join('')}</div>` });
    }

    const perDay = new Map(); media.forEach(m => perDay.set(m.date, [...(perDay.get(m.date) || []), m]));
    const busy = [...perDay].sort((a, b) => b[1].length - a[1].length)[0];
    if (busy && perDay.size > 1 && busy[1].length > 1) {
      s.push({ cls: 'w-yellow', html: `<div class="w-body up"><p class="lead">Your camera worked hardest on</p><h2 class="mega">${esc(fmtDay(busy[0]))}</h2><p class="lead">${busy[1].length} of your ${media.length} memories are from that day.</p></div>
        <div class="fan">${busy[1].filter(m => urlOf(m)).slice(0, 3).map(m => stamp(m)).join('')}</div>` });
    }

    if (vids.length) {
      const v = vids[vids.length - 1];
      s.push({ cls: 'w-cover', ms: 8000, html: `<video class="bleed" muted playsinline loop preload="auto" src="${urlOf(v, true)}"></video>
        <div class="w-body low"><h2 class="mega">${esc(v.caption || 'This moment')}</h2><p class="lead">${esc(fmtDay(v.date))}</p></div>` });
    }

    const total = sum(ex), cats = byCategory(ex);
    if (total > 0) {
      s.push({ cls: 'w-red', html: `<div class="w-body"><p class="lead">The whole trip cost</p><p class="giant money">${count(total, cur)}</p><p class="lead big">about ${money(Math.round(total / days), cur, true)} a day</p></div>` });
      if (cats.length > 1) {
        const top = cats.slice(0, 6), max = top[0].total;
        s.push({ cls: 'w-navy', html: `<div class="w-body up"><p class="lead">Your top category was</p><h2 class="mega">${esc(top[0].name)}</h2></div>
          <ul class="w-bars">${top.map((c, i) => `<li style="--i:${i};--w:${c.total / max * 100}%"><span>${esc(c.name)}</span><b>${money(Math.round(c.total), cur, true)}</b><i></i></li>`).join('')}</ul>` });
      }
      const big = ex.reduce((a, b) => b.amount > a.amount ? b : a);
      if (ex.length > 2) s.push({ cls: 'w-blue', html: `<div class="w-body"><p class="lead">Your biggest splurge</p><h2 class="mega">${esc(big.note || big.category)}</h2><p class="lead big">${money(big.amount, cur)} on ${esc(fmtDate(big.date, { month: 'long', day: 'numeric' }))}</p></div>` });
    }

    const o = overall(trip);
    if (o) {
      const best = Object.entries(trip.ratings).filter(([, n]) => n >= 1).sort((a, b) => b[1] - a[1]);
      s.push({ cls: 'w-yellow', html: `<div class="w-body up"><p class="lead">You rated this trip</p><p class="giant score">${score(o.avg)}</p>${starRow(o.avg)}</div>
        <ul class="w-rates">${best.slice(0, 6).map(([c, n], i) => `<li style="--i:${i}"><span>${esc(c)}</span>${starRow(n)}</li>`).join('')}</ul>` });
    }

    s.push({ cls: 'w-white end', html: `<div class="w-body up"><h2 class="mega">${esc(trip.name)}</h2><p class="lead">${esc(fmtRange(trip.start, trip.end))}</p></div>
      ${cover ? stamp(cover, 'big') : ''}
      <dl class="w-sum"><div><dt>Days</dt><dd>${days}</dd></div>${photos.length ? `<div><dt>Photos</dt><dd>${photos.length}</dd></div>` : ''}${vids.length ? `<div><dt>Videos</dt><dd>${vids.length}</dd></div>` : ''}${total > 0 ? `<div><dt>Spent</dt><dd>${money(Math.round(total), cur, true)}</dd></div>` : ''}${o ? `<div><dt>Rating</dt><dd>${score(o.avg)} / 5</dd></div>` : ''}</dl>
      <div class="w-end"><button class="btn solid" data-w="replay">Watch again</button><button class="btn" data-w="close">Done</button></div>` });
    return s;
  }

  function runCounts(el) {
    $$('.count', el).forEach(c => {
      const n = +c.dataset.n, f = c.dataset.f, show = v => c.textContent = f ? money(Math.round(v), f, true) : Math.round(v).toLocaleString();
      if (calm.matches) return show(n);
      const t0 = performance.now();
      const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / 1300)); show(n * (1 - (1 - k) ** 4)); if (k < 1 && c.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }

  function show(i) {
    at = Math.max(0, Math.min(slides.length - 1, i)); elapsed = 0; last = 0;
    const s = slides[at], stage = $('.w-stage', root());
    stage.innerHTML = `<section class="w-slide ${s.cls}">${s.html}</section>`;
    root().dataset.tone = /white|yellow/.test(s.cls) ? 'light' : 'dark';
    $$('.w-prog i', root()).forEach((b, k) => b.style.setProperty('--p', k < at ? 1 : 0));
    runCounts(stage);
    const v = $('video', stage); if (v) v.play().catch(() => {});
  }
  function tick(t) {
    raf = requestAnimationFrame(tick);
    const dt = last ? Math.min(100, t - last) : 0; last = t;
    if (held || calm.matches || document.hidden) return;
    const ms = slides[at].ms || MS; elapsed += dt;
    $$('.w-prog i', root())[at].style.setProperty('--p', Math.min(1, elapsed / ms));
    if (elapsed >= ms && at < slides.length - 1) show(at + 1);
  }

  function open(trip, media, ex, done) {
    slides = build(trip, media, ex); onClose = done; opener = document.activeElement; held = false;
    const r = root(); r.hidden = false; $('#toast').classList.remove('on'); document.body.classList.add('locked');
    r.innerHTML = `<div class="w-stage"></div><div class="w-prog">${slides.map(() => '<i></i>').join('')}</div>
      <button class="w-nav prev" data-w="prev" aria-label="Previous slide"></button><button class="w-nav next" data-w="next" aria-label="Next slide"></button>
      <button class="w-close" data-w="close" aria-label="Close">${ICON.close}</button>`;
    show(0); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); $('.w-close', r).focus({ preventScroll: true });
  }
  function close() {
    if (root().hidden) return false;
    cancelAnimationFrame(raf); root().hidden = true; root().innerHTML = ''; document.body.classList.remove('locked');
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
    if (onClose) onClose();
    return true;
  }

  function init() {
    const r = root(); let downAt = 0;
    r.addEventListener('pointerdown', () => { downAt = performance.now(); held = true; const v = $('video', r); if (v) v.pause(); });
    const up = () => { held = false; const v = $('video', r); if (v) v.play().catch(() => {}); };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    r.addEventListener('contextmenu', e => e.preventDefault());
    r.addEventListener('click', e => {
      const a = e.target.closest('[data-w]')?.dataset.w; if (!a) return;
      if (a === 'close') return close();
      if (a === 'replay') return show(0);
      if (e.detail && performance.now() - downAt > 350) return; /* a long press only pauses */
      show(at + (a === 'next' ? 1 : -1));
    });
    addEventListener('keydown', e => {
      if (r.hidden) return;
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') show(at + 1); else if (e.key === 'ArrowLeft') show(at - 1);
    });
  }
  return { open, close, init, get count() { return slides.length; } };
})();
