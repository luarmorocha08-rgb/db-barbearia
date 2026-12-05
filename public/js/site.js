import { $, $$, esc, brl, api, toast, busy, longDate, dateBR, todaySP, monthName, maskPhone, pointerGlow, reduceMotion, phoneBR, STATUS, statusBadge } from './ui.js';

const CATS = { all: 'Todos', fade: 'Degradê / Fade', social: 'Corte social', americano: 'Corte americano', freestyle: 'Freestyle', navalhado: 'Navalhado', trancas: 'Tranças', outros: 'Outros estilos' };
const WEEK = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const ICON = {
  clock: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  scissors: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/></svg>',
  user: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  cal: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  doc: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/></svg>',
  lock: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 21s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
  ig: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="currentColor"/></svg>',
};

let INFO = null;

// ======================= animações e interações =======================
function splitWords() {
  $$('.reveal-words').forEach((el) => {
    let i = 0;
    el.innerHTML = el.textContent.trim().split(/\s+/).map((w) => `<span class="w"><span style="--i:${i++}">${esc(w)}</span></span>`).join(' ');
  });
}
function observeReveals(root = document) {
  const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15, rootMargin: '0px 0px -40px 0px' });
  $$('.reveal, .reveal-scale, .reveal-words', root).forEach((el) => io.observe(el));
}
function parallax() {
  if (reduceMotion()) return;
  const els = $$('[data-parallax]');
  let ticking = false;
  const run = () => {
    els.forEach((el) => {
      const r = el.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) return;
      el.style.transform = `translate3d(0, ${(-r.top) * Number(el.dataset.parallax)}px, 0)`;
    });
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } }, { passive: true });
  run();
}
function heroDepth() {
  if (reduceMotion() || matchMedia('(pointer: coarse)').matches) return;
  const hero = $('.hero'); const items = $$('[data-depth]');
  hero.addEventListener('pointermove', (e) => {
    const x = e.clientX / innerWidth - 0.5, y = e.clientY / innerHeight - 0.5;
    items.forEach((el) => { const d = Number(el.dataset.depth); el.style.transform = `translate3d(${-x * d}px, ${-y * d}px, 0) rotateY(${x * 6}deg) rotateX(${-y * 6}deg)`; });
  });
}
function navBehaviour() {
  const nav = $('.nav'); let last = 0;
  addEventListener('scroll', () => {
    const y = scrollY;
    nav.classList.toggle('scrolled', y > 30);
    nav.classList.toggle('hide', y > 500 && y > last && !document.body.classList.contains('menu-open'));
    last = y;
  }, { passive: true });
  const links = $$('.nav-links a');
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  $$('main section[id]').forEach((s) => io.observe(s));

  const burger = $('.burger'), menu = $('.mobile-menu');
  const toggle = (open) => {
    burger.setAttribute('aria-expanded', open); menu.classList.toggle('open', open); menu.setAttribute('aria-hidden', !open);
    document.body.classList.toggle('menu-open', open); document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.onclick = () => toggle(burger.getAttribute('aria-expanded') !== 'true');
  $$('a', menu).forEach((a) => a.addEventListener('click', () => toggle(false)));
}
function cursor() {
  if (matchMedia('(pointer: coarse)').matches || reduceMotion()) return;
  const c = $('.cursor'); let x = 0, y = 0, cx = 0, cy = 0;
  addEventListener('pointermove', (e) => { x = e.clientX; y = e.clientY; c.classList.add('on'); c.classList.toggle('hover', !!e.target.closest('a, button, .tile, .opt, .slot, .cal-day')); });
  document.addEventListener('pointerleave', () => c.classList.remove('on'));
  const loop = () => { cx += (x - cx) * 0.2; cy += (y - cy) * 0.2; c.style.transform = `translate3d(${cx}px, ${cy}px, 0)`; requestAnimationFrame(loop); };
  loop();
}

// ======================= serviços =======================
function renderServices() {
  const grid = $('#serviceGrid');
  if (!INFO.services.length) { grid.innerHTML = '<p class="empty">Serviços em atualização. Fale com a gente pelo WhatsApp.</p>'; return; }
  if (INFO.services.some((s) => s.is_demo)) $('#servicesNote').innerHTML = '<span class="demo-flag">Valores demonstrativos</span><br>Preços e durações serão definidos pela barbearia no painel administrativo.';
  grid.innerHTML = INFO.services.map((s, i) => `
    <article class="svc reveal" style="--d:${(i % 4) * 0.08}s">
      <div class="svc-media">${s.image ? `<img src="${esc(s.image)}" alt="" loading="lazy">` : '<div class="mono"><img src="/img/logo-db.svg" alt=""></div>'}</div>
      <div class="svc-body">
        <div class="svc-top"><h3>${esc(s.name)}</h3><span class="price">${brl(s.price_cents)}</span></div>
        <p>${esc(s.description)}</p>
        <div class="svc-foot"><span class="svc-dur">${ICON.clock} ${s.duration_min} min</span><button class="btn btn-sm" data-book="${s.id}">Agendar</button></div>
      </div>
    </article>`).join('');
  grid.addEventListener('click', (e) => {
    const b = e.target.closest('[data-book]'); if (!b) return;
    Booking.selectService(Number(b.dataset.book), true);
    $('#agendar').scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth' });
  });
  observeReveals(grid);
}

// ======================= galeria =======================
function renderGallery() {
  const g = INFO.gallery;
  const present = ['all', ...Object.keys(CATS).filter((k) => k !== 'all' && g.some((x) => x.category === k))];
  $('#galleryFilters').innerHTML = present.map((k) => `<button class="chip" role="tab" aria-selected="${k === 'all'}" data-cat="${k}">${CATS[k]}</button>`).join('');
  const wrap = $('#gallery');
  if (!g.length) { wrap.innerHTML = '<p class="empty">Em breve novos trabalhos por aqui.</p>'; return; }
  wrap.innerHTML = g.map((x, i) => `<figure class="tile" data-cat="${x.category}" data-i="${i}" tabindex="0" role="button" aria-label="Ampliar foto: ${esc(CATS[x.category] || '')}">
    <img src="${esc(x.image)}" alt="${esc(x.title || CATS[x.category] || 'Corte')} — Barbearia DB" loading="lazy"><figcaption>${esc(CATS[x.category] || x.title)}</figcaption></figure>`).join('');

  const tilesIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('enter'); tilesIO.unobserve(e.target); } }), { threshold: 0.1 });
  $$('.tile', wrap).forEach((t, i) => { t.style.setProperty('--i', i % 8); tilesIO.observe(t); });

  $('#galleryFilters').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]'); if (!b) return;
    $$('.chip').forEach((c) => c.setAttribute('aria-selected', c === b));
    let i = 0;
    $$('.tile', wrap).forEach((t) => {
      const show = b.dataset.cat === 'all' || t.dataset.cat === b.dataset.cat;
      t.classList.toggle('hidden-tile', !show);
      t.classList.remove('enter');
      if (show) { t.style.setProperty('--i', i++); void t.offsetWidth; t.classList.add('enter'); }
    });
  });

  // lightbox
  const lb = $('#lightbox'), img = $('img', lb), cap = $('figcaption', lb);
  let idx = 0;
  const visible = () => $$('.tile:not(.hidden-tile)', wrap);
  const show = (n) => {
    const v = visible(); idx = (n + v.length) % v.length;
    const item = g[Number(v[idx].dataset.i)];
    img.classList.remove('ready');
    setTimeout(() => { img.src = item.image; img.alt = $('img', v[idx]).alt; cap.textContent = CATS[item.category] || ''; img.onload = () => img.classList.add('ready'); if (img.complete) img.classList.add('ready'); }, 120);
  };
  const open = (tile) => { idx = visible().indexOf(tile); lb.classList.add('open'); lb.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden'; show(idx); $('.lb-x', lb).focus(); };
  const close = () => { lb.classList.remove('open'); lb.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; };
  wrap.addEventListener('click', (e) => { const t = e.target.closest('.tile'); if (t) open(t); });
  wrap.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { const t = e.target.closest('.tile'); if (t) { e.preventDefault(); open(t); } } });
  $('.lb-x', lb).onclick = close; $('.lb-prev', lb).onclick = () => show(idx - 1); $('.lb-next', lb).onclick = () => show(idx + 1);
  lb.addEventListener('click', (e) => { if (e.target === lb) close(); });
  addEventListener('keydown', (e) => { if (!lb.classList.contains('open')) return; if (e.key === 'Escape') close(); if (e.key === 'ArrowLeft') show(idx - 1); if (e.key === 'ArrowRight') show(idx + 1); });
  let sx = 0; lb.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener('touchend', (e) => { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); });
}

