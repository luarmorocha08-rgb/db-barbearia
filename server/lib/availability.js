// Cálculo de horários livres e prevenção de conflitos.
const { db, getSettings } = require('../db');
const { nowSP, toMin, weekday, addDays, daysBetween, bad } = require('./util');

const BLOCKING = "status NOT IN ('cancelado','nao_compareceu')";
const overlaps = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;

async function dayWindow(settings, date, barberId, q = db) {
  const h = settings.hours[weekday(date)];
  if (!h || h.closed) return null;
  const hol = await q.get('SELECT 1 x FROM holidays WHERE date = ? AND (barber_id IS NULL OR barber_id = ?)', [date, barberId ?? -1]);
  if (hol) return null;
  const open = toMin(h.open), close = toMin(h.close);
  if (open == null || close == null || close <= open) return null;
  const bs = toMin(h.break_start), be = toMin(h.break_end);
  return { open, close, breakStart: bs != null && be != null && be > bs ? bs : null, breakEnd: be };
}

const busyFor = (barberId, date, excludeId, q = db) => q.all(`SELECT start_min, end_min FROM appointments
  WHERE barber_id = ? AND date = ? AND ${BLOCKING} AND id != ?`, [barberId, date, excludeId ?? -1]);

// Horários de início (em minutos) livres para um profissional
async function slotsForBarber({ barberId, date, duration, excludeId = null, settings, ignoreLead = false, q = db }) {
  settings = settings || (await getSettings(q));
  const w = await dayWindow(settings, date, barberId, q);
  if (!w) return [];
  const step = Number(settings.slot_step_min) || 30;
  const now = nowSP();
  const lead = ignoreLead ? 0 : Number(settings.min_lead_min) || 0;
  const busy = await busyFor(barberId, date, excludeId, q);
  const out = [];
  for (let t = w.open; t + duration <= w.close; t += step) {
    if (date === now.date && t < now.min + lead) continue;
    if (w.breakStart != null && overlaps(t, t + duration, w.breakStart, w.breakEnd)) continue;
    if (busy.some((b) => overlaps(t, t + duration, b.start_min, b.end_min))) continue;
    out.push(t);
  }
  return out;
}

function assertBookableDate(date, settings, { admin = false } = {}) {
  const diff = daysBetween(nowSP().date, date);
  if (!admin && diff < 0) throw bad('Data no passado');
  if (!admin && diff > Number(settings.booking_window_days || 30)) throw bad('Data fora do período de agendamento');
}

// Verificação final DENTRO da transação (q = cliente da transação).
// O lock consultivo serializa reservas do mesmo profissional/dia entre instâncias.
async function assertSlotFree({ barberId, date, start, duration, excludeId = null, admin = false, q }) {
  await q.get('SELECT pg_advisory_xact_lock(hashtext(?)) x', [`appt:${barberId}:${date}`]);
  const settings = await getSettings(q);
  assertBookableDate(date, settings, { admin });
  if (!admin) {
    const ok = (await slotsForBarber({ barberId, date, duration, excludeId, settings, q })).includes(start);
    if (!ok) throw Object.assign(bad('Este horário acabou de ficar indisponível. Escolha outro.'), { status: 409 });
    return;
  }
  // Administrador pode encaixar fora da grade, mas nunca sobrepor outro atendimento
  if (!(await dayWindow(settings, date, barberId, q))) throw bad('A barbearia/profissional não atende nesta data (fechado, feriado ou folga).');
  const busy = await busyFor(barberId, date, excludeId, q);
  if (busy.some((b) => overlaps(start, start + duration, b.start_min, b.end_min))) {
    throw Object.assign(bad('Conflito: o profissional já tem atendimento neste horário.'), { status: 409 });
  }
}

async function nextDaysOpen(settings, days) {
  const now = nowSP();
  const holidays = new Set((await db.all('SELECT date FROM holidays WHERE barber_id IS NULL AND date >= ?', [now.date])).map((h) => h.date));
  const out = [];
  for (let i = 0; i <= days; i++) {
    const d = addDays(now.date, i);
    const h = settings.hours[weekday(d)];
    let open = !!h && !h.closed && !holidays.has(d) && toMin(h.close) > toMin(h.open);
    if (open && i === 0 && now.min + (Number(settings.min_lead_min) || 0) >= toMin(h.close)) open = false;
    out.push({ date: d, open });
  }
  return out;
}

module.exports = { slotsForBarber, assertSlotFree, dayWindow, nextDaysOpen, BLOCKING };
