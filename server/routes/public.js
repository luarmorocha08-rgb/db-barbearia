// API pública (clientes). Nunca expõe dados financeiros ou de outros clientes.
const express = require('express');
const { db, getSettings, tx } = require('../db');
const U = require('../lib/util');
const { rateLimit } = require('../lib/auth');
const { slotsForBarber, assertSlotFree, nextDaysOpen } = require('../lib/availability');
const { onNewBooking, notify, apptFull } = require('../lib/notify');

const r = express.Router();

r.get('/info', async (req, res) => {
  const s = await getSettings();
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    shop: { name: s.shop_name, tagline: s.tagline, address: s.address, phone: s.phone, whatsapp: s.whatsapp,
      instagram: s.instagram, logo: s.logo, hours: s.hours, booking_window_days: Number(s.booking_window_days),
      client_change_min_hours: Number(s.client_change_min_hours) },
    services: await db.all('SELECT id, name, description, price_cents, duration_min, image, is_demo FROM services WHERE active = 1 ORDER BY sort, id'),
    barbers: await db.all('SELECT id, name, bio, photo, is_demo FROM barbers WHERE active = 1 ORDER BY sort, id'),
    gallery: await db.all('SELECT id, image, category, title FROM gallery WHERE active = 1 ORDER BY sort, id DESC'),
  });
});

async function getService(id, q = db) {
  const s = await q.get('SELECT * FROM services WHERE id = ? AND active = 1', [U.int(id, { field: 'Serviço' })]);
  if (!s) throw U.bad('Serviço não encontrado');
  return s;
}
async function barberIds(barberParam, q = db) {
  if (!barberParam || barberParam === 'any') return (await q.all('SELECT id FROM barbers WHERE active = 1 ORDER BY sort, id')).map((b) => b.id);
  const b = await q.get('SELECT id FROM barbers WHERE id = ? AND active = 1', [U.int(barberParam, { field: 'Profissional' })]);
  if (!b) throw U.bad('Profissional não encontrado');
  return [b.id];
}

r.get('/days', async (req, res) => {
  const s = await getSettings();
  res.json(await nextDaysOpen(s, Number(s.booking_window_days) || 30));
});

async function slotMap(duration, ids, date, excludeId) {
  const map = new Map();
  const settings = await getSettings();
  for (const id of ids) {
    for (const t of await slotsForBarber({ barberId: id, date, duration, excludeId, settings })) {
      if (!map.has(t)) map.set(t, []);
      map.get(t).push(id);
    }
  }
  return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([t, b]) => ({ time: U.fmtMin(t), barbers: b }));
}

r.get('/slots', async (req, res) => {
  const { date } = req.query;
  if (!U.isDate(date)) throw U.bad('Data inválida');
  const service = await getService(req.query.service_id);
  res.json(await slotMap(service.duration_min, await barberIds(req.query.barber_id), date));
});

r.post('/book', rateLimit('book', 15, 3600_000), async (req, res) => {
  const b = req.body || {};
  const name = U.str(b.name, { field: 'Nome', min: 2, max: 80, required: true });
  const phone = U.phone(b.phone);
  if (!U.isDate(b.date)) throw U.bad('Data inválida');
  const start = U.toMin(b.time);
  if (start == null) throw U.bad('Horário inválido');
  const optIn = b.opt_in ? 1 : 0;
  const notes = U.str(b.notes, { field: 'Observação', max: 300 });
  const settings = await getSettings();

  const id = await tx(async (q) => {
    const service = await getService(b.service_id, q);
    const candidates = await barberIds(b.barber_id, q);
    let barberId = null;
    for (const cid of candidates) {
      try { await assertSlotFree({ barberId: cid, date: b.date, start, duration: service.duration_min, q }); barberId = cid; break; }
      catch (e) { if (candidates.length === 1 || e.status !== 409) throw e; }
    }
    if (!barberId) throw Object.assign(U.bad('Este horário acabou de ficar indisponível. Escolha outro.'), { status: 409 });

    let client = await q.get('SELECT * FROM clients WHERE phone = ?', [phone]);
    if (!client) {
      client = { id: await q.insert('INSERT INTO clients (name, phone, marketing_opt_in, opt_in_at) VALUES (?,?,?,?)', [name, phone, optIn, optIn ? U.nowSP().stamp : null]) };
    } else if (optIn && !client.marketing_opt_in) {
      await q.run('UPDATE clients SET marketing_opt_in = 1, opt_in_at = ? WHERE id = ?', [U.nowSP().stamp, client.id]);
    }
    const status = settings.auto_confirm === '1' ? 'confirmado' : 'aguardando';
    return q.insert(`INSERT INTO appointments (code, client_id, barber_id, service_id, date, start_min, end_min, price_cents, status, source, notes)
      VALUES (?,?,?,?,?,?,?,?,?,'online',?)`, [U.code(), client.id, barberId, service.id, b.date, start, start + service.duration_min, service.price_cents, status, notes]);
  });

  const n = await onNewBooking(id);
  res.status(201).json({ booking: await publicView(await apptFull(id)), confirmation: n });
});