// ======================= calendário reutilizável =======================
function calendar(container, { days, selected, onPick }) {
  const open = new Map(days.map((d) => [d.date, d.open]));
  const first = days[0].date, lastD = days[days.length - 1].date;
  let view = (selected || first).slice(0, 7);
  const today = todaySP();
  const draw = () => {
    const [y, m] = view.split('-').map(Number);
    const startWd = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
    const nDays = new Date(Date.UTC(y, m, 0)).getUTCDate();
    let cells = '';
    for (let i = 0; i < startWd; i++) cells += '<span></span>';
    for (let d = 1; d <= nDays; d++) {
      const ds = `${view}-${String(d).padStart(2, '0')}`;
      const ok = open.get(ds) === true;
      cells += `<button type="button" class="cal-day ${ds === today ? 'today' : ''}" data-d="${ds}" ${ok ? '' : 'disabled'} aria-pressed="${ds === selected}" aria-label="${longDate(ds)}${ok ? '' : ' (indisponível)'}">${d}</button>`;
    }
    container.innerHTML = `<div class="cal-head"><button type="button" data-nav="-1" aria-label="Mês anterior" ${view <= first.slice(0, 7) ? 'disabled' : ''}>‹</button>
      <span>${monthName(m - 1)} ${y}</span><button type="button" data-nav="1" aria-label="Próximo mês" ${view >= lastD.slice(0, 7) ? 'disabled' : ''}>›</button></div>
      <div class="cal-grid">${['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((w) => `<span class="wd">${w}</span>`).join('')}${cells}</div>`;
  };
  container.onclick = (e) => {
    const n = e.target.closest('[data-nav]');
    if (n) { const [y, m] = view.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + Number(n.dataset.nav), 1)); view = d.toISOString().slice(0, 7); draw(); return; }
    const b = e.target.closest('.cal-day'); if (!b || b.disabled) return;
    selected = b.dataset.d; draw(); onPick(selected);
  };
  draw();
}

