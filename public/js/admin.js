import { $, $$, esc, brl, dateBR, fmtMin, phoneBR, api, toast, modal, confirmDialog, busy, countUp, pointerGlow, maskPhone,
  STATUS, statusBadge, todaySP, nowMinSP, addDays, longDate, weekdayShort, monthName, reduceMotion } from './ui.js';

const app = $('#app');
const S = { me: null, services: [], barbers: [], timers: [] };
const can = (p) => S.me?.user.perms.includes(p);
const toCents = (v) => Math.round(Number(String(v).replace(/\./g, '').replace(',', '.')) * 100);
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const money = (c) => (c / 100).toFixed(2).replace('.', ',');
const ic = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const I = {
  dash: ic('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>'),
  cal: ic('<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>'),
  users: ic('<circle cx="9" cy="8" r="4"/><path d="M2 21c1-4 4-6 7-6s6 2 7 6M16 4a4 4 0 0 1 0 8M22 21c-.5-2.5-2-4.3-4-5.2"/>'),
  money: ic('<rect x="2" y="6" width="20" height="13" rx="2"/><circle cx="12" cy="12.5" r="3"/><path d="M6 10v.01M18 15v.01"/>'),
  bell: ic('<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21a2 2 0 0 0 4 0"/>'),
  scissors: ic('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>'),
  gear: ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'),
  menu: ic('<path d="M4 7h16M4 12h16M4 17h10"/>'),
  plus: ic('<path d="M12 5v14M5 12h14"/>'),
  wa: ic('<path d="M3 21l1.7-5A9 9 0 1 1 8 19.3z"/><path d="M9 10c0 3 2 5 5 5l1.5-1.5-2-1-1 1c-1 0-2.5-1.5-2.5-2.5l1-1-1-2z"/>'),
  out: ic('<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>'),
  ext: ic('<path d="M14 3h7v7M10 14 21 3M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"/>'),
};
const NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: I.dash, perm: 'dashboard' },
  { id: 'agenda', label: 'Agenda', icon: I.cal, perm: 'agenda' },
  { id: 'clientes', label: 'Clientes', icon: I.users, perm: 'clients' },
  { id: 'financeiro', label: 'Financeiro', icon: I.money, perm: 'finance' },
  { id: 'fidelizacao', label: 'Notificações', icon: I.bell, perm: 'notifications' },
  { id: 'catalogo', label: 'Serviços & galeria', icon: I.scissors, perm: 'catalog' },
  { id: 'config', label: 'Configurações', icon: I.gear, perm: 'settings' },
];
const METHODS = { pix: 'Pix', dinheiro: 'Dinheiro', debito: 'Débito', credito: 'Crédito', outro: 'Outro' };
const CATS = { fade: 'Degradê / Fade', social: 'Corte social', americano: 'Corte americano', freestyle: 'Freestyle', navalhado: 'Navalhado', trancas: 'Tranças', outros: 'Outros estilos' };
const BARBER_COLORS = ['#8EB8F0', '#E8C26A', '#7FD69A', '#C9A7F5', '#EE9F7B', '#7FD6D0'];
const barberColor = (id) => BARBER_COLORS[Math.max(0, S.barbers.findIndex((b) => b.id === id)) % BARBER_COLORS.length];

async function guard(fn, btn) {
  try { return await busy(btn, fn); }
  catch (e) { if (e.status === 401) return renderLogin(); toast(e.message, 'err'); throw e; }
}

// ======================= login =======================
function renderLogin() {
  S.timers.forEach(clearInterval); S.timers = [];
  app.innerHTML = `<div class="login">
    <div class="login-art"><div><p class="eyebrow">Área do proprietário</p><h1>Gestão completa da<br>Barbearia DB.</h1></div></div>
    <form class="login-form" novalidate>
      <img src="/img/logo-db.svg" alt="">
      <h2>Entrar no painel</h2><p class="muted" style="margin:0;color:var(--metal)">Acesso restrito à equipe autorizada.</p>
      <label class="field"><span>E-mail</span><input class="input" name="email" type="email" autocomplete="username" required></label>
      <label class="field"><span>Senha</span><input class="input" name="password" type="password" autocomplete="current-password" required></label>
      <button class="btn" type="submit">Entrar</button>
      <a href="/" style="font-size:13px;color:var(--metal)">← Voltar ao site</a>
    </form></div>`;
  const f = $('form', app);
  f.email.focus();
  f.onsubmit = async (e) => {
    e.preventDefault();
    try { await busy($('button', f), () => api('/api/admin/login', { method: 'POST', body: { email: f.email.value, password: f.password.value } })); boot(); }
    catch (err) { toast(err.message, 'err'); }
  };
}

// ======================= shell =======================
async function boot() {
  try { S.me = await api('/api/admin/me'); }
  catch (e) { return renderLogin(); }
  [S.services, S.barbers] = await Promise.all([api('/api/admin/services'), api('/api/admin/barbers')]);
  const items = NAV.filter((n) => can(n.perm));
  const u = S.me.user;
  const ROLE = { owner: 'Proprietário', manager: 'Gerente', barber: 'Profissional' };
  app.innerHTML = `<div class="shell">
    <aside class="side" id="side">
      <a class="side-brand" href="#/"><img src="/img/logo-db.svg" alt=""><span>PAINEL<b>BARBEARIA DB</b></span></a>
      ${items.map((n) => `<a class="nav-i" href="#/${n.id}" data-nav="${n.id}">${n.icon}<span>${n.label}</span>${n.id === 'fidelizacao' ? '<span class="dot" hidden id="notifDot"></span>' : ''}</a>`).join('')}
      <div class="side-foot"><div><b>${esc(u.name)}</b><span style="color:var(--metal)">${ROLE[u.role]}</span></div>
        <div style="display:flex;gap:8px"><a class="btn btn-ghost btn-xs" href="/" target="_blank">Ver site</a><button class="btn btn-ghost btn-xs" id="logout">Sair</button></div></div>
    </aside><div class="side-scrim" id="scrim"></div>
    <div style="min-width:0">
      <div class="mobile-top"><button id="menuBtn" aria-label="Menu">${I.menu}</button><img src="/img/logo-db.svg" alt=""><b>BARBEARIA DB</b></div>
      <main class="main" id="main"></main>
    </div>
    <nav class="bottom-nav">${items.slice(0, 5).map((n) => `<a href="#/${n.id}" data-nav="${n.id}">${n.icon}<span>${n.label.split(' ')[0]}</span>${n.id === 'fidelizacao' ? '<i class="dot" hidden id="notifDot2"></i>' : ''}</a>`).join('')}</nav>
  </div>`;
  $('#logout').onclick = async () => { await api('/api/admin/logout', { method: 'POST', body: {} }); renderLogin(); };
  const side = $('#side');
  $('#menuBtn').onclick = () => side.classList.add('open');
  $('#scrim').onclick = () => side.classList.remove('open');
  addEventListener('hashchange', route);
  route();
  pollNotifications();
  S.timers.push(setInterval(pollNotifications, 60_000));
}

async function pollNotifications() {
  if (!can('notifications')) return;
  try {
    const r = await api('/api/admin/notifications');
    for (const id of ['notifDot', 'notifDot2']) { const d = $('#' + id); if (d) { d.hidden = !r.unread; if (id === 'notifDot') d.textContent = r.unread; } }
  } catch {}
}

let pageTimers = [];
function route() {
  pageTimers.forEach(clearInterval); pageTimers = [];
  const items = NAV.filter((n) => can(n.perm));
  let [id, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
  if (!items.find((n) => n.id === id)) id = items[0].id;
  $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === id));
  $('#side')?.classList.remove('open');
  const main = $('#main');
  main.innerHTML = '<div class="kpis">' + '<div class="skeleton" style="height:96px"></div>'.repeat(4) + '</div><div class="skeleton" style="height:320px"></div>';
  const pages = { dashboard: Dashboard, agenda: Agenda, clientes: Clients, financeiro: Finance, fidelizacao: Loyalty, catalogo: Catalog, config: Settings };
  pages[id](main, rest).catch((e) => { if (e?.status === 401) renderLogin(); else main.innerHTML = `<div class="empty-state">${esc(e.message)}</div>`; });
  scrollTo({ top: 0 });
}

const demoBanner = () => S.me.has_demo_data ? `<div class="demo-banner"><span class="demo-flag">Dados demonstrativos</span> Os números abaixo incluem registros de demonstração. ${can('settings') ? 'Remova-os em <a href="#/config/demo" style="color:inherit">Configurações → Dados demonstrativos</a> antes de operar.' : ''}</div>` : '';
const topbar = (title, sub = '', actions = '') => `<div class="topbar"><div><h1>${title}</h1>${sub ? `<div class="sub">${sub}</div>` : ''}</div><div class="actions">${actions}</div></div>`;

function periodControl(state, onChange) {
  const opts = [['today', 'Hoje'], ['7d', '7 dias'], ['30d', '30 dias'], ['month', 'Este mês'], ['last_month', 'Mês anterior'], ['custom', 'Personalizado']];
  const el = document.createElement('div'); el.className = 'period';
  const draw = () => {
    el.innerHTML = opts.map(([k, l]) => `<button class="chip" data-p="${k}" aria-pressed="${state.period === k}">${l}</button>`).join('') +
      (state.period === 'custom' ? `<input type="date" class="input" data-f value="${state.from || ''}"><input type="date" class="input" data-t value="${state.to || ''}"><button class="btn btn-sm" data-apply>Aplicar</button>` : '');
  };
  el.onclick = (e) => {
    const b = e.target.closest('[data-p]');
    if (b) { state.period = b.dataset.p; draw(); if (state.period !== 'custom') onChange(); }
    if (e.target.closest('[data-apply]')) { state.from = $('[data-f]', el).value; state.to = $('[data-t]', el).value; if (!state.from || !state.to) return toast('Informe as duas datas', 'err'); onChange(); }
  };
  draw();
  return el;
}
const qs = (p) => `period=${p.period}${p.period === 'custom' ? `&from=${p.from}&to=${p.to}` : ''}`;

// ======================= gráficos =======================
const charts = new Map();
function chart(canvas, cfg) {
  if (!window.Chart) return;
  charts.get(canvas.id)?.destroy();
  const C = window.Chart;
  C.defaults.color = '#777'; C.defaults.font.family = 'Inter'; C.defaults.borderColor = 'rgba(217,217,217,.08)';
  cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, animation: reduceMotion() ? false : { duration: 900, easing: 'easeOutQuart' },
    plugins: { legend: { labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, color: '#D9D9D9' } },
      tooltip: { backgroundColor: '#111', borderColor: 'rgba(217,217,217,.2)', borderWidth: 1, padding: 10, titleColor: '#fff', bodyColor: '#D9D9D9' } },
    interaction: { mode: 'index', intersect: false } }, cfg.options || {});
  charts.set(canvas.id, new C(canvas, cfg));
}
const moneyTick = { callback: (v) => 'R$ ' + (v / 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 }) };
const moneyTip = { callbacks: { label: (c) => `${c.dataset.label}: ${brl(c.raw)}` } };
const lbl = (l, group) => group === 'month' ? `${monthName(Number(l.slice(5)) - 1).slice(0, 3)}/${l.slice(2, 4)}` : `${l.slice(8)}/${l.slice(5, 7)}`;

