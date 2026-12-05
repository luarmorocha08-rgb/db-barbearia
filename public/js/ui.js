// Utilidades de interface compartilhadas (site e painel)
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const brl = (c) => (Number(c || 0) / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dateBR = (d) => (d ? d.slice(0, 10).split('-').reverse().join('/') : '');
export const fmtMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
export const phoneBR = (p) => {
  const d = String(p || '').replace(/^55/, '');
  return d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : p;
};
const WD = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const weekdayShort = (d) => WD[new Date(d + 'T12:00:00Z').getUTCDay()];
export const monthName = (m) => MONTHS[m];
export const longDate = (d) => { const x = new Date(d + 'T12:00:00Z'); return `${WD[x.getUTCDay()]}, ${x.getUTCDate()} de ${MONTHS[x.getUTCMonth()]}`; };
export const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
export const todaySP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
export const nowMinSP = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date()).split(':').map(Number); return h * 60 + m; };

export const STATUS = {
  aguardando: 'Aguardando confirmação', confirmado: 'Confirmado', chegou: 'Cliente chegou', em_atendimento: 'Em atendimento',
  concluido: 'Concluído', cancelado: 'Cancelado', nao_compareceu: 'Não compareceu',
};
export const statusBadge = (s) => `<span class="badge st-${s}">${STATUS[s] || s}</span>`;

export async function api(url, { method = 'GET', body, form } = {}) {
  const opts = { method, headers: {}, credentials: 'same-origin' };
  if (form) opts.body = form;
  else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  let res;
  try { res = await fetch(url, opts); } catch { throw new Error('Sem conexão. Verifique sua internet.'); }
  const ct = res.headers.get('content-type') || '';
  const data = ct.includes('json') ? await res.json() : await res.text();
  if (!res.ok) {
    const msg = data?.error || (res.status === 504 ? 'O servidor demorou para responder. Tente novamente em instantes.' : `Erro inesperado (HTTP ${res.status})`);
    const e = new Error(msg); e.status = res.status; throw e;
  }
  return data;
}

let toastWrap;
export function toast(msg, type = '') {
  if (!toastWrap) { toastWrap = document.createElement('div'); toastWrap.className = 'toasts'; toastWrap.setAttribute('role', 'status'); toastWrap.setAttribute('aria-live', 'polite'); document.body.append(toastWrap); }
  const t = document.createElement('div');
  t.className = `toast ${type}`; t.textContent = msg;
  toastWrap.append(t);
  setTimeout(() => { t.style.transition = 'opacity .4s, transform .4s'; t.style.opacity = '0'; t.style.transform = 'translateY(8px)'; setTimeout(() => t.remove(), 400); }, 3800);
}

// Modal acessível: retorna { el, close }
export function modal(html, { wide = false, onClose } = {}) {
  const prev = document.activeElement;
  const bd = document.createElement('div');
  bd.className = 'modal-backdrop';
  bd.innerHTML = `<div class="modal ${wide ? 'wide' : ''}" role="dialog" aria-modal="true"><button class="modal-x" aria-label="Fechar" data-close>✕</button>${html}</div>`;
  document.body.append(bd);
  document.body.style.overflow = 'hidden';
  requestAnimationFrame(() => bd.classList.add('open'));
  const close = () => {
    bd.classList.remove('open');
    document.removeEventListener('keydown', onKey);
    setTimeout(() => { bd.remove(); if (!document.querySelector('.modal-backdrop')) document.body.style.overflow = ''; prev?.focus?.(); }, 300);
    onClose?.();
  };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  bd.addEventListener('mousedown', (e) => { if (e.target === bd) close(); });
  bd.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) close(); });
  setTimeout(() => bd.querySelector('input, select, textarea, button:not(.modal-x)')?.focus(), 60);
  return { el: bd.querySelector('.modal'), close };
}

export function confirmDialog(text, { ok = 'Confirmar', danger = false } = {}) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal(`<h3>Confirmar</h3><p>${esc(text)}</p><div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Voltar</button><button class="btn btn-sm ${danger ? 'btn-danger' : ''}" data-ok>${esc(ok)}</button></div>`,
      { onClose: () => { if (!done) resolve(false); } });
    m.el.querySelector('[data-ok]').onclick = () => { done = true; resolve(true); m.close(); };
  });
}

// Estado de carregamento em botões
export async function busy(btn, fn) {
  if (!btn) return fn();
  const html = btn.innerHTML; btn.disabled = true; btn.innerHTML = `<span class="spin"></span>${html}`;
  try { return await fn(); } finally { btn.disabled = false; btn.innerHTML = html; }
}

// Números animados
export function countUp(el, to, { format = (v) => Math.round(v).toLocaleString('pt-BR'), duration = 1100 } = {}) {
  if (reduceMotion()) { el.textContent = format(to); return; }
  const from = 0, t0 = performance.now();
  const step = (t) => {
    const p = Math.min(1, (t - t0) / duration);
    const e = 1 - Math.pow(1 - p, 4);
    el.textContent = format(from + (to - from) * e);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Brilho que segue o mouse nos botões
export function pointerGlow(root = document) {
  root.addEventListener('pointermove', (e) => {
    const b = e.target.closest?.('.btn');
    if (!b) return;
    const r = b.getBoundingClientRect();
    b.style.setProperty('--mx', `${e.clientX - r.left}px`);
    b.style.setProperty('--my', `${e.clientY - r.top}px`);
  });
}

export const maskPhone = (input) => input.addEventListener('input', () => {
  const d = input.value.replace(/\D/g, '').slice(0, 11);
  input.value = d.length > 6 ? `(${d.slice(0, 2)}) ${d.slice(2, d.length - 4)}-${d.slice(-4)}` : d.length > 2 ? `(${d.slice(0, 2)}) ${d.slice(2)}` : d;
});