// ======================= agendamento =======================
const Booking = {
  s: { step: 0, service: null, barber: 'any', date: null, time: null, dir: 1 },
  days: null,
  init() {
    $('#stepper').addEventListener('click', (e) => { const li = e.target.closest('li.done'); if (li) this.go(Number(li.dataset.step)); });
    this.render();
  },
  service() { return INFO.services.find((x) => x.id === this.s.service); },
  barberName(id) { return INFO.barbers.find((b) => b.id === id)?.name; },
  selectService(id, jump) { this.s.service = id; this.s.time = null; if (jump) this.go(INFO.barbers.length > 1 ? 1 : 2); else this.render(); },
  go(step) { this.s.dir = step >= this.s.step ? 1 : -1; this.s.step = step; this.render(); },
  canNext() { const s = this.s; return [s.service, s.barber, s.date && s.time, true][s.step]; },
  render() {
    const s = this.s;
    $$('#stepper li').forEach((li, i) => { li.classList.toggle('active', i === s.step); li.classList.toggle('done', i < s.step); li.setAttribute('aria-current', i === s.step ? 'step' : 'false'); });
    const st = $('#bookingStage');
    const panel = document.createElement('div');
    panel.className = `stage-panel ${s.dir < 0 ? 'back' : ''}`;
    panel.innerHTML = [this.stepService, this.stepBarber, this.stepDate, this.stepConfirm][s.step].call(this);
    st.replaceChildren(panel);
    this.bind(panel);
    this.summary();
  },
  nav(nextLabel = 'Continuar') {
    return `<div class="stage-nav">${this.s.step > 0 ? '<button class="btn btn-ghost" data-back>Voltar</button>' : '<span></span>'}
      <button class="btn" data-next ${this.canNext() ? '' : 'disabled'}>${nextLabel}</button></div>`;
  },
  stepService() {
    return `<h3 class="stage-title">${ICON.scissors} Escolha o serviço</h3><div class="opt-grid">${INFO.services.map((x) => `
      <button type="button" class="opt" data-service="${x.id}" aria-pressed="${x.id === this.s.service}">
        <span><span class="opt-name">${esc(x.name)}</span><span class="opt-meta">${brl(x.price_cents)} • ${x.duration_min} min</span></span><span class="tick"></span></button>`).join('')}</div>${this.nav()}`;
  },
  stepBarber() {
    const opts = [{ id: 'any', name: 'Sem preferência', bio: 'Primeiro profissional disponível' }, ...INFO.barbers];
    return `<h3 class="stage-title">${ICON.user} Escolha o profissional</h3><div class="opt-grid">${opts.map((b) => `
      <button type="button" class="opt" data-barber="${b.id}" aria-pressed="${String(b.id) === String(this.s.barber)}">
        <span class="avatar">${b.photo ? `<img src="${esc(b.photo)}" alt="">` : b.id === 'any' ? '★' : esc(b.name[0])}</span>
        <span><span class="opt-name">${esc(b.name)}</span><span class="opt-meta">${esc(b.bio || '')}</span></span><span class="tick"></span></button>`).join('')}</div>${this.nav()}`;
  },
  stepDate() {
    return `<h3 class="stage-title">${ICON.cal} Escolha a data e o horário</h3>
      <div class="dt-grid"><div class="cal" id="bkCal"><div class="skeleton" style="height:300px"></div></div>
      <div><p class="label" style="margin:4px 0 12px">${this.s.date ? esc(longDate(this.s.date)) : 'Horários disponíveis'}</p><div class="slots" id="bkSlots">${this.s.date ? '<div class="skeleton" style="height:42px;grid-column:1/-1"></div>' : '<div class="slots-empty" style="grid-column:1/-1">Selecione uma data no calendário.</div>'}</div></div></div>${this.nav()}`;
  },
  stepConfirm() {
    return `<h3 class="stage-title">${ICON.doc} Seus dados</h3>
      <form class="form-grid" id="bkForm" novalidate>
        <label class="field"><span>Nome completo</span><input class="input" name="name" required minlength="2" maxlength="80" autocomplete="name" value="${esc(this.s.name || '')}"></label>
        <label class="field"><span>Telefone / WhatsApp</span><input class="input" name="phone" required inputmode="tel" autocomplete="tel" placeholder="(13) 90000-0000" value="${esc(this.s.phone || '')}"></label>
        <label class="field full"><span>Observação (opcional)</span><input class="input" name="notes" maxlength="300" placeholder="Ex.: quero manter o comprimento em cima" value="${esc(this.s.notes || '')}"></label>
        <label class="check full"><input type="checkbox" name="opt_in" ${this.s.opt_in ? 'checked' : ''}> Aceito receber lembretes e novidades da Barbearia DB pelo WhatsApp. Posso cancelar quando quiser.</label>
      </form>
      <div class="stage-nav"><button class="btn btn-ghost" data-back>Voltar</button><button class="btn" data-confirm>Confirmar agendamento</button></div>`;
  },
  async loadSlots() {
    const box = $('#bkSlots'); if (!box || !this.s.date) return;
    try {
      const slots = await api(`/api/public/slots?service_id=${this.s.service}&barber_id=${this.s.barber}&date=${this.s.date}`);
      this.slots = slots;
      box.innerHTML = slots.length ? slots.map((x, i) => `<button type="button" class="slot" style="--i:${i}" data-time="${x.time}" aria-pressed="${x.time === this.s.time}">${x.time}</button>`).join('')
        : '<div class="slots-empty" style="grid-column:1/-1">Sem horários livres nesta data. Tente outro dia.</div>';
    } catch (e) { box.innerHTML = `<div class="slots-empty" style="grid-column:1/-1">${esc(e.message)}</div>`; }
  },
  bind(p) {
    p.addEventListener('click', (e) => {
      const t = e.target;
      if (t.closest('[data-service]')) { this.s.service = Number(t.closest('[data-service]').dataset.service); this.s.time = null; $$('[data-service]', p).forEach((b) => b.setAttribute('aria-pressed', b === t.closest('[data-service]'))); }
      if (t.closest('[data-barber]')) { const v = t.closest('[data-barber]').dataset.barber; this.s.barber = v === 'any' ? 'any' : Number(v); this.s.time = null; $$('[data-barber]', p).forEach((b) => b.setAttribute('aria-pressed', b === t.closest('[data-barber]'))); }
      if (t.closest('[data-time]')) { this.s.time = t.closest('[data-time]').dataset.time; $$('[data-time]', p).forEach((b) => b.setAttribute('aria-pressed', b === t.closest('[data-time]'))); }
      if (t.closest('[data-back]')) return this.go(this.s.step === 2 && INFO.barbers.length <= 1 ? 0 : this.s.step - 1);
      if (t.closest('[data-next]')) return this.go(this.s.step === 0 && INFO.barbers.length <= 1 ? 2 : this.s.step + 1);
      if (t.closest('[data-confirm]')) return this.submit(t.closest('[data-confirm]'));
      const nx = $('[data-next]', p); if (nx) nx.disabled = !this.canNext();
      this.summary();
    });
    if (this.s.step === 2) {
      (async () => {
        try { this.days = this.days || await api('/api/public/days'); }
        catch (e) { $('#bkCal').innerHTML = `<p class="slots-empty">${esc(e.message)}</p>`; return; }
        if (!$('#bkCal')) return;
        calendar($('#bkCal'), { days: this.days, selected: this.s.date, onPick: (d) => { this.s.date = d; this.s.time = null; $('.label', p).textContent = longDate(d); $('[data-next]', p).disabled = true; this.summary(); this.loadSlots(); } });
        this.loadSlots();
      })();
    }
    if (this.s.step === 3) {
      const f = $('#bkForm'); maskPhone(f.phone);
      f.addEventListener('input', () => { this.s.name = f.name.value; this.s.phone = f.phone.value; this.s.notes = f.notes.value; this.s.opt_in = f.opt_in.checked; this.summary(); });
    }
  },
  summary() {
    const s = this.s, sv = this.service();
    const row = (label, v) => `<div class="sum-row"><small>${label}</small><span class="${v ? '' : 'ph'}">${v ? esc(v) : '—'}</span></div>`;
    let barber = s.barber === 'any' ? 'Sem preferência' : this.barberName(s.barber);
    if (s.barber === 'any' && s.time && this.slots) { const sl = this.slots.find((x) => x.time === s.time); if (sl && sl.barbers.length === 1) barber = this.barberName(sl.barbers[0]); }
    $('#summary').innerHTML = `<h4>${ICON.doc} Resumo do agendamento</h4>
      ${row('Serviço', sv && `${sv.name}`)}${row('Profissional', barber)}${row('Data', s.date && longDate(s.date))}${row('Horário', s.time && `${s.time}${sv ? ' • ' + sv.duration_min + ' min' : ''}`)}
      <div class="sum-total"><small class="label">Total</small><b>${sv ? brl(sv.price_cents) : 'R$ 0,00'}</b></div>
      <p class="secure">${ICON.lock} Pagamento na barbearia. Seus dados ficam protegidos.</p>`;
  },
  async submit(btn) {
    const f = $('#bkForm');
    if (!f.name.value.trim() || f.name.value.trim().length < 2) { f.name.focus(); return toast('Informe seu nome.', 'err'); }
    if (f.phone.value.replace(/\D/g, '').length < 10) { f.phone.focus(); return toast('Informe um telefone válido com DDD.', 'err'); }
    await busy(btn, async () => {
      try {
        const r = await api('/api/public/book', { method: 'POST', body: { service_id: this.s.service, barber_id: this.s.barber, date: this.s.date, time: this.s.time, name: f.name.value, phone: f.phone.value, notes: f.notes.value, opt_in: f.opt_in.checked } });
        this.success(r);
      } catch (e) {
        toast(e.message, 'err');
        if (e.status === 409) { this.s.time = null; this.go(2); }
      }
    });
  },
  success({ booking: b, confirmation: c }) {
    $$('#stepper li').forEach((li) => { li.classList.remove('active'); li.classList.add('done'); li.style.pointerEvents = 'none'; });
    const pending = b.status === 'aguardando';
    $('#bookingStage').innerHTML = `<div class="stage-panel success">
      <div class="success-mark"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>
      <h3>${pending ? 'Agendamento recebido!' : 'Agendamento confirmado!'}</h3>
      <p class="muted">${esc(b.service)} com ${esc(b.barber)} — ${esc(longDate(b.date))} às ${b.time}.</p>
      <div class="code-box">${esc(b.code)}</div>
      <p class="note">Guarde este código: com ele e seu telefone você consulta, altera ou cancela em “Meu horário”.
      ${pending ? 'A barbearia vai confirmar o seu horário.' : ''}
      ${c.channel === 'whatsapp_api' ? 'Enviamos a confirmação para o seu WhatsApp.' : 'Toque no botão abaixo para enviar a confirmação para a barbearia pelo WhatsApp.'}</p>
      <div class="success-actions">${c.channel !== 'whatsapp_api' ? `<a class="btn btn-wa" href="${esc(c.shopLink)}" target="_blank" rel="noopener">Enviar no WhatsApp</a>` : ''}
      <button class="btn btn-ghost" data-new>Novo agendamento</button></div></div>`;
    $('[data-new]').onclick = () => { $$('#stepper li').forEach((li) => (li.style.pointerEvents = '')); this.s = { step: 0, service: null, barber: 'any', date: null, time: null, dir: -1 }; this.days = null; this.render(); };
    $('#summary').innerHTML = `<h4>${ICON.doc} Resumo</h4><div class="sum-row"><small>Status</small><span>${STATUS[b.status]}</span></div><div class="sum-row"><small>Código</small><span>${esc(b.code)}</span></div><div class="sum-total"><small class="label">Total</small><b>${brl(b.price_cents)}</b></div>`;
  },
};