// ======================= DASHBOARD =======================
async function Dashboard(main) {
  const st = { period: '30d' };
  main.innerHTML = `<div class="page">${topbar('Dashboard', 'Visão geral da barbearia', '')}${demoBanner()}
    <div class="kpis" id="fixedK"></div><div class="toolbar" id="per"></div><div class="kpis" id="perK"></div>
    <div class="grid-2"><div class="card panel"><h3>Evolução do faturamento</h3><div class="chart-box"><canvas id="cRev"></canvas></div></div>
      <div class="card panel"><h3>Hoje na agenda <a class="r btn btn-ghost btn-xs" href="#/agenda">Abrir agenda</a></h3><div class="list" id="today"></div></div></div>
    <div class="grid-2"><div class="card panel"><h3>Receitas × despesas e lucro</h3><div class="chart-box"><canvas id="cCmp"></canvas></div></div>
      <div class="card panel"><h3>Serviços mais vendidos</h3><div class="chart-box"><canvas id="cSvc"></canvas></div></div></div>
    <div class="grid-2"><div class="card panel"><h3>Horários de maior movimento</h3><div class="chart-box sm"><canvas id="cHours"></canvas></div></div>
      <div class="card panel"><h3>Desempenho dos profissionais</h3><div class="chart-box sm"><canvas id="cBarb"></canvas></div></div></div></div>`;
  $('#per').append(periodControl(st, load));
  async function load() {
    const d = await guard(() => api('/api/admin/dashboard?' + qs(st)));
    const k = (label, val, opt = {}) => `<div class="card kpi ${opt.cls || ''}" style="--i:${opt.i || 0}"><small>${label}</small><b data-v="${val}" data-m="${opt.m ? 1 : 0}">${opt.m ? brl(0) : 0}</b>${opt.hint ? `<div class="hint">${opt.hint}</div>` : ''}</div>`;
    $('#fixedK').innerHTML = k('Faturamento hoje', d.fixed.today, { m: 1, cls: 'hero', hint: 'Pagamentos recebidos' }) + k('Faturamento da semana', d.fixed.week, { m: 1, i: 1, hint: 'Desde segunda-feira' }) + k('Faturamento do mês', d.fixed.month, { m: 1, i: 2, hint: 'Mês corrente' });
    const p = d.period;
    $('#perK').innerHTML = [
      k('Faturamento', p.revenue, { m: 1, hint: `${dateBR(d.from)} – ${dateBR(d.to)}` }), k('Despesas', p.despesas, { m: 1, i: 1 }), k('Custos operacionais', p.custos, { m: 1, i: 2 }),
      k('Lucro líquido', p.net, { m: 1, i: 3, cls: p.net >= 0 ? 'pos' : 'neg', hint: 'Faturamento − despesas − custos' }), k('Ticket médio', p.ticket, { m: 1, i: 4 }),
      k('Atendimentos', p.attendances, { i: 5, hint: 'Concluídos' }), k('Confirmados', p.confirmed, { i: 6 }), k('Pendentes', p.pending, { i: 7, hint: 'Aguardando confirmação' }),
      k('Cancelamentos', p.cancelled, { i: 8 }), k('Não compareceu', p.no_show, { i: 9 })].join('');
    $$('[data-v]', main).forEach((el) => countUp(el, Number(el.dataset.v), el.dataset.m === '1' ? { format: (v) => brl(Math.round(v)) } : {}));
    $('#today').innerHTML = d.upcoming.length ? d.upcoming.map((u) => `<div class="li"><span class="t">${u.time}</span><div class="m"><b>${esc(u.client_name)}</b><span>${esc(u.service_name)} • ${esc(u.barber_name)}</span></div>${statusBadge(u.status)}</div>`).join('') : '<div class="empty-state">Nenhum atendimento pendente hoje.</div>';
    const c = d.charts, L = c.labels.map((l) => lbl(l, d.group));
    chart($('#cRev'), { type: 'line', data: { labels: L, datasets: [{ label: 'Faturamento', data: c.revenue, borderColor: '#fff', backgroundColor: (ctx) => { const g = ctx.chart.ctx.createLinearGradient(0, 0, 0, 260); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); return g; }, fill: true, tension: .35, pointRadius: 0, pointHoverRadius: 5, borderWidth: 2 }] },
      options: { plugins: { legend: { display: false }, tooltip: moneyTip }, scales: { y: { ticks: moneyTick, beginAtZero: true }, x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } } } } });
    chart($('#cCmp'), { type: 'bar', data: { labels: L, datasets: [
      { label: 'Receitas', data: c.revenue, backgroundColor: '#D9D9D9', borderRadius: 4, maxBarThickness: 18 },
      { label: 'Despesas + custos', data: c.expenses, backgroundColor: '#444', borderRadius: 4, maxBarThickness: 18 },
      { type: 'line', label: 'Lucro', data: c.profit, borderColor: '#7FD69A', pointRadius: 0, tension: .3, borderWidth: 2 }] },
      options: { plugins: { tooltip: moneyTip }, scales: { y: { ticks: moneyTick }, x: { grid: { display: false }, ticks: { maxTicksLimit: 10 } } } } });
    chart($('#cSvc'), { type: 'doughnut', data: { labels: c.topServices.map((s) => s.name), datasets: [{ data: c.topServices.map((s) => s.n), backgroundColor: ['#fff', '#D9D9D9', '#999', '#777', '#4a4a4a', '#2c2c2c'], borderColor: '#0b0b0b', borderWidth: 3 }] },
      options: { cutout: '68%', interaction: { mode: 'nearest' }, plugins: { legend: { position: 'right' } } } });
    chart($('#cHours'), { type: 'bar', data: { labels: c.hours.map((h) => h.label), datasets: [{ label: 'Agendamentos', data: c.hours.map((h) => h.n), backgroundColor: (x) => { const max = Math.max(...c.hours.map((h) => h.n), 1); return `rgba(255,255,255,${0.2 + 0.8 * (x.raw / max)})`; }, borderRadius: 5 }] },
      options: { plugins: { legend: { display: false } }, scales: { x: { grid: { display: false } }, y: { beginAtZero: true, ticks: { precision: 0 } } } } });
    chart($('#cBarb'), { type: 'bar', data: { labels: c.barbers.map((b) => b.name), datasets: [{ label: 'Faturamento', data: c.barbers.map((b) => b.v), backgroundColor: c.barbers.map((_, i) => BARBER_COLORS[i % 6]), borderRadius: 6, maxBarThickness: 26 }] },
      options: { indexAxis: 'y', plugins: { legend: { display: false }, tooltip: { callbacks: { label: (x) => `${brl(x.raw)} • ${c.barbers[x.dataIndex].n} atendimentos` } } }, scales: { x: { ticks: moneyTick }, y: { grid: { display: false } } } } });
  }
  await load();
}