async function publicView(a) {
  const settings = await getSettings();
  const now = U.nowSP();
  const minutesUntil = U.daysBetween(now.date, a.date) * 1440 + a.start_min - now.min;
  const canChange = ['aguardando', 'confirmado'].includes(a.status) && minutesUntil >= Number(settings.client_change_min_hours) * 60;
  return {
    code: a.code, name: a.client_name, service: a.service_name, service_id: a.service_id, barber: a.barber_name, barber_id: a.barber_id,
    date: a.date, time: U.fmtMin(a.start_min), end: U.fmtMin(a.end_min), price_cents: a.price_cents, status: a.status,
    client_request: a.client_request, can_change_directly: canChange,
    can_request: ['aguardando', 'confirmado'].includes(a.status) && minutesUntil > 0,
  };
}

async function findBooking(body) {
  const code = U.str(body.code, { field: 'Código', max: 20, required: true }).toUpperCase();
  const phone = U.phone(body.phone);
  const a = await db.get('SELECT a.id FROM appointments a JOIN clients c ON c.id = a.client_id WHERE a.code = ? AND c.phone = ?', [code, phone]);
  if (!a) throw new U.HttpError(404, 'Agendamento não encontrado. Confira o código e o telefone.');
  return apptFull(a.id);
}

r.post('/booking/lookup', rateLimit('lookup', 30, 3600_000), async (req, res) => {
  res.json(await publicView(await findBooking(req.body || {})));
});

r.post('/booking/cancel', rateLimit('cancel', 10, 3600_000), async (req, res) => {
  const a = await findBooking(req.body || {});
  const v = await publicView(a);
  const note = U.str(req.body.note, { field: 'Motivo', max: 300 });
  if (v.can_change_directly) {
    await db.run("UPDATE appointments SET status = 'cancelado', client_request = NULL, updated_at = ? WHERE id = ?", [U.nowSP().stamp, a.id]);
    await notify({ type: 'solicitacao', title: `Cancelado pelo cliente: ${a.client_name}`, body: `${a.service_name} • ${U.fmtDateBR(a.date)} ${U.fmtMin(a.start_min)}${note ? ' — ' + note : ''}`, appointmentId: a.id, clientId: a.client_id, dedupeKey: `cancel:${a.id}` });
    return res.json({ result: 'cancelado', booking: await publicView(await apptFull(a.id)) });
  }
  if (!v.can_request) throw U.bad('Este agendamento não pode mais ser alterado.');
  await db.run("UPDATE appointments SET client_request = 'cancelar', request_note = ? WHERE id = ?", [note, a.id]);
  await notify({ type: 'solicitacao', title: `Pedido de cancelamento: ${a.client_name}`, body: `Dentro do prazo mínimo. ${U.fmtDateBR(a.date)} ${U.fmtMin(a.start_min)}${note ? ' — ' + note : ''}`, appointmentId: a.id, clientId: a.client_id, dedupeKey: `reqcancel:${a.id}:${Date.now()}` });
  res.json({ result: 'solicitado', booking: await publicView(await apptFull(a.id)) });
});

r.post('/booking/reschedule', rateLimit('resch', 10, 3600_000), async (req, res) => {
  const b = req.body || {};
  const a = await findBooking(b);
  const v = await publicView(a);
  if (!U.isDate(b.date)) throw U.bad('Data inválida');
  const start = U.toMin(b.time);
  if (start == null) throw U.bad('Horário inválido');
  const duration = a.end_min - a.start_min;
  if (v.can_change_directly) {
    await tx(async (q) => {
      await assertSlotFree({ barberId: a.barber_id, date: b.date, start, duration, excludeId: a.id, q });
      await q.run('UPDATE appointments SET date = ?, start_min = ?, end_min = ?, client_request = NULL, updated_at = ? WHERE id = ?',
        [b.date, start, start + duration, U.nowSP().stamp, a.id]);
    });
    await notify({ type: 'solicitacao', title: `Reagendado pelo cliente: ${a.client_name}`, body: `De ${U.fmtDateBR(a.date)} ${U.fmtMin(a.start_min)} para ${U.fmtDateBR(b.date)} ${b.time}`, appointmentId: a.id, clientId: a.client_id, dedupeKey: `resch:${a.id}:${b.date}:${start}` });
    return res.json({ result: 'reagendado', booking: await publicView(await apptFull(a.id)) });
  }
  if (!v.can_request) throw U.bad('Este agendamento não pode mais ser alterado.');
  await db.run("UPDATE appointments SET client_request = 'reagendar', request_date = ?, request_start_min = ? WHERE id = ?", [b.date, start, a.id]);
  await notify({ type: 'solicitacao', title: `Pedido de reagendamento: ${a.client_name}`, body: `Deseja ${U.fmtDateBR(b.date)} às ${b.time}`, appointmentId: a.id, clientId: a.client_id, dedupeKey: `reqresch:${a.id}:${b.date}:${start}` });
  res.json({ result: 'solicitado', booking: await publicView(await apptFull(a.id)) });
});

r.post('/booking/slots', rateLimit('bslots', 60, 3600_000), async (req, res) => {
  const a = await findBooking(req.body || {});
  if (!U.isDate(req.body.date)) throw U.bad('Data inválida');
  res.json(await slotMap(a.end_min - a.start_min, [a.barber_id], req.body.date, a.id));
});

module.exports = r;