// ======================= meu agendamento =======================
function manage() {
  const f = $('#lookupForm'); maskPhone(f.phone);
  const out = $('#manageResult');
  let current = null;
  const creds = () => ({ code: f.code.value.trim().toUpperCase(), phone: f.phone.value });
  const view = (b, msg = '') => {
    current = b;
    const reqTxt = b.client_request === 'cancelar' ? 'Pedido de cancelamento em análise.' : b.client_request === 'reagendar' ? 'Pedido de reagendamento em análise.' : '';
    const minH = INFO.shop.client_change_min_hours;
    out.innerHTML = `<div class="booking-view">
      ${msg ? `<p class="toast ok" style="animation:none;margin:0">${esc(msg)}</p>` : ''}
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><b style="color:#fff;font-family:var(--f-title)">${esc(b.code)}</b>${statusBadge(b.status)}</div>
      <div class="bv-grid"><div><small>Serviço</small><span>${esc(b.service)}</span></div><div><small>Profissional</small><span>${esc(b.barber)}</span></div><div><small>Valor</small><span>${brl(b.price_cents)}</span></div>
      <div><small>Data</small><span>${esc(longDate(b.date))}</span></div><div><small>Horário</small><span>${b.time} – ${b.end}</span></div></div>
      ${reqTxt ? `<p class="note">${reqTxt}</p>` : ''}
      ${b.can_request ? `<p class="note">${b.can_change_directly ? `Você pode alterar ou cancelar diretamente (até ${minH}h antes do horário).` : `Faltam menos de ${minH}h para o horário: sua alteração será enviada como solicitação para a barbearia.`}</p>
      <div class="bv-actions"><button class="btn btn-sm btn-ghost" data-resch>${b.can_change_directly ? 'Reagendar' : 'Solicitar reagendamento'}</button><button class="btn btn-sm btn-danger" data-cancel>${b.can_change_directly ? 'Cancelar' : 'Solicitar cancelamento'}</button></div>` : ''}
    </div>`;
  };
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!f.code.value.trim() || f.phone.value.replace(/\D/g, '').length < 10) return toast('Informe o código e o telefone.', 'err');
    await busy($('button', f), async () => { try { view(await api('/api/public/booking/lookup', { method: 'POST', body: creds() })); } catch (err) { out.innerHTML = ''; toast(err.message, 'err'); } });
  });
  out.addEventListener('click', async (e) => {
    if (e.target.closest('[data-cancel]')) {
      const box = document.createElement('div'); box.className = 'booking-view';
      box.innerHTML = `<label class="field"><span>Motivo (opcional)</span><input class="input" maxlength="300"></label><div class="bv-actions"><button class="btn btn-sm btn-danger" data-do-cancel>Confirmar ${current.can_change_directly ? 'cancelamento' : 'solicitação'}</button></div>`;
      out.append(box);
      $('[data-do-cancel]', box).onclick = (ev) => busy(ev.currentTarget, async () => {
        try { const r = await api('/api/public/booking/cancel', { method: 'POST', body: { ...creds(), note: $('input', box).value } }); view(r.booking, r.result === 'cancelado' ? 'Agendamento cancelado.' : 'Solicitação enviada à barbearia.'); }
        catch (err) { toast(err.message, 'err'); }
      });
    }
    if (e.target.closest('[data-resch]')) {
      const box = document.createElement('div'); box.className = 'booking-view';
      box.innerHTML = `<div class="dt-grid"><div class="cal"></div><div class="slots"><div class="slots-empty" style="grid-column:1/-1">Selecione a nova data.</div></div></div>
        <div class="bv-actions"><button class="btn btn-sm" data-do-resch disabled>Confirmar novo horário</button></div>`;
      out.append(box);
      let date = null, time = null;
      const days = await api('/api/public/days');
      calendar($('.cal', box), { days, onPick: async (d) => {
        date = d; time = null; $('[data-do-resch]', box).disabled = true;
        const sl = $('.slots', box); sl.innerHTML = '<div class="skeleton" style="height:42px;grid-column:1/-1"></div>';
        try {
          const list = await api('/api/public/booking/slots', { method: 'POST', body: { ...creds(), date } });
          sl.innerHTML = list.length ? list.map((x, i) => `<button class="slot" style="--i:${i}" data-t="${x.time}" aria-pressed="false">${x.time}</button>`).join('') : '<div class="slots-empty" style="grid-column:1/-1">Sem horários nesta data.</div>';
        } catch (err) { sl.innerHTML = `<div class="slots-empty">${esc(err.message)}</div>`; }
      } });
      box.addEventListener('click', (ev) => { const s = ev.target.closest('[data-t]'); if (s) { time = s.dataset.t; $$('[data-t]', box).forEach((b) => b.setAttribute('aria-pressed', b === s)); $('[data-do-resch]', box).disabled = false; } });
      $('[data-do-resch]', box).onclick = (ev) => busy(ev.currentTarget, async () => {
        try { const r = await api('/api/public/booking/reschedule', { method: 'POST', body: { ...creds(), date, time } }); view(r.booking, r.result === 'reagendado' ? 'Horário alterado com sucesso!' : 'Solicitação de reagendamento enviada.'); }
        catch (err) { toast(err.message, 'err'); }
      });
      box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });
}