// ======================= AGENDA =======================
async function Agenda(main) {
  const st = { view: matchMedia('(max-width: 860px)').matches ? 'list' : 'day', date: todaySP(), barber: '', service: '', status: '' };
  const showBarberFilter = can('agenda_all');
  main.innerHTML = `<div class="page">${topbar('Agenda', '', `<button class="btn btn-sm" id="newAppt">${I.plus.replace('<svg', '<svg width="14"')} Novo agendamento</button>`)}
    <div id="lateBox"></div><div id="reqBox"></div>
    <div class="toolbar">
      <div class="seg" id="viewSeg">${[['list', 'Lista'], ['day', 'Dia'], ['week', 'Semana'], ['month', 'Mês']].map(([k, l]) => `<button data-v="${k}" aria-pressed="${st.view === k}">${l}</button>`).join('')}</div>
      <div style="display:flex;gap:6px;align-items:center"><button class="btn btn-ghost btn-xs" data-mv="-1">‹</button><button class="btn btn-ghost btn-xs" data-today>Hoje</button><button class="btn btn-ghost btn-xs" data-mv="1">›</button></div>
      <input type="date" class="input" id="agDate" value="${st.date}">
      ${showBarberFilter ? `<select class="input" id="fBarber"><option value="">Todos os profissionais</option>${S.barbers.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select>` : ''}
      <select class="input" id="fService"><option value="">Todos os serviços</option>${S.services.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select>
      <select class="input" id="fStatus"><option value="">Todos os status</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
    </div>
    <h3 id="agTitle" style="font-size:16px;margin:0 0 14px"></h3>
    <div id="agBody"></div>
    <div class="legend">${Object.keys(STATUS).map(statusBadge).join('')}</div></div>`;
  const range = () => {
    if (st.view === 'week') { const wd = new Date(st.date + 'T12:00:00Z').getUTCDay(); const from = addDays(st.date, -((wd + 6) % 7)); return [from, addDays(from, 6)]; }
    if (st.view === 'month') { const from = st.date.slice(0, 8) + '01'; const [y, m] = st.date.split('-').map(Number); return [from, `${st.date.slice(0, 8)}${new Date(Date.UTC(y, m, 0)).getUTCDate()}`]; }
    return [st.date, st.date];
  };
  const hoursCfg = await api('/api/public/info').then((r) => r.shop.hours).catch(() => ({}));
  const visibleBarbers = () => S.barbers.filter((b) => b.active && (!st.barber || b.id === Number(st.barber)) && (can('agenda_all') || b.id === S.me.user.barber_id));

  async function load() {
    const [from, to] = range();
    const q = new URLSearchParams({ from, to }); if (st.barber) q.set('barber_id', st.barber); if (st.service) q.set('service_id', st.service); if (st.status) q.set('status', st.status);
    const list = await guard(() => api('/api/admin/appointments?' + q));
    $("#agTitle").textContent = st.view === "month" ? `${cap(monthName(Number(st.date.slice(5, 7)) - 1))} ${st.date.slice(0, 4)}` : st.view === 'week' ? `Semana de ${dateBR(from)} a ${dateBR(to)}` : longDate(st.date);
    const body = $('#agBody');
    if (st.view === 'list') body.innerHTML = listView(list);
    else if (st.view === 'day') body.innerHTML = dayView(list, visibleBarbers().map((b) => ({ key: b.id, label: b.name, date: st.date, barber: b.id })), (a, c) => a.barber_id === c.barber);
    else if (st.view === 'week') body.innerHTML = dayView(list, Array.from({ length: 7 }, (_, i) => { const d = addDays(from, i); return { key: d, label: `${weekdayShort(d)} ${d.slice(8)}/${d.slice(5, 7)}`, date: d }; }), (a, c) => a.date === c.date, true);
    else body.innerHTML = monthView(list, from);
    body.onclick = (e) => {
      const ev = e.target.closest('[data-appt]'); if (ev) return apptModal(Number(ev.dataset.appt), load);
      const sc = e.target.closest('[data-new]'); if (sc) return apptForm({ date: sc.dataset.date, time: sc.dataset.time, barber_id: sc.dataset.barber }, load);
      const md = e.target.closest('[data-day]'); if (md) { st.date = md.dataset.day; st.view = 'day'; sync(); }
    };
    const scroller = $('.cal-day-view', body);
    if (scroller && st.date === todaySP()) { const nl = $('.now-line', body); if (nl) scroller.scrollTop = Math.max(0, nl.offsetTop - 120); }
    loadAlerts();
  }
  function listView(list) {
    if (!list.length) return '<div class="card empty-state">Nenhum agendamento neste dia com os filtros escolhidos.</div>';
    return `<div class="card panel agenda-list"><div class="list">${list.map((a) => `<div class="li" data-appt="${a.id}" style="cursor:pointer"><span class="t">${fmtMin(a.start_min)}</span>
      <div class="m"><b>${esc(a.client_name)}</b><span>${esc(a.service_name)} • ${esc(a.barber_name)} • ${brl(a.price_cents)}${a.client_request ? ' • <span style="color:var(--warn)">solicitação do cliente</span>' : ''}</span></div>${statusBadge(a.status)}</div>`).join('')}</div></div>`;
  }
  function dayView(list, cols, match, compact = false) {
    let open = 24 * 60, close = 0;
    for (const h of Object.values(hoursCfg)) if (!h.closed) { open = Math.min(open, toM(h.open)); close = Math.max(close, toM(h.close)); }
    for (const a of list) { open = Math.min(open, a.start_min); close = Math.max(close, a.end_min); }
    if (open >= close) { open = 8 * 60; close = 20 * 60; }
    open = Math.floor(open / 60) * 60; close = Math.ceil(close / 60) * 60;
    const px = (m) => (m - open);
    const tpl = `56px repeat(${cols.length}, minmax(${compact ? 110 : 150}px, 1fr))`;
    const hours = []; for (let m = open; m < close; m += 60) hours.push(m);
    const now = nowMinSP(), today = todaySP();
    const colHtml = cols.map((c) => {
      const h = hoursCfg[new Date(c.date + 'T12:00:00Z').getUTCDay()];
      const closed = !h || h.closed;
      const evs = list.filter((a) => match(a, c));
      let clicks = '';
      if (!closed) for (let m = toM(h.open); m < toM(h.close); m += 30) clicks += `<div class="slot-click" style="top:${px(m)}px" data-new data-date="${c.date}" data-time="${fmtMin(m)}" data-barber="${c.barber || ''}" title="Novo agendamento ${fmtMin(m)}"></div>`;
      const barberIdx = (id) => compact ? Math.max(0, visibleBarbers().findIndex((b) => b.id === id)) : 0;
      const nB = compact ? Math.max(1, visibleBarbers().length) : 1;
      const evHtml = evs.map((a, i) => { const bi = barberIdx(a.barber_id); return `<div class="ev st-${a.status}" data-appt="${a.id}" style="--i:${i};top:${px(a.start_min) + 1}px;height:${Math.max(24, a.end_min - a.start_min - 2)}px;color:${compact ? barberColor(a.barber_id) : statusColor(a.status)};left:${4 + bi * (100 / nB)}%;right:auto;width:calc(${100 / nB}% - 8px)">
        ${a.client_request ? '<i class="req" title="Solicitação do cliente"></i>' : ''}<b>${fmtMin(a.start_min)} ${esc(a.client_name)}</b><span>${esc(a.service_name)}</span></div>`; }).join('');
      const nl = c.date === today && now >= open && now <= close ? `<div class="now-line" style="top:${px(now)}px"></div>` : '';
      return `<div class="cdv-col ${closed ? 'closed' : ''}" style="height:${close - open}px">${clicks}${evHtml}${nl}</div>`;
    }).join('');
    return `<div class="cal-day-view"><div class="cdv-head" style="grid-template-columns:${tpl}"><div></div>${cols.map((c) => `<div>${esc(c.label)}<small>${list.filter((a) => match(a, c) && !['cancelado', 'nao_compareceu'].includes(a.status)).length} agend.</small></div>`).join('')}</div>
      <div class="cdv-body" style="grid-template-columns:${tpl}"><div class="cdv-hours">${hours.map((m) => `<div>${fmtMin(m)}</div>`).join('')}</div>${colHtml}</div></div>
      ${compact ? `<div class="legend">${visibleBarbers().map((b) => `<span class="badge" style="color:${barberColor(b.id)}">${esc(b.name)}</span>`).join('')}</div>` : ''}`;
  }
  function monthView(list, from) {
    const startWd = new Date(from + 'T12:00:00Z').getUTCDay();
    const start = addDays(from, -startWd);
    const today = todaySP();
    let cells = '';
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      if (i >= 35 && d.slice(0, 7) !== from.slice(0, 7)) break;
      const evs = list.filter((a) => a.date === d && !['cancelado', 'nao_compareceu'].includes(a.status));
      cells += `<div class="mcell ${d.slice(0, 7) !== from.slice(0, 7) ? 'out' : ''} ${d === today ? 'today' : ''}" data-day="${d}"><span class="n">${Number(d.slice(8))}</span>
        ${evs.length ? `<span class="cnt">${evs.length}</span>` : ''}${evs.slice(0, 3).map((a) => `<span class="e" style="color:${barberColor(a.barber_id)}"><span style="color:var(--silver)">${fmtMin(a.start_min)} ${esc(a.client_name.split(' ')[0])}</span></span>`).join('')}${evs.length > 3 ? `<span class="more">+${evs.length - 3} mais</span>` : ''}</div>`;
    }
    return `<div class="month-grid">${['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((w) => `<div class="wd">${w}</div>`).join('')}${cells}</div>`;
  }
  async function loadAlerts() {
    const [late, reqs] = await Promise.all([api('/api/admin/late').catch(() => ({ late: [] })), api('/api/admin/appointments?requests=1&from=' + todaySP()).catch(() => [])]);
    $('#lateBox').innerHTML = late.late.map(lateAlert).join('');
    $('#reqBox').innerHTML = reqs.map((a) => `<div class="alert warn"><div class="m"><b>${a.client_request === 'cancelar' ? 'Pedido de cancelamento' : 'Pedido de reagendamento'}</b> — ${esc(a.client_name)} • ${dateBR(a.date)} ${fmtMin(a.start_min)}${a.client_request === 'reagendar' ? ` → <b>${dateBR(a.request_date)} ${fmtMin(a.request_start_min)}</b>` : ''}${a.request_note ? ` • “${esc(a.request_note)}”` : ''}</div>
      <button class="btn btn-xs" data-req="${a.id}" data-ok="1">Aprovar</button><button class="btn btn-ghost btn-xs" data-req="${a.id}" data-ok="0">Recusar</button></div>`).join('');
  }
  main.addEventListener('click', async (e) => {
    const r = e.target.closest('[data-req]');
    if (r) { await guard(() => api(`/api/admin/appointments/${r.dataset.req}/request`, { method: 'POST', body: { approve: r.dataset.ok === '1' } }), r); toast('Solicitação atualizada', 'ok'); load(); }
    const lt = e.target.closest('[data-arrived]');
    if (lt) { await guard(() => api(`/api/admin/appointments/${lt.dataset.arrived}/status`, { method: 'PATCH', body: { status: 'chegou' } }), lt); toast('Chegada registrada', 'ok'); load(); }
    const wa = e.target.closest('[data-wa-log]');
    if (wa) api('/api/admin/messages/manual', { method: 'POST', body: JSON.parse(wa.dataset.waLog) }).catch(() => {});
  });
  const sync = () => { $$('#viewSeg button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === st.view)); $('#agDate').value = st.date; load(); };
  $('#viewSeg').onclick = (e) => { const b = e.target.closest('[data-v]'); if (b) { st.view = b.dataset.v; sync(); } };
  main.querySelector('[data-today]').onclick = () => { st.date = todaySP(); sync(); };
  $$('[data-mv]', main).forEach((b) => b.onclick = () => {
    const n = Number(b.dataset.mv);
    if (st.view === 'month') { const [y, m] = st.date.split('-').map(Number); st.date = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 10); }
    else st.date = addDays(st.date, st.view === 'week' ? 7 * n : n);
    sync();
  });
  $('#agDate').onchange = (e) => { if (e.target.value) { st.date = e.target.value; load(); } };
  $('#fBarber') && ($('#fBarber').onchange = (e) => { st.barber = e.target.value; load(); });
  $('#fService').onchange = (e) => { st.service = e.target.value; load(); };
  $('#fStatus').onchange = (e) => { st.status = e.target.value; load(); };
  $('#newAppt').onclick = () => apptForm({ date: st.date }, load);
  pageTimers.push(setInterval(loadAlerts, 30_000));
  await load();
}
const toM = (h) => { const [a, b] = String(h).split(':').map(Number); return a * 60 + b; };
const statusColor = (s) => ({ aguardando: '#E8C26A', confirmado: '#8EB8F0', chegou: '#C9A7F5', em_atendimento: '#fff', concluido: '#7FD69A', cancelado: '#777', nao_compareceu: '#EE7B7B' }[s]);
const lateAlert = (a) => `<div class="alert"><span class="pill-late">+${a.late_min} min</span><div class="m"><b>${esc(a.client_name)}</b> está atrasado — horário ${fmtMin(a.start_min)} • ${esc(a.service_name)} • ${esc(a.barber_name)}<br><span style="font-size:12.5px;color:var(--metal)">Sem registro de chegada. O status não é alterado automaticamente.</span></div>
  <a class="btn btn-wa btn-xs" href="${esc(a.wa_link)}" target="_blank" rel="noopener" data-wa-log='${esc(JSON.stringify({ client_id: a.client_id, appointment_id: a.id, kind: 'atraso', body: a.message }))}'>WhatsApp</a>
  <button class="btn btn-ghost btn-xs" data-arrived="${a.id}">Cliente chegou</button></div>`;

async function apptModal(id, reload) {
  const a = await guard(() => api(`/api/admin/appointments/${id}`));
  const waText = `Olá, ${a.client_name.split(' ')[0]}! Aqui é da Barbearia DB sobre seu horário de ${dateBR(a.date)} às ${fmtMin(a.start_min)} (${a.service_name}).`;
  const m = modal(`<h3>${esc(a.client_name)}</h3>
    <div class="dl"><div><small>Serviço</small><span>${esc(a.service_name)}</span></div><div><small>Profissional</small><span>${esc(a.barber_name)}</span></div>
      <div><small>Data e horário</small><span>${dateBR(a.date)} • ${fmtMin(a.start_min)}–${fmtMin(a.end_min)}</span></div><div><small>Telefone</small><span>${phoneBR(a.client_phone)}</span></div>
      <div><small>Valor</small><span>${brl(a.price_cents)}${a.paid_cents ? ` <span class="badge st-concluido">Pago ${brl(a.paid_cents)}</span>` : ''}</span></div><div><small>Código / origem</small><span>${esc(a.code)} • ${a.source === 'online' ? 'Site' : 'Painel'}</span></div>
      ${a.notes ? `<div style="grid-column:1/-1"><small>Observação</small><span>${esc(a.notes)}</span></div>` : ''}
      ${a.client_request ? `<div style="grid-column:1/-1"><small>Solicitação do cliente</small><span style="color:var(--warn)">${a.client_request === 'cancelar' ? 'Cancelar' : `Reagendar para ${dateBR(a.request_date)} ${fmtMin(a.request_start_min)}`}</span></div>` : ''}</div>
    <p class="label" style="margin-bottom:10px">Status</p>
    <div class="status-flow">${Object.entries(STATUS).map(([k, v]) => `<button data-st="${k}" aria-pressed="${a.status === k}">${v}</button>`).join('')}</div>
    <div class="modal-actions"><a class="btn btn-wa btn-sm" target="_blank" rel="noopener" href="https://wa.me/${a.client_phone}?text=${encodeURIComponent(waText)}">WhatsApp</a>
      ${can('finance') && !a.paid_cents && a.status === 'concluido' ? '<button class="btn btn-ghost btn-sm" data-pay>Registrar pagamento</button>' : ''}
      <button class="btn btn-ghost btn-sm" data-edit>Editar / reagendar</button></div>`);
  m.el.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-st]');
    if (b) {
      const status = b.dataset.st;
      let payment;
      if (status === 'concluido' && !a.paid_cents) { payment = await payPrompt(a.price_cents); if (payment === undefined) return; }
      if (['cancelado', 'nao_compareceu'].includes(status) && !(await confirmDialog(`Marcar como “${STATUS[status]}”?`, { danger: true }))) return;
      await guard(() => api(`/api/admin/appointments/${a.id}/status`, { method: 'PATCH', body: { status, payment } }), b);
      toast(payment ? 'Concluído e pagamento registrado' : 'Status atualizado', 'ok'); m.close(); reload?.();
    }
    if (e.target.closest('[data-edit]')) { m.close(); apptForm(a, reload); }
    if (e.target.closest('[data-pay]')) {
      const p = await payPrompt(a.price_cents); if (!p) return;
      await guard(() => api('/api/admin/payments', { method: 'POST', body: { appointment_id: a.id, amount: p.amount, method: p.method } }));
      toast('Pagamento registrado', 'ok'); m.close(); reload?.();
    }
  });
}

