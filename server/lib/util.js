const crypto = require('node:crypto');

const TZ = 'America/Sao_Paulo';

// Data/hora atual no fuso de Brasília
function nowSP() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date());
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  const min = Number(p.hour) * 60 + Number(p.minute);
  return { date, min, stamp: `${date} ${p.hour}:${p.minute}` };
}

const toMin = (hhmm) => {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};
const fmtMin = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

function addDays(date, n) {
  const d = new Date(date + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const weekday = (date) => new Date(date + 'T12:00:00Z').getUTCDay();
const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000);
const fmtDateBR = (d) => d ? d.split('-').reverse().join('/') : '';
const brl = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

// ---------- validação ----------
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg) => new HttpError(400, msg);

const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(new Date(s + 'T12:00:00Z'));

function str(v, { field, min = 0, max = 500, required = false } = {}) {
  if (v === undefined || v === null) v = '';
  if (typeof v !== 'string' && typeof v !== 'number') throw bad(`${field}: valor inválido`);
  v = String(v).trim();
  if (required && !v) throw bad(`${field} é obrigatório`);
  if (v.length < min) throw bad(`${field}: mínimo de ${min} caracteres`);
  if (v.length > max) throw bad(`${field}: máximo de ${max} caracteres`);
  return v;
}
function int(v, { field, min = -Infinity, max = Infinity, required = true } = {}) {
  if ((v === undefined || v === null || v === '') && !required) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${field}: número inválido`);
  return n;
}
// Aceita "50", "50,00", "1.250,90", 50.5 -> centavos
function money(v, field = 'Valor') {
  if (typeof v === 'number') { if (!(v >= 0)) throw bad(`${field} inválido`); return Math.round(v * 100); }
  const s = String(v ?? '').trim().replace(/[R$\s]/g, '');
  if (!s) throw bad(`${field} é obrigatório`);
  const norm = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(norm);
  if (!isFinite(n) || n < 0 || n > 1e7) throw bad(`${field} inválido`);
  return Math.round(n * 100);
}
// Normaliza telefone brasileiro para dígitos com DDI 55
function phone(v) {
  let d = String(v ?? '').replace(/\D/g, '');
  if (d.startsWith('0')) d = d.replace(/^0+/, '');
  if (d.length === 10 || d.length === 11) d = '55' + d;
  if (!/^55\d{10,11}$/.test(d)) throw bad('Telefone inválido. Use DDD + número, ex.: (13) 98136-8024');
  return d;
}
const oneOf = (v, list, field) => { if (!list.includes(v)) throw bad(`${field} inválido`); return v; };

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
function code() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (const b of crypto.randomBytes(6)) s += alphabet[b % alphabet.length];
  return 'DB-' + s;
}

function fillTemplate(tpl, vars) {
  return String(tpl).replace(/\[(\w+)\]/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
}

module.exports = {
  TZ, nowSP, toMin, fmtMin, addDays, weekday, daysBetween, fmtDateBR, brl,
  HttpError, bad, isDate, str, int, money, phone, oneOf, sha256, code, fillTemplate,
};