// ======================= contato e horários =======================
function renderContact() {
  const sh = INFO.shop;
  const today = new Date(todaySP() + 'T12:00:00Z').getUTCDay();
  const hourTxt = (h) => h?.closed ? '<span class="closed">Fechado</span>' : `${h.open} – ${h.close}`;
  $('#hoursList').innerHTML = [1, 2, 3, 4, 5, 6, 0].map((d) => `<li class="${d === today ? 'today' : ''}"><span>${WEEK[d]}</span><span>${hourTxt(sh.hours[d])}</span></li>`).join('');
  const th = sh.hours[today];
  $('#hoursPill').innerHTML = `${ICON.clock}<div><b>Atendimento por agendamento</b>${th && !th.closed ? `Hoje: ${th.open} – ${th.close}` : 'Hoje: fechado'}</div>`;
  const wa = `https://wa.me/${sh.whatsapp}`;
  $('#waBtn').href = wa;
  $('#contactList').innerHTML = `
    <li>${ICON.pin}<span>${esc(sh.address)}</span></li>
    <li>${ICON.phone}<a href="${wa}" target="_blank" rel="noopener">${esc(phoneBR(sh.whatsapp))}</a></li>
    <li>${ICON.ig}<a href="https://instagram.com/${esc(sh.instagram)}" target="_blank" rel="noopener">@${esc(sh.instagram)}</a></li>`;
  $('#year').textContent = new Date().getFullYear();
}

// ======================= início =======================
async function start() {
  splitWords();
  pointerGlow();
  navBehaviour();
  cursor();
  try {
    INFO = await api('/api/public/info');
  } catch (e) {
    $('#serviceGrid').innerHTML = `<p class="empty">Não foi possível carregar os dados agora. ${esc(e.message)}</p>`;
    document.body.classList.add('loaded');
    return;
  }
  renderServices(); renderGallery(); renderContact(); Booking.init(); manage();
  observeReveals(); parallax(); heroDepth();
  setTimeout(() => document.body.classList.add('loaded'), reduceMotion() ? 0 : 650);
}
start();