function payPrompt(cents) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(`<h3>Registrar pagamento</h3><p style="color:var(--metal);margin-top:-8px">Somente pagamentos registrados contam como faturamento.</p>
      <div class="form-grid"><label class="field"><span>Valor recebido (R$)</span><input class="input" name="amount" value="${money(cents)}" inputmode="decimal"></label>
      <label class="field"><span>Forma de pagamento</span><select class="input" name="method">${Object.entries(METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label></div>
      <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-skip>Concluir sem pagamento</button><button class="btn btn-sm" data-ok>Confirmar</button></div>`, { onClose: () => { if (!done) resolve(undefined); } });
    m.el.querySelector('[data-ok]').onclick = () => { done = true; resolve({ amount: $('[name=amount]', m.el).value, method: $('[name=method]', m.el).value }); m.close(); };
    m.el.querySelector('[data-skip]').onclick = () => { done = true; resolve(null); m.close(); };
  });
}

function apptForm(a = {}, reload) {
  const editing = !!a.id;
  const barbers = S.barbers.filter((b) => b.active && (can('agenda_all') || b.id === S.me.user.barber_id));
  const m = modal(`<h3>${editing ? 'Editar agendamento' : 'Novo agendamento'}</h3><form class="form-grid" novalidate>
    ${editing ? `<div class="full"><span class="label">Cliente</span><div style="color:#fff;margin-top:6px">${esc(a.client_name)} • ${phoneBR(a.client_phone)}</div></div>` :
      `<label class="field full"><span>Cliente existente (busque por nome/telefone) ou preencha abaixo</span><input class="input" name="search" placeholder="Buscar cliente..." list="clientList" autocomplete="off"><datalist id="clientList"></datalist></label>
      <label class="field"><span>Nome</span><input class="input" name="name"></label><label class="field"><span>Telefone</span><input class="input" name="phone" inputmode="tel"></label>`}
    <label class="field"><span>Serviço</span><select class="input" name="service_id">${S.services.filter((s) => s.active || s.id === a.service_id).map((s) => `<option value="${s.id}" ${s.id === a.service_id ? 'selected' : ''}>${esc(s.name)} — ${brl(s.price_cents)} • ${s.duration_min}min</option>`).join('')}</select></label>
    <label class="field"><span>Profissional</span><select class="input" name="barber_id">${barbers.map((b) => `<option value="${b.id}" ${String(b.id) === String(a.barber_id) ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${a.date || todaySP()}"></label>
    <label class="field"><span>Horário</span><input class="input" name="time" list="timeList" placeholder="HH:MM" autocomplete="off"><datalist id="timeList"></datalist></label>
    <label class="field"><span>Valor (R$)</span><input class="input" name="price" inputmode="decimal" value="${a.price_cents != null ? money(a.price_cents) : ''}" placeholder="Padrão do serviço"></label>
    ${editing ? '' : `<label class="field"><span>Status inicial</span><select class="input" name="status"><option value="confirmado">Confirmado</option><option value="aguardando">Aguardando confirmação</option></select></label>`}
    <label class="field full"><span>Observação</span><input class="input" name="notes" maxlength="300" value="${esc(a.notes || '')}"></label></form>
    <p style="font-size:12px;color:var(--metal)">Horários listados respeitam expediente, intervalos, folgas e conflitos. Você pode digitar outro horário para encaixe (sem sobrepor atendimentos).</p>
    <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button><button class="btn btn-sm" data-save>${editing ? 'Salvar' : 'Agendar'}</button></div>`, { wide: true });
  const f = $('form', m.el);
  let clientId = null, clients = [];
  if (!editing) {
    maskPhone(f.phone);
    let t; f.search.addEventListener('input', () => {
      clearTimeout(t); t = setTimeout(async () => {
        const q = f.search.value.trim();
        const hit = clients.find((c) => `${c.name} • ${phoneBR(c.phone)}` === q);
        if (hit) { clientId = hit.id; f.name.value = hit.name; f.phone.value = phoneBR(hit.phone); return; }
        clientId = null; if (q.length < 2) return;
        clients = (await api('/api/admin/clients?q=' + encodeURIComponent(q))).clients.slice(0, 12);
        $('#clientList').innerHTML = clients.map((c) => `<option value="${esc(c.name)} • ${phoneBR(c.phone)}">`).join('');
      }, 250);
    });
  }
  const cur = a.start_min != null ? fmtMin(a.start_min) : a.time;
  let first = true;
  async function loadTimes() {
    const q = new URLSearchParams({ date: f.date.value, barber_id: f.barber_id.value, service_id: f.service_id.value }); if (editing) q.set('exclude', a.id);
    const slots = f.date.value ? await api('/api/admin/slots?' + q).catch(() => []) : [];
    $('#timeList', m.el).innerHTML = slots.map((x) => `<option value="${x}">`).join('');
    const keep = first && cur && (editing || slots.includes(cur));
    f.time.value = keep ? cur : slots[0] || '';
    first = false;
    if (!slots.length) toast('Sem horários livres na grade para esta data/profissional.', '');
  }
  ['date', 'barber_id', 'service_id'].forEach((n) => f[n].addEventListener('change', loadTimes));
  loadTimes();
  $('[data-save]', m.el).onclick = (e) => guard(async () => {
    const body = { service_id: f.service_id.value, barber_id: f.barber_id.value, date: f.date.value, time: f.time.value, price: f.price.value, notes: f.notes.value };
    if (editing) await api(`/api/admin/appointments/${a.id}`, { method: 'PUT', body });
    else await api('/api/admin/appointments', { method: 'POST', body: { ...body, client_id: clientId, name: f.name.value, phone: f.phone.value, status: f.status.value } });
    toast(editing ? 'Agendamento atualizado' : 'Agendamento criado', 'ok'); m.close(); reload?.();
  }, e.currentTarget);
}

// ======================= CLIENTES =======================
async function Clients(main) {
  const st = { q: '', segment: '' };
  main.innerHTML = `<div class="page">${topbar('Clientes', 'CRM — histórico, frequência e relacionamento', `<button class="btn btn-sm" id="newClient">${I.plus.replace('<svg', '<svg width="14"')} Novo cliente</button>`)}
    <div class="kpis" id="segK"></div>
    <div class="toolbar"><input class="input grow" id="cq" placeholder="Pesquisar por nome ou telefone..." type="search"></div>
    <div id="clTable"></div></div>`;
  async function load() {
    const r = await guard(() => api(`/api/admin/clients?q=${encodeURIComponent(st.q)}&segment=${st.segment}`));
    const seg = [['', 'Todos', Object.values(r.counts).reduce((a, b) => a + b, 0)], ['frequente', 'Frequentes', r.counts.frequente || 0], ['novo', 'Novos', r.counts.novo || 0], ['inativo', `Inativos (+${r.inactive_days}d)`, r.counts.inativo || 0], ['regular', 'Regulares', r.counts.regular || 0]];
    $('#segK').innerHTML = seg.map(([k, l, n], i) => `<button class="card kpi" style="--i:${i};text-align:left;cursor:pointer;${st.segment === k ? 'border-color:#fff' : ''}" data-seg="${k}"><small>${l}</small><b>${n}</b></button>`).join('');
    const fin = can('finance');
    $('#clTable').innerHTML = r.clients.length ? `<div class="table-wrap"><table class="tbl responsive"><thead><tr><th>Cliente</th><th>Telefone</th><th>Visitas</th><th>Último corte</th><th>Frequência</th>${fin ? '<th class="num">Total gasto</th>' : ''}<th>Próximo</th><th>Perfil</th></tr></thead><tbody>
      ${r.clients.map((c) => `<tr class="click" data-client="${c.id}"><td><b>${esc(c.name)}</b></td><td data-hide>${phoneBR(c.phone)}</td><td data-hide>${c.visits}</td>
        <td>${c.last_visit ? `${dateBR(c.last_visit)} <span style="color:var(--metal)">(${c.days_since}d)</span>` : '—'}</td><td data-hide>${c.frequency_days ? `a cada ${c.frequency_days}d` : '—'}</td>
        ${fin ? `<td class="num" data-hide>${brl(c.total_spent)}</td>` : ''}<td data-hide>${c.next_appt ? `${dateBR(c.next_appt)} ${c.next_appt.slice(11)}` : '—'}</td><td><span class="badge plain">${c.segment}</span></td></tr>`).join('')}</tbody></table></div>`
      : '<div class="card empty-state">Nenhum cliente encontrado.</div>';
  }
  let t; $('#cq').oninput = (e) => { clearTimeout(t); t = setTimeout(() => { st.q = e.target.value; load(); }, 250); };
  main.addEventListener('click', (e) => {
    const s = e.target.closest('[data-seg]'); if (s) { st.segment = s.dataset.seg; load(); }
    const c = e.target.closest('[data-client]'); if (c) clientModal(Number(c.dataset.client), load);
  });
  $('#newClient').onclick = () => clientForm({}, load);
  await load();
}

async function clientModal(id, reload) {
  const r = await guard(() => api('/api/admin/clients/' + id));
  const c = r.client;
  const m = modal(`<div class="client-head"><div class="avatar">${esc(c.name[0])}</div><div><h3 style="margin:0">${esc(c.name)}</h3><span style="color:var(--metal)">${phoneBR(c.phone)} ${c.marketing_opt_in ? '• aceita comunicação' : '• sem consentimento de marketing'}</span></div></div>
    <div class="kpis" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr))">
      <div class="card kpi"><small>Visitas</small><b>${c.visits}</b></div>
      ${c.total_spent != null ? `<div class="card kpi"><small>Total gasto</small><b>${brl(c.total_spent)}</b></div>` : ''}
      <div class="card kpi"><small>Último corte</small><b style="font-size:17px">${c.last_visit ? dateBR(c.last_visit) : '—'}</b><div class="hint">${r.last_service ? esc(r.last_service) : ''}</div></div>
      <div class="card kpi"><small>Frequência</small><b style="font-size:17px">${c.frequency_days ? `${c.frequency_days} dias` : '—'}</b></div>
      <div class="card kpi"><small>Próximo</small><b style="font-size:17px">${c.next_appt ? dateBR(c.next_appt) + ' ' + c.next_appt.slice(11) : '—'}</b></div></div>
    <p class="label">Serviços favoritos</p><p>${r.favorites.map((f) => `<span class="badge plain">${esc(f.name)} ×${f.n}</span>`).join(' ') || '—'}</p>
    ${c.notes ? `<p class="label">Notas</p><p>${esc(c.notes)}</p>` : ''}
    <p class="label" style="margin-top:18px">Histórico de atendimentos</p>
    <div class="list">${r.history.map((h) => `<div class="li"><span class="t" style="width:80px">${dateBR(h.date)}</span><div class="m"><b>${esc(h.service_name)}</b><span>${fmtMin(h.start_min)} • ${esc(h.barber_name)} • ${brl(h.price_cents)}</span></div>${statusBadge(h.status)}</div>`).join('') || '<div class="empty-state">Sem atendimentos.</div>'}</div>
    <div class="modal-actions"><a class="btn btn-wa btn-sm" href="https://wa.me/${c.phone}" target="_blank" rel="noopener">WhatsApp</a><button class="btn btn-ghost btn-sm" data-edit>Editar</button><button class="btn btn-sm" data-book>Agendar</button></div>`, { wide: true });
  $('[data-edit]', m.el).onclick = () => { m.close(); clientForm(c, reload); };
  $('[data-book]', m.el).onclick = () => { m.close(); if (can('agenda')) { location.hash = '#/agenda'; setTimeout(() => apptFormFor(c), 400); } };
}
function apptFormFor(c) { apptForm({ date: todaySP() }, () => route()); setTimeout(() => { const f = $('.modal form'); if (f) { f.name.value = c.name; f.phone.value = phoneBR(c.phone); } }, 50); }

function clientForm(c = {}, reload) {
  const m = modal(`<h3>${c.id ? 'Editar cliente' : 'Novo cliente'}</h3><form class="form-grid" novalidate>
    <label class="field"><span>Nome</span><input class="input" name="name" value="${esc(c.name || '')}"></label>
    <label class="field"><span>Telefone</span><input class="input" name="phone" value="${c.phone ? phoneBR(c.phone) : ''}" inputmode="tel"></label>
    <label class="field full"><span>Notas</span><textarea class="input" name="notes">${esc(c.notes || '')}</textarea></label>
    <label class="check full"><input type="checkbox" name="opt" ${c.marketing_opt_in ? 'checked' : ''}> Cliente autorizou receber mensagens de relacionamento (consentimento).</label></form>
    <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button><button class="btn btn-sm" data-save>Salvar</button></div>`);
  const f = $('form', m.el); maskPhone(f.phone);
  $('[data-save]', m.el).onclick = (e) => guard(async () => {
    const body = { name: f.name.value, phone: f.phone.value, notes: f.notes.value, marketing_opt_in: f.opt.checked };
    await api(c.id ? '/api/admin/clients/' + c.id : '/api/admin/clients', { method: c.id ? 'PUT' : 'POST', body });
    toast('Cliente salvo', 'ok'); m.close(); reload?.();
  }, e.currentTarget);
}

// ======================= FINANCEIRO =======================
async function Finance(main) {
  const st = { period: 'month', tab: 'receitas' };
  main.innerHTML = `<div class="page">${topbar('Financeiro', 'Receitas, despesas, custos e lucro', `<button class="btn btn-ghost btn-sm" id="expPdf">Exportar PDF</button><button class="btn btn-ghost btn-sm" id="expXls">Exportar Excel</button>`)}${demoBanner()}
    <div class="toolbar" id="per"></div><div class="kpis" id="finK"></div>
    <div class="card panel" style="margin-bottom:14px;font-size:13px;color:var(--metal)"><b style="color:#fff">Como calculamos:</b> Faturamento = soma dos pagamentos registrados (agendamentos não pagos não entram). Despesas = gastos administrativos/fixos. Custos operacionais = gastos ligados ao atendimento (produtos, manutenção). Lucro líquido = Faturamento − Despesas − Custos.</div>
    <div class="tabs" id="finTabs">${[['receitas', 'Receitas'], ['despesas', 'Despesas e custos'], ['analise', 'Análise']].map(([k, l]) => `<button data-tab="${k}" aria-selected="${st.tab === k}">${l}</button>`).join('')}</div>
    <div id="finBody"></div></div>`;
  $('#per').append(periodControl(st, load));
  $('#expPdf').onclick = () => { location.href = `/api/admin/finance/export?format=pdf&${qs(st)}`; };
  $('#expXls').onclick = () => { location.href = `/api/admin/finance/export?format=xlsx&${qs(st)}`; };
  $('#finTabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { st.tab = b.dataset.tab; $$('#finTabs button').forEach((x) => x.setAttribute('aria-selected', x === b)); load(); } };
  async function load() {
    const s = await guard(() => api('/api/admin/finance/summary?' + qs(st)));
    const k = (l, v, cls = '', hint = '', i = 0) => `<div class="card kpi ${cls}" style="--i:${i}"><small>${l}</small><b data-v="${v}">${brl(0)}</b>${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
    $('#finK').innerHTML = k('Faturamento', s.revenue, 'hero', `${s.payments} pagamentos`) + k('Despesas', s.despesas, '', '', 1) + k('Custos operacionais', s.custos, '', '', 2) + k('Lucro líquido', s.net, s.net >= 0 ? 'pos' : 'neg', s.revenue ? `Margem ${Math.round((s.net / s.revenue) * 100)}%` : '', 3) + k('Ticket médio', s.ticket, '', '', 4);
    $$('[data-v]', $('#finK')).forEach((el) => countUp(el, Number(el.dataset.v), { format: (v) => brl(Math.round(v)) }));
    const body = $('#finBody');
    if (st.tab === 'receitas') {
      const rows = await api('/api/admin/payments?' + qs(st));
      body.innerHTML = `<div class="toolbar"><button class="btn btn-sm" id="newPay">${I.plus.replace('<svg', '<svg width="14"')} Registrar receita</button></div>
        ${rows.length ? `<div class="table-wrap"><table class="tbl responsive"><thead><tr><th>Data</th><th>Cliente</th><th>Serviço / descrição</th><th>Profissional</th><th>Forma</th><th class="num">Valor</th><th></th></tr></thead><tbody>
        ${rows.map((p) => `<tr><td>${dateBR(p.paid_at)} ${p.paid_at.slice(11, 16)}</td><td data-hide>${esc(p.client_name || '—')}</td><td><b>${esc(p.service_name || p.description || 'Avulso')}</b></td><td data-hide>${esc(p.barber_name || '—')}</td><td data-hide>${METHODS[p.method]}</td><td class="num"><b>${brl(p.amount_cents)}</b></td><td data-hide><button class="btn btn-ghost btn-xs" data-delpay="${p.id}">Excluir</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty-state">Nenhuma receita no período.</div>'}`;
      $('#newPay').onclick = () => payForm(load);
    } else if (st.tab === 'despesas') {
      const r = await api('/api/admin/expenses?' + qs(st));
      body.innerHTML = `<div class="toolbar"><button class="btn btn-sm" id="newExp">${I.plus.replace('<svg', '<svg width="14"')} Nova despesa / custo</button></div>
        ${r.expenses.length ? `<div class="table-wrap"><table class="tbl responsive"><thead><tr><th>Data</th><th>Tipo</th><th>Categoria</th><th>Descrição</th><th>Recorrência</th><th class="num">Valor</th><th></th></tr></thead><tbody>
        ${r.expenses.map((x) => `<tr><td>${dateBR(x.date)}</td><td data-hide><span class="badge plain">${x.kind === 'custo' ? 'Custo' : 'Despesa'}</span></td><td><b>${esc(x.category)}</b></td><td data-hide>${esc(x.description)}${x.receipt ? ` <a href="/api/admin/expenses/${x.id}/receipt" target="_blank" style="color:var(--info)">comprovante</a>` : ''}</td><td data-hide>${x.recurrence}</td><td class="num"><b>${brl(x.amount_cents)}</b></td>
          <td data-hide style="white-space:nowrap"><button class="btn btn-ghost btn-xs" data-editexp='${esc(JSON.stringify(x))}'>Editar</button> <button class="btn btn-ghost btn-xs" data-delexp="${x.id}">Excluir</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty-state">Nenhuma despesa no período.</div>'}`;
      $('#newExp').onclick = () => expForm({}, r.categories, load);
      body.onclick = (e) => { const b = e.target.closest('[data-editexp]'); if (b) expForm(JSON.parse(b.dataset.editexp), r.categories, load); };
    } else {
      body.innerHTML = `<div class="grid-3"><div class="card panel"><h3>Receita por serviço</h3><div class="chart-box sm"><canvas id="fSvc"></canvas></div></div>
        <div class="card panel"><h3>Receita por profissional</h3><div class="chart-box sm"><canvas id="fBarb"></canvas></div></div>
        <div class="card panel"><h3>Formas de pagamento</h3><div class="chart-box sm"><canvas id="fMeth"></canvas></div></div></div>
        <div class="card panel"><h3>Despesas e custos por categoria</h3><div class="chart-box"><canvas id="fCat"></canvas></div></div>`;
      const pal = ['#fff', '#D9D9D9', '#aaa', '#777', '#555', '#333', '#222'];
      const dn = (id, rows, lab) => chart($('#' + id), { type: 'doughnut', data: { labels: rows.map(lab), datasets: [{ data: rows.map((r) => r.v), backgroundColor: pal, borderColor: '#0b0b0b', borderWidth: 3 }] }, options: { cutout: '64%', interaction: { mode: 'nearest' }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: (c) => `${c.label}: ${brl(c.raw)}` } } } } });
      dn('fSvc', s.byService, (r) => r.name); dn('fBarb', s.byBarber, (r) => r.name); dn('fMeth', s.byMethod, (r) => METHODS[r.method]);
      chart($('#fCat'), { type: 'bar', data: { labels: s.byCategory.map((c) => `${c.category} (${c.kind})`), datasets: [{ label: 'Total', data: s.byCategory.map((c) => c.v), backgroundColor: s.byCategory.map((c) => c.kind === 'custo' ? '#777' : '#D9D9D9'), borderRadius: 6 }] },
        options: { plugins: { legend: { display: false }, tooltip: moneyTip }, scales: { y: { ticks: moneyTick }, x: { grid: { display: false } } } } });
    }
  }
  main.addEventListener('click', async (e) => {
    const p = e.target.closest('[data-delpay]'); if (p && await confirmDialog('Excluir este pagamento? O faturamento será recalculado.', { danger: true, ok: 'Excluir' })) { await guard(() => api('/api/admin/payments/' + p.dataset.delpay, { method: 'DELETE' })); toast('Pagamento excluído', 'ok'); load(); }
    const x = e.target.closest('[data-delexp]'); if (x && await confirmDialog('Excluir esta despesa?', { danger: true, ok: 'Excluir' })) { await guard(() => api('/api/admin/expenses/' + x.dataset.delexp, { method: 'DELETE' })); toast('Despesa excluída', 'ok'); load(); }
  });
  await load();
}
function payForm(reload) {
  const m = modal(`<h3>Registrar receita</h3><form class="form-grid" novalidate>
    <label class="field"><span>Valor (R$)</span><input class="input" name="amount" inputmode="decimal" placeholder="0,00"></label>
    <label class="field"><span>Forma</span><select class="input" name="method">${Object.entries(METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
    <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${todaySP()}"></label>
    <label class="field"><span>Serviço (opcional)</span><select class="input" name="service_id"><option value="">Avulso / produto</option>${S.services.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Profissional (opcional)</span><select class="input" name="barber_id"><option value="">—</option>${S.barbers.map((b) => `<option value="${b.id}">${esc(b.name)}</option>`).join('')}</select></label>
    <label class="field"><span>Descrição</span><input class="input" name="description" placeholder="Ex.: venda de pomada"></label></form>
    <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button><button class="btn btn-sm" data-save>Salvar</button></div>`);
  const f = $('form', m.el);
  $('[data-save]', m.el).onclick = (e) => guard(async () => {
    await api('/api/admin/payments', { method: 'POST', body: Object.fromEntries(new FormData(f)) });
    toast('Receita registrada', 'ok'); m.close(); reload();
  }, e.currentTarget);
}
function expForm(x, cats, reload) {
  const m = modal(`<h3>${x.id ? 'Editar' : 'Nova'} despesa / custo</h3><form class="form-grid" novalidate>
    <label class="field"><span>Tipo</span><select class="input" name="kind"><option value="despesa">Despesa (fixa/administrativa)</option><option value="custo" ${x.kind === 'custo' ? 'selected' : ''}>Custo operacional</option></select></label>
    <label class="field"><span>Categoria</span><select class="input" name="category">${cats.map((c) => `<option ${c === x.category ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <label class="field"><span>Valor (R$)</span><input class="input" name="amount" inputmode="decimal" value="${x.amount_cents ? money(x.amount_cents) : ''}"></label>
    <label class="field"><span>Data</span><input class="input" type="date" name="date" value="${x.date || todaySP()}"></label>
    <label class="field"><span>Recorrência</span><select class="input" name="recurrence">${['nenhuma', 'semanal', 'mensal'].map((r) => `<option ${r === x.recurrence ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
    <label class="field"><span>Comprovante (opcional)</span><input class="input" type="file" name="receipt" accept="image/*,application/pdf" style="padding-top:11px"></label>
    <label class="field full"><span>Descrição</span><input class="input" name="description" value="${esc(x.description || '')}"></label></form>
    <p style="font-size:12px;color:var(--metal)">Despesas recorrentes geram automaticamente o próximo lançamento quando a data chegar.</p>
    <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button><button class="btn btn-sm" data-save>Salvar</button></div>`);
  const f = $('form', m.el);
  $('[data-save]', m.el).onclick = (e) => guard(async () => {
    const fd = new FormData(f); if (!f.receipt.files.length) fd.delete('receipt');
    await api('/api/admin/expenses' + (x.id ? '/' + x.id : ''), { method: x.id ? 'PUT' : 'POST', form: fd });
    toast('Despesa salva', 'ok'); m.close(); reload();
  }, e.currentTarget);
}

// ======================= NOTIFICAÇÕES / FIDELIZAÇÃO =======================
async function Loyalty(main) {
  const st = { tab: 'alertas', days: null };
  const tabs = [['alertas', 'Atrasos e alertas'], ...(can('clients') ? [['inativos', 'Recuperar inativos'], ['campanhas', 'Campanhas']] : [])];
  main.innerHTML = `<div class="page">${topbar('Notificações & fidelização', S.me.whatsapp_api ? 'WhatsApp Business API conectada' : 'WhatsApp API não configurada — mensagens abrem no WhatsApp com o texto pronto')}
    <div class="tabs" id="lTabs">${tabs.map(([k, l]) => `<button data-tab="${k}" aria-selected="${st.tab === k}">${l}</button>`).join('')}</div><div id="lBody"></div></div>`;
  $('#lTabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { st.tab = b.dataset.tab; $$('#lTabs button').forEach((x) => x.setAttribute('aria-selected', x === b)); load(); } };
  const body = $('#lBody');
  async function load() {
    if (st.tab === 'alertas') {
      const [late, n] = await Promise.all([api('/api/admin/late').catch(() => ({ late: [], tolerance: 0 })), api('/api/admin/notifications')]);
      body.innerHTML = `<div class="card panel" style="margin-bottom:14px"><h3>Atrasos agora <span class="badge plain r">tolerância ${late.tolerance} min</span></h3>
        ${late.late.length ? late.late.map(lateAlert).join('') : '<div class="empty-state">Nenhum cliente atrasado no momento.</div>'}</div>
        <div class="card panel"><h3>Notificações internas <button class="btn btn-ghost btn-xs r" id="readAll">Marcar todas como lidas</button></h3>
        <div class="list">${n.notifications.map((x) => `<div class="li" style="${x.read_at ? 'opacity:.55' : ''}"><span class="badge plain" style="flex:none">${({ novo_agendamento: 'Agendamento', atraso: 'Atraso', solicitacao: 'Cliente' })[x.type] || x.type}</span>
          <div class="m"><b>${esc(x.title)}</b><span>${esc(x.body)} • ${new Date(x.created_at.replace(' ', 'T') + 'Z').toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}</span></div>${x.read_at ? '' : `<button class="btn btn-ghost btn-xs" data-read="${x.id}">Lida</button>`}</div>`).join('') || '<div class="empty-state">Sem notificações.</div>'}</div></div>`;
      $('#readAll').onclick = async () => { await api('/api/admin/notifications/read-all', { method: 'POST', body: {} }); load(); pollNotifications(); };
    } else if (st.tab === 'inativos') {
      const r = await guard(() => api('/api/admin/inactive' + (st.days ? '?days=' + st.days : '')));
      st.days = r.days;
      body.innerHTML = `<div class="toolbar"><span class="label">Sem visitar há</span><div class="seg" id="dSeg">${[20, 30, 45, 60].map((d) => `<button data-d="${d}" aria-pressed="${r.days === d}">${d} dias</button>`).join('')}</div>
          <input class="input" type="number" min="1" max="730" id="dCustom" placeholder="Personalizado" style="width:140px" value="${[20, 30, 45, 60].includes(r.days) ? '' : r.days}">
          <span style="color:var(--metal);font-size:12.5px">Carência entre contatos: ${r.cooldown} dias</span></div>
        <div class="card panel"><h3>${r.clients.length} cliente(s) para reativar <span class="r" style="display:flex;gap:8px"><button class="btn btn-ghost btn-xs" id="selAll">Selecionar elegíveis</button><button class="btn btn-sm" id="mkCamp">Criar campanha</button></span></h3>
        ${r.clients.length ? `<div class="table-wrap"><table class="tbl responsive"><thead><tr><th></th><th>Cliente</th><th>Último atendimento</th><th>Dias sem cortar</th><th>Serviço mais usado</th><th>Situação</th><th>Contato</th></tr></thead><tbody>
          ${r.clients.map((c) => { const ok = c.marketing_opt_in && !c.in_cooldown; return `<tr><td><input type="checkbox" data-sel="${c.id}" ${ok ? '' : 'disabled'} style="width:18px;height:18px;accent-color:#fff"></td><td><b>${esc(c.name)}</b></td><td data-hide>${dateBR(c.last_visit)}</td><td><b>${c.days_since}</b></td><td data-hide>${esc(c.top_service || '—')}</td>
            <td data-hide>${!c.marketing_opt_in ? '<span class="badge st-cancelado">Sem consentimento</span>' : c.in_cooldown ? `<span class="badge st-aguardando">Contatado há ${c.last_contact_days}d</span>` : '<span class="badge st-concluido">Elegível</span>'}</td>
            <td>${c.marketing_opt_in ? `<a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${esc(c.wa_link)}" data-wa-log='${esc(JSON.stringify({ client_id: c.id, kind: 'reativacao', body: c.message }))}'>WhatsApp</a>` : '—'}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="empty-state">Nenhum cliente inativo neste período. 👏</div>'}</div>`;
      $('#dSeg').onclick = (e) => { const b = e.target.closest('[data-d]'); if (b) { st.days = Number(b.dataset.d); load(); } };
      $('#dCustom').onchange = (e) => { if (Number(e.target.value) > 0) { st.days = Number(e.target.value); load(); } };
      $('#selAll') && ($('#selAll').onclick = () => $$('[data-sel]:not(:disabled)').forEach((x) => (x.checked = true)));
      $('#mkCamp').onclick = () => campaignModal(r, $$('[data-sel]:checked').map((x) => Number(x.dataset.sel)), load);
    } else {
      const list = await api('/api/admin/campaigns');
      body.innerHTML = list.length ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Campanha</th><th>Inatividade</th><th>Contatados</th><th>Criada em</th></tr></thead><tbody>
        ${list.map((k) => `<tr><td><b>${esc(k.name)}</b><div style="font-size:12px;color:var(--metal)">${esc(k.template.slice(0, 90))}…</div></td><td>${k.inactive_days} dias</td><td>${k.contacted}</td><td>${dateBR(k.created_at)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="card empty-state">Nenhuma campanha criada ainda.</div>';
    }
  }
  main.addEventListener('click', async (e) => {
    const r = e.target.closest('[data-read]'); if (r) { await api(`/api/admin/notifications/${r.dataset.read}/read`, { method: 'POST', body: {} }); load(); pollNotifications(); }
    const lt = e.target.closest('[data-arrived]'); if (lt) { await guard(() => api(`/api/admin/appointments/${lt.dataset.arrived}/status`, { method: 'PATCH', body: { status: 'chegou' } })); toast('Chegada registrada', 'ok'); load(); }
    const wa = e.target.closest('[data-wa-log]'); if (wa) { api('/api/admin/messages/manual', { method: 'POST', body: JSON.parse(wa.dataset.waLog) }).catch(() => {}); wa.textContent = 'Aberto ✓'; }
  });
  pageTimers.push(setInterval(() => { if (st.tab === 'alertas') load(); }, 30_000));
  await load();
}

async function campaignModal(r, ids, reload) {
  if (!ids.length) return toast('Selecione ao menos um cliente elegível.', 'err');
  const settings = can('settings') ? (await api('/api/admin/settings')).settings : null;
  const m = modal(`<h3>Campanha de recuperação</h3>
    <div class="form-grid"><label class="field"><span>Nome</span><input class="input" name="name" value="Reativação ${r.days} dias — ${dateBR(todaySP())}"></label>
    <div class="field"><span>Destinatários</span><div style="color:#fff;padding-top:12px">${ids.length} cliente(s)</div></div>
    <label class="field full"><span>Mensagem ([nome] é substituído)</span><textarea class="input" name="template" rows="4">${esc(settings?.tpl_reactivation || 'Fala, [nome]! Faz um tempinho que você não aparece por aqui. Que tal renovar o visual? A Barbearia DB está te esperando!')}</textarea></label></div>
    ${r.whatsapp_api ? `<label class="check"><input type="checkbox" name="api" ${r.in_send_window ? '' : 'disabled'}> Enviar automaticamente pela WhatsApp Business API ${r.in_send_window ? '' : '(fora do horário de envio configurado)'}</label>` : '<p style="font-size:12.5px;color:var(--metal)">A API do WhatsApp não está configurada: será gerada uma lista com links para enviar cada mensagem manualmente.</p>'}
    <p style="font-size:12px;color:var(--metal)">Somente clientes com consentimento e fora do período de carência recebem a mensagem. Cada contato é registrado para evitar disparos duplicados.</p>
    <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button><button class="btn btn-sm" data-go>Criar campanha</button></div>`, { wide: true });
  $('[data-go]', m.el).onclick = (e) => guard(async () => {
    const res = await api('/api/admin/campaigns', { method: 'POST', body: { name: $('[name=name]', m.el).value, template: $('[name=template]', m.el).value, inactive_days: r.days, client_ids: ids, send_via_api: !!$('[name=api]', m.el)?.checked } });
    m.close();
    const rm = modal(`<h3>Campanha criada</h3><p style="color:var(--metal)">${res.mode === 'api' ? 'Mensagens enviadas pela API:' : 'Toque em cada botão para abrir o WhatsApp com a mensagem pronta. O contato é registrado ao abrir.'}</p>
      <div class="list">${res.results.map((x) => `<div class="li"><div class="m"><b>${esc(x.name || 'Cliente #' + x.id)}</b><span>${x.skipped ? 'Ignorado: ' + esc(x.skipped) : x.error ? 'Falhou: ' + esc(x.error) : x.sent ? 'Enviado ✓' : ''}</span></div>
        ${x.wa_link ? `<a class="btn btn-wa btn-xs" target="_blank" rel="noopener" href="${esc(x.wa_link)}" data-camp='${esc(JSON.stringify({ client_id: x.id, kind: 'reativacao', campaign_id: res.campaign_id, body: x.message }))}'>Abrir WhatsApp</a>` : ''}</div>`).join('')}</div>
      <div class="modal-actions"><button class="btn btn-sm" data-close>Concluir</button></div>`, { wide: true, onClose: reload });
    rm.el.addEventListener('click', (ev) => { const a = ev.target.closest('[data-camp]'); if (a) { api('/api/admin/messages/manual', { method: 'POST', body: JSON.parse(a.dataset.camp) }).catch(() => {}); a.textContent = 'Aberto ✓'; a.classList.add('btn-ghost'); } });
  }, e.currentTarget);
}

// ======================= CATÁLOGO =======================
async function Catalog(main) {
  const st = { tab: 'servicos' };
  main.innerHTML = `<div class="page">${topbar('Serviços, profissionais e galeria', 'Tudo o que aparece no site é gerenciado aqui')}${S.me.has_demo_data ? '<div class="demo-banner"><span class="demo-flag">Demo</span> Serviços e profissionais marcados como demonstrativos deixam de ser demo assim que você os edita.</div>' : ''}
    <div class="tabs" id="cTabs">${[['servicos', 'Serviços & preços'], ['profissionais', 'Profissionais'], ['galeria', 'Galeria']].map(([k, l]) => `<button data-tab="${k}" aria-selected="${st.tab === k}">${l}</button>`).join('')}</div><div id="cBody"></div></div>`;
  $('#cTabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { st.tab = b.dataset.tab; $$('#cTabs button').forEach((x) => x.setAttribute('aria-selected', x === b)); load(); } };
  const body = $('#cBody');
  async function load() {
    [S.services, S.barbers] = await Promise.all([api('/api/admin/services'), api('/api/admin/barbers')]);
    if (st.tab === 'servicos') {
      body.innerHTML = `<div class="toolbar"><button class="btn btn-sm" data-newsvc>${I.plus.replace('<svg', '<svg width="14"')} Novo serviço</button></div>
        <div class="table-wrap"><table class="tbl responsive"><thead><tr><th></th><th>Serviço</th><th class="num">Preço</th><th>Duração</th><th>Status</th><th></th></tr></thead><tbody>
        ${S.services.map((s) => `<tr><td data-hide>${s.image ? `<img class="thumb" src="${esc(s.image)}" alt="">` : '<div class="thumb"></div>'}</td><td><b>${esc(s.name)}</b> ${s.is_demo ? '<span class="demo-flag">demo</span>' : ''}<div style="font-size:12px;color:var(--metal)">${esc(s.description)}</div></td>
          <td class="num"><b>${brl(s.price_cents)}</b></td><td data-hide>${s.duration_min} min</td><td data-hide>${s.active ? '<span class="badge st-concluido">Ativo</span>' : '<span class="badge st-cancelado">Inativo</span>'}</td>
          <td style="white-space:nowrap"><button class="btn btn-ghost btn-xs" data-editsvc="${s.id}">Editar</button> <button class="btn btn-ghost btn-xs" data-delsvc="${s.id}">Excluir</button></td></tr>`).join('')}</tbody></table></div>`;
    } else if (st.tab === 'profissionais') {
      body.innerHTML = `<div class="toolbar"><button class="btn btn-sm" data-newbarb>${I.plus.replace('<svg', '<svg width="14"')} Novo profissional</button></div>
        <div class="table-wrap"><table class="tbl responsive"><thead><tr><th></th><th>Nome</th><th>Bio</th><th>Status</th><th></th></tr></thead><tbody>
        ${S.barbers.map((b) => `<tr><td data-hide>${b.photo ? `<img class="thumb" style="border-radius:50%" src="${esc(b.photo)}" alt="">` : '<div class="thumb" style="border-radius:50%"></div>'}</td><td><b>${esc(b.name)}</b> ${b.is_demo ? '<span class="demo-flag">demo</span>' : ''}</td><td data-hide>${esc(b.bio)}</td>
          <td data-hide>${b.active ? '<span class="badge st-concluido">Ativo</span>' : '<span class="badge st-cancelado">Inativo</span>'}</td><td style="white-space:nowrap"><button class="btn btn-ghost btn-xs" data-editbarb="${b.id}">Editar</button> <button class="btn btn-ghost btn-xs" data-delbarb="${b.id}">Excluir</button></td></tr>`).join('')}</tbody></table></div>`;
    } else {
      const g = await api('/api/admin/gallery');
      body.innerHTML = `<form class="card panel toolbar" id="upForm" style="margin-bottom:16px"><input type="file" name="images" multiple accept="image/jpeg,image/png,image/webp" class="input grow" style="padding-top:9px">
        <select class="input" name="category">${Object.entries(CATS).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><input class="input" name="title" placeholder="Título (opcional)"><button class="btn btn-sm">Enviar fotos</button></form>
        <div class="gal-admin">${g.map((x) => `<figure><img src="${esc(x.image)}" alt="" loading="lazy"><figcaption><select class="input" data-gcat="${x.id}" style="height:30px;font-size:11px;padding:0 24px 0 8px;background-position:calc(100% - 12px) 13px,calc(100% - 8px) 13px">${Object.entries(CATS).map(([k, v]) => `<option value="${k}" ${k === x.category ? 'selected' : ''}>${v}</option>`).join('')}</select>
          <button class="btn btn-danger btn-xs" data-gdel="${x.id}" aria-label="Excluir">✕</button></figcaption></figure>`).join('')}</div>`;
      $('#upForm').onsubmit = (e) => { e.preventDefault(); const f = e.currentTarget; if (!f.images.files.length) return toast('Selecione as fotos', 'err');
        guard(async () => { await api('/api/admin/gallery', { method: 'POST', form: new FormData(f) }); toast('Fotos adicionadas', 'ok'); load(); }, $('button', f)); };
    }
  }
  body.addEventListener('change', async (e) => { const s = e.target.closest('[data-gcat]'); if (s) { await guard(() => api('/api/admin/gallery/' + s.dataset.gcat, { method: 'PUT', body: { category: s.value } })); toast('Categoria atualizada', 'ok'); } });
  body.addEventListener('click', async (e) => {
    const t = e.target;
    if (t.closest('[data-newsvc]')) svcForm({}, load);
    if (t.closest('[data-editsvc]')) svcForm(S.services.find((s) => s.id === Number(t.closest('[data-editsvc]').dataset.editsvc)), load);
    if (t.closest('[data-newbarb]')) barbForm({}, load);
    if (t.closest('[data-editbarb]')) barbForm(S.barbers.find((s) => s.id === Number(t.closest('[data-editbarb]').dataset.editbarb)), load);
    for (const [attr, url, label] of [['delsvc', 'services', 'serviço'], ['delbarb', 'barbers', 'profissional'], ['gdel', 'gallery', 'foto']]) {
      const b = t.closest(`[data-${attr}]`);
      if (b && await confirmDialog(`Excluir este(a) ${label}? Itens com histórico são apenas desativados.`, { danger: true, ok: 'Excluir' })) {
        const r = await guard(() => api(`/api/admin/${url}/${b.dataset[attr]}`, { method: 'DELETE' }));
        toast(r.archived ? 'Possui histórico: foi desativado' : 'Excluído', 'ok'); load();
      }
    }
  });
  await load();
}
function svcForm(s, reload) {
  const m = modal(`<h3>${s.id ? 'Editar serviço' : 'Novo serviço'}</h3><form class="form-grid" novalidate>
    <label class="field full"><span>Nome</span><input class="input" name="name" value="${esc(s.name || '')}"></label>
    <label class="field full"><span>Descrição</span><textarea class="input" name="description" rows="2">${esc(s.description || '')}</textarea></label>
    <label class="field"><span>Preço (R$)</span><input class="input" name="price" inputmode="decimal" value="${s.price_cents != null ? money(s.price_cents) : ''}"></label>
    <label class="field"><span>Duração (min)</span><input class="input" name="duration_min" type="number" min="5" max="480" step="5" value="${s.duration_min || 30}"></label>
    <label class="field"><span>Ordem de exibição</span><input class="input" name="sort" type="number" min="0" value="${s.sort || 0}"></label>
    <label class="field"><span>Foto (opcional)</span><input class="input" type="file" name="image" accept="image/jpeg,image/png,image/webp" style="padding-top:11px"></label>
    <label class="check full"><input type="checkbox" name="active_cb" ${s.active === 0 ? '' : 'checked'}> Visível no site e disponível para agendamento</label></form>
    <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button><button class="btn btn-sm" data-save>Salvar</button></div>`);
  const f = $('form', m.el);
  $('[data-save]', m.el).onclick = (e) => guard(async () => {
    const fd = new FormData(f); fd.set('active', f.active_cb.checked ? '1' : '0'); fd.delete('active_cb'); if (!f.image.files.length) fd.delete('image');
    await api('/api/admin/services' + (s.id ? '/' + s.id : ''), { method: s.id ? 'PUT' : 'POST', form: fd });
    toast('Serviço salvo', 'ok'); m.close(); reload();
  }, e.currentTarget);
}
function barbForm(b, reload) {
  const m = modal(`<h3>${b.id ? 'Editar profissional' : 'Novo profissional'}</h3><form class="form-grid" novalidate>
    <label class="field"><span>Nome</span><input class="input" name="name" value="${esc(b.name || '')}"></label>
    <label class="field"><span>Ordem</span><input class="input" name="sort" type="number" min="0" value="${b.sort || 0}"></label>
    <label class="field full"><span>Bio curta</span><input class="input" name="bio" maxlength="200" value="${esc(b.bio || '')}"></label>
    <label class="field full"><span>Foto (opcional)</span><input class="input" type="file" name="photo" accept="image/jpeg,image/png,image/webp" style="padding-top:11px"></label>
    <label class="check full"><input type="checkbox" name="active_cb" ${b.active === 0 ? '' : 'checked'}> Ativo (aparece no agendamento)</label></form>
    <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button><button class="btn btn-sm" data-save>Salvar</button></div>`);
  const f = $('form', m.el);
  $('[data-save]', m.el).onclick = (e) => guard(async () => {
    const fd = new FormData(f); fd.set('active', f.active_cb.checked ? '1' : '0'); fd.delete('active_cb'); if (!f.photo.files.length) fd.delete('photo');
    await api('/api/admin/barbers' + (b.id ? '/' + b.id : ''), { method: b.id ? 'PUT' : 'POST', form: fd });
    toast('Profissional salvo', 'ok'); m.close(); reload();
  }, e.currentTarget);
}

// ======================= CONFIGURAÇÕES =======================
async function Settings(main, [tab0]) {
  const st = { tab: tab0 || 'geral' };
  const TABS = [['geral', 'Barbearia'], ['horarios', 'Horários'], ['folgas', 'Feriados e folgas'], ['regras', 'Regras e notificações'], ['mensagens', 'Modelos de mensagem'], ['usuarios', 'Usuários e permissões'], ['demo', 'Dados demonstrativos']];
  main.innerHTML = `<div class="page">${topbar('Configurações')}<div class="tabs" id="sTabs">${TABS.map(([k, l]) => `<button data-tab="${k}" aria-selected="${st.tab === k}">${l}</button>`).join('')}</div><div id="sBody"></div></div>`;
  $('#sTabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) { st.tab = b.dataset.tab; $$('#sTabs button').forEach((x) => x.setAttribute('aria-selected', x === b)); load(); } };
  const body = $('#sBody');
  const save = async (btn, data) => { await guard(() => api('/api/admin/settings', { method: 'PUT', body: data }), btn); toast('Configurações salvas', 'ok'); };
  const saveBar = '<div class="modal-actions" style="justify-content:flex-start"><button class="btn btn-sm" data-save>Salvar alterações</button></div>';
  const fld = (name, label, val, attrs = '') => `<label class="field"><span>${label}</span><input class="input" name="${name}" value="${esc(val ?? '')}" ${attrs}></label>`;
  async function load() {
    const { settings: s, whatsapp_api } = await guard(() => api('/api/admin/settings'));
    if (st.tab === 'geral') {
      body.innerHTML = `<div class="card panel"><form class="form-grid" novalidate>${fld('shop_name', 'Nome da barbearia', s.shop_name)}${fld('tagline', 'Slogan', s.tagline)}${fld('address', 'Endereço', s.address)}${fld('instagram', 'Instagram (sem @)', s.instagram)}
        ${fld('phone', 'Telefone', phoneBR(s.phone))}${fld('whatsapp', 'WhatsApp', phoneBR(s.whatsapp))}</form>${saveBar}</div>
        <div class="card panel" style="margin-top:14px"><h3>Logotipo</h3><div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap"><img src="${esc(s.logo)}" alt="" style="width:72px;background:#000;padding:10px;border-radius:12px;border:1px solid var(--line)"><input type="file" id="logoFile" accept="image/*" class="input" style="max-width:320px;padding-top:11px"><button class="btn btn-ghost btn-sm" id="logoUp">Enviar logotipo</button></div></div>`;
      $('[data-save]', body).onclick = (e) => save(e.currentTarget, Object.fromEntries(new FormData($('form', body))));
      $('#logoUp').onclick = (e) => { const f = $('#logoFile').files[0]; if (!f) return toast('Escolha um arquivo', 'err'); const fd = new FormData(); fd.append('logo', f); guard(async () => { await api('/api/admin/settings/logo', { method: 'POST', form: fd }); toast('Logotipo atualizado', 'ok'); load(); }, e.currentTarget); };
    } else if (st.tab === 'horarios') {
      const W = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
      body.innerHTML = `<div class="card panel"><h3>Horário de funcionamento e intervalos</h3><div class="hours-table">
        <div class="row label" style="font-size:10px"><span>Dia</span><span>Aberto</span><span>Abre</span><span>Fecha</span><span>Intervalo início</span><span>Intervalo fim</span></div>
        ${[1, 2, 3, 4, 5, 6, 0].map((d) => { const h = s.hours[d] || { closed: true }; return `<div class="row" data-day="${d}"><b style="color:#fff">${W[d]}</b><label class="check"><input type="checkbox" data-k="open_cb" ${h.closed ? '' : 'checked'}></label>
          <input class="input" type="time" data-k="open" value="${h.open || '09:00'}"><input class="input" type="time" data-k="close" value="${h.close || '19:00'}"><input class="input" type="time" data-k="break_start" value="${h.break_start || ''}"><input class="input" type="time" data-k="break_end" value="${h.break_end || ''}"></div>`; }).join('')}</div>
        <div class="form-grid" style="margin-top:18px">${fld('slot_step_min', 'Intervalo da grade de horários (min)', s.slot_step_min, 'type="number" min="5"')}${fld('booking_window_days', 'Agendamento com até (dias de antecedência)', s.booking_window_days, 'type="number" min="1"')}
        ${fld('min_lead_min', 'Antecedência mínima para agendar (min)', s.min_lead_min, 'type="number" min="0"')}
        <label class="check" style="align-self:end"><input type="checkbox" name="auto_confirm" ${s.auto_confirm === '1' ? 'checked' : ''}> Confirmar automaticamente agendamentos online</label></div>
        <p style="font-size:12px;color:var(--metal)">A duração de cada serviço é definida em Serviços & galeria.</p>${saveBar}</div>`;
      $('[data-save]', body).onclick = (e) => {
        const hours = {};
        $$('[data-day]', body).forEach((r) => { const g = (k) => $(`[data-k=${k}]`, r); hours[r.dataset.day] = g('open_cb').checked ? { closed: false, open: g('open').value, close: g('close').value, break_start: g('break_start').value, break_end: g('break_end').value } : { closed: true }; });
        save(e.currentTarget, { hours, slot_step_min: $('[name=slot_step_min]', body).value, booking_window_days: $('[name=booking_window_days]', body).value, min_lead_min: $('[name=min_lead_min]', body).value, auto_confirm: $('[name=auto_confirm]', body).checked ? '1' : '0' });
      };
    } else if (st.tab === 'folgas') {
      const list = await api('/api/admin/holidays');
      body.innerHTML = `<div class="card panel"><h3>Adicionar feriado ou folga</h3><form class="toolbar" id="holForm"><input class="input" type="date" name="date" required><select class="input" name="barber_id"><option value="">Barbearia inteira</option>${S.barbers.map((b) => `<option value="${b.id}">Folga: ${esc(b.name)}</option>`).join('')}</select><input class="input grow" name="reason" placeholder="Motivo (ex.: Natal)"><button class="btn btn-sm">Adicionar</button></form>
        <div class="list">${list.map((h) => `<div class="li"><span class="t" style="width:90px">${dateBR(h.date)}</span><div class="m"><b>${esc(h.barber_name || 'Barbearia inteira')}</b><span>${esc(h.reason)}</span></div><button class="btn btn-ghost btn-xs" data-hdel="${h.id}">Remover</button></div>`).join('') || '<div class="empty-state">Nenhuma data bloqueada.</div>'}</div>
        <p style="font-size:12px;color:var(--metal)">Datas bloqueadas não aparecem no agendamento online. Agendamentos já existentes nessas datas não são cancelados automaticamente.</p></div>`;
      $('#holForm').onsubmit = (e) => { e.preventDefault(); guard(async () => { await api('/api/admin/holidays', { method: 'POST', body: Object.fromEntries(new FormData(e.target)) }); toast('Data bloqueada', 'ok'); load(); }); };
      body.onclick = async (e) => { const b = e.target.closest('[data-hdel]'); if (b) { await guard(() => api('/api/admin/holidays/' + b.dataset.hdel, { method: 'DELETE' })); load(); } };
    } else if (st.tab === 'regras') {
      body.innerHTML = `<div class="card panel"><form class="form-grid" novalidate>
        ${fld('late_tolerance_min', 'Tolerância de atraso (min) antes do alerta', s.late_tolerance_min, 'type="number" min="0"')}
        ${fld('client_change_min_hours', 'Cliente pode alterar/cancelar sozinho até (horas antes)', s.client_change_min_hours, 'type="number" min="0"')}
        ${fld('inactive_days', 'Considerar cliente inativo após (dias)', s.inactive_days, 'type="number" min="1"')}
        ${fld('reactivation_cooldown_days', 'Intervalo mínimo entre mensagens de reativação (dias)', s.reactivation_cooldown_days, 'type="number" min="1"')}
        ${fld('send_window_start', 'Envios automáticos a partir de', s.send_window_start, 'type="time"')}${fld('send_window_end', 'Envios automáticos até', s.send_window_end, 'type="time"')}</form>
        <div class="card panel" style="margin-top:16px;font-size:13px"><b style="color:#fff">WhatsApp Business API:</b> ${whatsapp_api ? '<span class="badge st-concluido">Conectada</span>' : '<span class="badge st-aguardando">Não configurada</span> Defina as variáveis de ambiente <code>WHATSAPP_TOKEN</code> e <code>WHATSAPP_PHONE_ID</code> no servidor (veja o README). Enquanto isso, o sistema usa notificações internas e links do WhatsApp com a mensagem pronta.'}</div>${saveBar}</div>`;
      $('[data-save]', body).onclick = (e) => save(e.currentTarget, Object.fromEntries(new FormData($('form', body))));
    } else if (st.tab === 'mensagens') {
      const ta = (n, l, v, help) => `<label class="field full"><span>${l}</span><textarea class="input" name="${n}" rows="3">${esc(v)}</textarea><small style="color:var(--metal)">${help}</small></label>`;
      body.innerHTML = `<div class="card panel"><form class="form-grid">
        ${ta('tpl_confirmation', 'Confirmação de agendamento', s.tpl_confirmation, 'Variáveis: [nome] [servico] [profissional] [data] [horario] [codigo]')}
        ${ta('tpl_late', 'Aviso de atraso', s.tpl_late, 'Variáveis: [nome] [horario] [servico] [profissional]')}
        ${ta('tpl_reactivation', 'Recuperação de clientes inativos', s.tpl_reactivation, 'Variáveis: [nome]')}</form>${saveBar}</div>`;
      $('[data-save]', body).onclick = (e) => save(e.currentTarget, Object.fromEntries(new FormData($('form', body))));
    } else if (st.tab === 'usuarios') {
      const users = await api('/api/admin/users');
      const R = { owner: 'Proprietário — acesso total', manager: 'Gerente — tudo exceto configurações e usuários', barber: 'Profissional — apenas a própria agenda, clientes e notificações' };
      body.innerHTML = `<div class="toolbar"><button class="btn btn-sm" id="newUser">${I.plus.replace('<svg', '<svg width="14"')} Novo usuário</button></div>
        <div class="table-wrap"><table class="tbl responsive"><thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Status</th><th></th></tr></thead><tbody>${users.map((u) => `<tr><td><b>${esc(u.name)}</b></td><td data-hide>${esc(u.email)}</td><td>${R[u.role].split(' — ')[0]}</td><td data-hide>${u.active ? 'Ativo' : 'Desativado'}</td><td><button class="btn btn-ghost btn-xs" data-uedit='${esc(JSON.stringify(u))}'>Editar</button></td></tr>`).join('')}</tbody></table></div>
        <div class="card panel" style="margin-top:14px;font-size:13px;color:var(--metal)">${Object.values(R).map((x) => `<div>• ${x}</div>`).join('')}<div style="margin-top:6px">Profissionais não têm acesso a dados financeiros (verificado também no servidor).</div></div>`;
      const userForm = (u = {}) => {
        const m = modal(`<h3>${u.id ? 'Editar usuário' : 'Novo usuário'}</h3><form class="form-grid" novalidate>${fld('name', 'Nome', u.name)}${u.id ? `<div class="field"><span>E-mail</span><div style="padding-top:12px">${esc(u.email)}</div></div>` : fld('email', 'E-mail', '', 'type="email"')}
          <label class="field"><span>Papel</span><select class="input" name="role">${Object.entries(R).map(([k, v]) => `<option value="${k}" ${u.role === k ? 'selected' : ''}>${v.split(' — ')[0]}</option>`).join('')}</select></label>
          <label class="field"><span>Profissional vinculado (para papel Profissional)</span><select class="input" name="barber_id"><option value="">—</option>${S.barbers.map((b) => `<option value="${b.id}" ${u.barber_id === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>
          ${fld('password', u.id ? 'Nova senha (deixe vazio para manter)' : 'Senha (mín. 8 caracteres)', '', 'type="password" autocomplete="new-password"')}
          ${u.id ? `<label class="check" style="align-self:end"><input type="checkbox" name="active" ${u.active ? 'checked' : ''}> Ativo</label>` : ''}</form>
          <div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button><button class="btn btn-sm" data-ok>Salvar</button></div>`);
        $('[data-ok]', m.el).onclick = (e) => guard(async () => {
          const f = $('form', m.el); const b = Object.fromEntries(new FormData(f)); if (u.id) b.active = f.active.checked;
          await api('/api/admin/users' + (u.id ? '/' + u.id : ''), { method: u.id ? 'PUT' : 'POST', body: b }); toast('Usuário salvo', 'ok'); m.close(); load();
        }, e.currentTarget);
      };
      $('#newUser').onclick = () => userForm();
      body.onclick = (e) => { const b = e.target.closest('[data-uedit]'); if (b) userForm(JSON.parse(b.dataset.uedit)); };
    } else {
      body.innerHTML = `<div class="card panel"><h3>Dados demonstrativos</h3>
        <p style="color:var(--metal)">O sistema foi entregue com clientes, agendamentos, pagamentos, despesas, serviços e profissionais <b>fictícios</b> (marcados como “demo”) para você explorar o painel. As fotos da galeria são trabalhos reais da barbearia e não são removidas.</p>
        <p style="color:var(--metal)">Ao remover: pagamentos, despesas, agendamentos e clientes demo são apagados; serviços e profissionais demo que você ainda não editou são excluídos. Antes, cadastre seus serviços e profissionais reais.</p>
        ${S.me.has_demo_data ? '<button class="btn btn-danger btn-sm" id="clearDemo">Remover dados demonstrativos</button>' : '<span class="badge st-concluido">Nenhum dado demonstrativo no sistema</span>'}</div>`;
      $('#clearDemo') && ($('#clearDemo').onclick = async (e) => {
        if (!(await confirmDialog('Remover todos os dados demonstrativos? Esta ação não pode ser desfeita.', { danger: true, ok: 'Remover' }))) return;
        await guard(() => api('/api/admin/demo/clear', { method: 'POST', body: {} }), e.target); toast('Dados demonstrativos removidos', 'ok');
        S.me = await api('/api/admin/me'); [S.services, S.barbers] = await Promise.all([api('/api/admin/services'), api('/api/admin/barbers')]); load();
      });
    }
    if (st.tab === 'geral' || st.tab === 'regras') $$('[name=phone],[name=whatsapp]', body).forEach(maskPhone);
  }
  await load();
}

pointerGlow();
boot();
