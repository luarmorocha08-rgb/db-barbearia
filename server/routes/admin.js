// API administrativa — toda rota exige sessão; permissões checadas por papel no backend.
const express = require('express');
const { db, getSettings, tx, DEFAULT_SETTINGS } = require('../db');
const U = require('../lib/util');
const A = require('../lib/auth');
const ST = require('../lib/storage');
const { slotsForBarber, assertSlotFree } = require('../lib/availability');
const N = require('../lib/notify');
const reports = require('../lib/reports');

const r = express.Router();
const now = () => U.nowSP().stamp;

// ---------------- autenticação ----------------
r.post('/login', A.rateLimit('login', 10, 15 * 60_000), async (req, res) => {
  const email = U.str(req.body?.email, { field: 'E-mail', max: 120, required: true }).toLowerCase();
  const pw = String(req.body?.password || '');
  const u = await db.get('SELECT * FROM users WHERE lower(email) = ? AND active = 1', [email]);
  if (!u || !A.verifyPassword(pw, u.password_hash)) throw new U.HttpError(401, 'E-mail ou senha incorretos.');
  A.setCookie(res, await A.createSession(u.id));
  res.json({ ok: true });
});
r.post('/logout', async (req, res) => { await A.logout(req, res); res.json({ ok: true }); });

r.use(A.requireAuth);
r.use((req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
const P = A.requirePerm;

r.get('/me', async (req, res) => {
  const { n } = await db.get('SELECT ((SELECT COUNT(*) FROM services WHERE is_demo=1)+(SELECT COUNT(*) FROM clients WHERE is_demo=1)+(SELECT COUNT(*) FROM barbers WHERE is_demo=1))::int n');
  res.json({ user: req.user, has_demo_data: n > 0, whatsapp_api: N.waEnabled(), shop_name: (await getSettings()).shop_name });
});

const scopeBarber = (req) => (req.user.perms.includes('agenda_all') ? null : req.user.barber_id ?? -1);

function period(q) {
  const today = U.nowSP().date;
  const p = q.period || '30d';
  let from, to = today;
  if (p === 'today') from = today;
  else if (p === '7d') from = U.addDays(today, -6);
  else if (p === '30d') from = U.addDays(today, -29);
  else if (p === 'month') from = today.slice(0, 8) + '01';
  else if (p === 'last_month') { const first = today.slice(0, 8) + '01'; to = U.addDays(first, -1); from = to.slice(0, 8) + '01'; }
  else if (p === 'custom') {
    if (!U.isDate(q.from) || !U.isDate(q.to) || q.from > q.to) throw U.bad('Período personalizado inválido');
    from = q.from; to = q.to;
  } else throw U.bad('Período inválido');
  return { from, to };
}

r.get('/dashboard', P('dashboard'), async (req, res) => {
  const { from, to } = period(req.query);
  res.json(await reports.dashboard(from, to));
});

// ---------------- agenda ----------------
const APPT_SELECT = `SELECT a.*, c.name client_name, c.phone client_phone, s.name service_name, b.name barber_name,
  (SELECT COALESCE(SUM(amount_cents),0)::int FROM payments p WHERE p.appointment_id = a.id) paid_cents
  FROM appointments a JOIN clients c ON c.id = a.client_id JOIN services s ON s.id = a.service_id JOIN barbers b ON b.id = a.barber_id`;
const apptById = (id, q = db) => q.get(`${APPT_SELECT} WHERE a.id = ?`, [id]);

r.get('/appointments', P('agenda'), async (req, res) => {
  const q = req.query;
  const where = [], args = [];
  if (U.isDate(q.from)) { where.push('a.date >= ?'); args.push(q.from); }
  if (U.isDate(q.to)) { where.push('a.date <= ?'); args.push(q.to); }
  const scoped = scopeBarber(req);
  if (scoped != null) { where.push('a.barber_id = ?'); args.push(scoped); }
  else if (q.barber_id) { where.push('a.barber_id = ?'); args.push(Number(q.barber_id)); }
  if (q.service_id) { where.push('a.service_id = ?'); args.push(Number(q.service_id)); }
  if (q.status) { where.push('a.status = ?'); args.push(String(q.status)); }
  if (q.requests === '1') where.push('a.client_request IS NOT NULL');
  if (q.client_id) { where.push('a.client_id = ?'); args.push(Number(q.client_id)); }
  res.json(await db.all(`${APPT_SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.date, a.start_min LIMIT 2000`, args));
});

async function getApptScoped(req, q = db) {
  const a = await q.get('SELECT * FROM appointments WHERE id = ?', [U.int(req.params.id, { field: 'ID' })]);
  if (!a) throw new U.HttpError(404, 'Agendamento não encontrado');
  const scoped = scopeBarber(req);
  if (scoped != null && a.barber_id !== scoped) throw new U.HttpError(403, 'Sem acesso a este agendamento.');
  return a;
}

r.get('/appointments/:id', P('agenda'), async (req, res) => {
  const a = await getApptScoped(req);
  res.json(await apptById(a.id));
});

r.get('/slots', P('agenda'), async (req, res) => {
  const { date } = req.query;
  if (!U.isDate(date)) throw U.bad('Data inválida');
  const service = await db.get('SELECT * FROM services WHERE id = ?', [Number(req.query.service_id) || 0]);
  if (!service) throw U.bad('Serviço inválido');
  const slots = await slotsForBarber({ barberId: Number(req.query.barber_id) || 0, date, duration: service.duration_min,
    excludeId: req.query.exclude ? Number(req.query.exclude) : null, ignoreLead: true });
  res.json(slots.map(U.fmtMin));
});

async function upsertClient({ client_id, name, phone }, q) {
  if (client_id) {
    const c = await q.get('SELECT id FROM clients WHERE id = ?', [Number(client_id)]);
    if (!c) throw U.bad('Cliente não encontrado');
    return c.id;
  }
  const ph = U.phone(phone);
  const nm = U.str(name, { field: 'Nome', min: 2, max: 80, required: true });
  const c = await q.get('SELECT id FROM clients WHERE phone = ?', [ph]);
  if (c) return c.id;
  return q.insert('INSERT INTO clients (name, phone) VALUES (?, ?)', [nm, ph]);
}

async function readApptInput(b, req, q) {
  const service = await q.get('SELECT * FROM services WHERE id = ?', [Number(b.service_id) || 0]);
  if (!service) throw U.bad('Serviço inválido');
  const barberId = U.int(b.barber_id, { field: 'Profissional' });
  const scoped = scopeBarber(req);
  if (scoped != null && barberId !== scoped) throw new U.HttpError(403, 'Você só pode gerenciar a sua própria agenda.');
  if (!(await q.get('SELECT 1 x FROM barbers WHERE id = ?', [barberId]))) throw U.bad('Profissional inválido');
  if (!U.isDate(b.date)) throw U.bad('Data inválida');
  const start = U.toMin(b.time);
  if (start == null) throw U.bad('Horário inválido');
  const duration = b.duration_min ? U.int(b.duration_min, { field: 'Duração', min: 5, max: 480 }) : service.duration_min;
  const price = b.price !== undefined && b.price !== '' ? U.money(b.price, 'Valor') : service.price_cents;
  return { service, barberId, date: b.date, start, duration, price, notes: U.str(b.notes, { field: 'Observação', max: 300 }) };
}

r.post('/appointments', P('agenda'), async (req, res) => {
  const b = req.body || {};
  const id = await tx(async (q) => {
    const i = await readApptInput(b, req, q);
    const clientId = await upsertClient(b, q);
    await assertSlotFree({ barberId: i.barberId, date: i.date, start: i.start, duration: i.duration, admin: true, q });
    const status = b.status ? U.oneOf(b.status, ['aguardando', 'confirmado'], 'Status') : 'confirmado';
    return q.insert(`INSERT INTO appointments (code, client_id, barber_id, service_id, date, start_min, end_min, price_cents, status, source, notes)
      VALUES (?,?,?,?,?,?,?,?,?,'admin',?)`, [U.code(), clientId, i.barberId, i.service.id, i.date, i.start, i.start + i.duration, i.price, status, i.notes]);
  });
  res.status(201).json(await apptById(id));
});

r.put('/appointments/:id', P('agenda'), async (req, res) => {
  const a = await getApptScoped(req);
  await tx(async (q) => {
    const i = await readApptInput(req.body || {}, req, q);
    await assertSlotFree({ barberId: i.barberId, date: i.date, start: i.start, duration: i.duration, excludeId: a.id, admin: true, q });
    await q.run(`UPDATE appointments SET barber_id=?, service_id=?, date=?, start_min=?, end_min=?, price_cents=?, notes=?, client_request=NULL, updated_at=? WHERE id=?`,
      [i.barberId, i.service.id, i.date, i.start, i.start + i.duration, i.price, i.notes, now(), a.id]);
  });
  res.json(await apptById(a.id));
});

const STATUSES = ['aguardando', 'confirmado', 'chegou', 'em_atendimento', 'concluido', 'cancelado', 'nao_compareceu'];
const INACTIVE = ['cancelado', 'nao_compareceu'];
r.patch('/appointments/:id/status', P('agenda'), async (req, res) => {
  const a = await getApptScoped(req);
  const status = U.oneOf(req.body?.status, STATUSES, 'Status');
  const pay = req.body?.payment;
  await tx(async (q) => {
    // reativar um agendamento cancelado exige horário livre
    if (!INACTIVE.includes(status) && INACTIVE.includes(a.status)) {
      await assertSlotFree({ barberId: a.barber_id, date: a.date, start: a.start_min, duration: a.end_min - a.start_min, excludeId: a.id, admin: true, q });
    }
    const arrived = ['chegou', 'em_atendimento', 'concluido'].includes(status) ? (a.arrived_at || now())
      : ['confirmado', 'aguardando'].includes(status) ? null : a.arrived_at;
    const clearReq = ['cancelado', 'concluido', 'nao_compareceu'].includes(status);
    await q.run(`UPDATE appointments SET status=?, arrived_at=?, client_request = ${clearReq ? 'NULL' : 'client_request'}, updated_at=? WHERE id=?`,
      [status, arrived, now(), a.id]);
    if (status === 'concluido' && pay) {
      const amount = U.money(pay.amount, 'Valor recebido');
      if (amount <= 0) throw U.bad('Valor recebido deve ser maior que zero');
      await q.run(`INSERT INTO payments (appointment_id, client_id, barber_id, service_id, description, amount_cents, method, paid_at, created_by)
        VALUES (?,?,?,?,?,?,?,?,?)`, [a.id, a.client_id, a.barber_id, a.service_id, 'Atendimento ' + a.code, amount,
        U.oneOf(pay.method, ['dinheiro', 'pix', 'debito', 'credito', 'outro'], 'Forma de pagamento'), now(), req.user.id]);
    }
  });
  if (['chegou', 'em_atendimento', 'concluido', ...INACTIVE].includes(status)) {
    await db.run("UPDATE notifications SET read_at = ? WHERE appointment_id = ? AND type = 'atraso' AND read_at IS NULL", [now(), a.id]);
  }
  res.json(await apptById(a.id));
});

r.post('/appointments/:id/request', P('agenda'), async (req, res) => {
  const a = await getApptScoped(req);
  if (!a.client_request) throw U.bad('Não há solicitação pendente');
  const approve = !!req.body?.approve;
  await tx(async (q) => {
    if (!approve) await q.run('UPDATE appointments SET client_request=NULL, request_date=NULL, request_start_min=NULL, updated_at=? WHERE id=?', [now(), a.id]);
    else if (a.client_request === 'cancelar') await q.run("UPDATE appointments SET status='cancelado', client_request=NULL, updated_at=? WHERE id=?", [now(), a.id]);
    else {
      const d = a.end_min - a.start_min;
      await assertSlotFree({ barberId: a.barber_id, date: a.request_date, start: a.request_start_min, duration: d, excludeId: a.id, admin: true, q });
      await q.run('UPDATE appointments SET date=?, start_min=?, end_min=?, client_request=NULL, request_date=NULL, request_start_min=NULL, updated_at=? WHERE id=?',
        [a.request_date, a.request_start_min, a.request_start_min + d, now(), a.id]);
    }
  });
  res.json(await apptById(a.id));
});

// ---------------- clientes (CRM) ----------------
const CLIENT_STATS = `SELECT c.*,
  (SELECT COUNT(*)::int FROM appointments a WHERE a.client_id=c.id AND a.status='concluido') visits,
  (SELECT MAX(date) FROM appointments a WHERE a.client_id=c.id AND a.status='concluido') last_visit,
  (SELECT MIN(date) FROM appointments a WHERE a.client_id=c.id AND a.status='concluido') first_visit,
  (SELECT COALESCE(SUM(amount_cents),0)::bigint FROM payments p WHERE p.client_id=c.id) total_spent,
  (SELECT a.date || ' ' || a.start_min FROM appointments a WHERE a.client_id=c.id AND a.status IN ('aguardando','confirmado') AND a.date >= ? ORDER BY a.date, a.start_min LIMIT 1) next_appt
  FROM clients c`;

function clientRow(c, req, today) {
  const out = { ...c };
  out.days_since = c.last_visit ? U.daysBetween(c.last_visit, today) : null;
  out.frequency_days = c.visits > 1 ? Math.round(U.daysBetween(c.first_visit, c.last_visit) / (c.visits - 1)) : null;
  if (c.next_appt) { const [d, m] = c.next_appt.split(' '); out.next_appt = `${d} ${U.fmtMin(Number(m))}`; }
  if (!req.user.perms.includes('finance')) delete out.total_spent;
  return out;
}

r.get('/clients', P('clients'), async (req, res) => {
  const today = U.nowSP().date;
  const s = await getSettings();
  const qq = String(req.query.q || '').trim().slice(0, 80);
  const where = [], args = [today];
  if (qq) {
    const digits = qq.replace(/\D/g, '');
    where.push(digits.length >= 3 ? '(c.name ILIKE ? OR c.phone LIKE ?)' : 'c.name ILIKE ?');
    args.push(`%${qq}%`); if (digits.length >= 3) args.push(`%${digits}%`);
  }
  let rows = (await db.all(`${CLIENT_STATS} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY c.name LIMIT 1000`, args))
    .map((c) => clientRow(c, req, today));
  const inactiveDays = Number(s.inactive_days) || 30;
  const tag = (c) => {
    if (c.visits >= 4 && c.days_since != null && c.days_since <= inactiveDays) return 'frequente';
    if (c.days_since != null && c.days_since > inactiveDays) return 'inativo';
    if (U.daysBetween(c.created_at.slice(0, 10), today) <= 30 || c.visits <= 1) return 'novo';
    return 'regular';
  };
  rows.forEach((c) => { c.segment = tag(c); });
  const counts = rows.reduce((m, c) => (m[c.segment] = (m[c.segment] || 0) + 1, m), {});
  if (req.query.segment) rows = rows.filter((c) => c.segment === req.query.segment);
  res.json({ clients: rows, counts, inactive_days: inactiveDays });
});

r.get('/clients/:id', P('clients'), async (req, res) => {
  const today = U.nowSP().date;
  const c = await db.get(`${CLIENT_STATS} WHERE c.id = ?`, [today, U.int(req.params.id, { field: 'ID' })]);
  if (!c) throw new U.HttpError(404, 'Cliente não encontrado');
  const history = await db.all(`${APPT_SELECT} WHERE a.client_id = ? ORDER BY a.date DESC, a.start_min DESC LIMIT 200`, [c.id]);
  const favorites = await db.all(`SELECT s.name, COUNT(*)::int n FROM appointments a JOIN services s ON s.id=a.service_id
    WHERE a.client_id=? AND a.status='concluido' GROUP BY s.id, s.name ORDER BY n DESC LIMIT 3`, [c.id]);
  const messages = await db.all('SELECT kind, channel, status, created_at FROM message_log WHERE client_id = ? ORDER BY id DESC LIMIT 20', [c.id]);
  const last = history.find((h) => h.status === 'concluido');
  res.json({ client: clientRow(c, req, today), history, favorites, messages, last_service: last ? last.service_name : null });
});

r.post('/clients', P('clients'), async (req, res) => {
  const b = req.body || {};
  const ph = U.phone(b.phone);
  if (await db.get('SELECT 1 x FROM clients WHERE phone = ?', [ph])) throw Object.assign(U.bad('Já existe cliente com este telefone'), { status: 409 });
  const id = await db.insert('INSERT INTO clients (name, phone, notes, marketing_opt_in, opt_in_at) VALUES (?,?,?,?,?)',
    [U.str(b.name, { field: 'Nome', min: 2, max: 80, required: true }), ph, U.str(b.notes, { field: 'Notas', max: 1000 }), b.marketing_opt_in ? 1 : 0, b.marketing_opt_in ? now() : null]);
  res.status(201).json({ id });
});

r.put('/clients/:id', P('clients'), async (req, res) => {
  const b = req.body || {};
  const c = await db.get('SELECT * FROM clients WHERE id = ?', [U.int(req.params.id, { field: 'ID' })]);
  if (!c) throw new U.HttpError(404, 'Cliente não encontrado');
  const ph = U.phone(b.phone);
  if (await db.get('SELECT id FROM clients WHERE phone = ? AND id != ?', [ph, c.id])) throw Object.assign(U.bad('Outro cliente já usa este telefone'), { status: 409 });
  const opt = b.marketing_opt_in ? 1 : 0;
  await db.run('UPDATE clients SET name=?, phone=?, notes=?, marketing_opt_in=?, opt_in_at=? WHERE id=?',
    [U.str(b.name, { field: 'Nome', min: 2, max: 80, required: true }), ph, U.str(b.notes, { field: 'Notas', max: 1000 }), opt, opt ? (c.opt_in_at || now()) : null, c.id]);
  res.json({ ok: true });
});

// ---------------- catálogo ----------------
r.get('/services', async (req, res) => res.json(await db.all('SELECT * FROM services ORDER BY sort, id')));
r.get('/barbers', async (req, res) => res.json(await db.all('SELECT * FROM barbers ORDER BY sort, id')));

const flag = (v) => (v === undefined ? 1 : v === true || v === '1' || v === 'true' ? 1 : 0);
function serviceInput(b) {
  return {
    name: U.str(b.name, { field: 'Nome', min: 2, max: 80, required: true }),
    description: U.str(b.description, { field: 'Descrição', max: 400 }),
    price: U.money(b.price, 'Preço'),
    duration: U.int(b.duration_min, { field: 'Duração', min: 5, max: 480 }),
    active: flag(b.active),
    sort: U.int(b.sort ?? 0, { field: 'Ordem', min: 0, max: 999 }),
  };
}
r.post('/services', P('catalog'), ST.imgUpload.single('image'), async (req, res) => {
  const i = serviceInput(req.body);
  const image = req.file ? await ST.save(req.file, 'public/services') : '';
  const id = await db.insert('INSERT INTO services (name, description, price_cents, duration_min, active, sort, image) VALUES (?,?,?,?,?,?,?)',
    [i.name, i.description, i.price, i.duration, i.active, i.sort, image]);
  res.status(201).json({ id });
});
r.put('/services/:id', P('catalog'), ST.imgUpload.single('image'), async (req, res) => {
  const i = serviceInput(req.body);
  const id = U.int(req.params.id, { field: 'ID' });
  const image = req.file ? await ST.save(req.file, 'public/services') : null;
  const ok = await db.run(`UPDATE services SET name=?, description=?, price_cents=?, duration_min=?, active=?, sort=?, is_demo=0 ${image ? ', image=?' : ''} WHERE id=?`,
    [i.name, i.description, i.price, i.duration, i.active, i.sort, ...(image ? [image] : []), id]);
  if (!ok.changes) throw new U.HttpError(404, 'Serviço não encontrado');
  res.json({ ok: true });
});
r.delete('/services/:id', P('catalog'), async (req, res) => {
  const id = U.int(req.params.id, { field: 'ID' });
  if (await db.get('SELECT 1 x FROM appointments WHERE service_id = ? LIMIT 1', [id])) {
    await db.run('UPDATE services SET active = 0 WHERE id = ?', [id]); return res.json({ archived: true });
  }
  const s = await db.get('SELECT image FROM services WHERE id = ?', [id]);
  await db.run('DELETE FROM services WHERE id = ?', [id]);
  if (s?.image?.startsWith('http') || s?.image?.startsWith('/uploads/')) await ST.remove(s.image);
  res.json({ deleted: true });
});

r.post('/barbers', P('catalog'), ST.imgUpload.single('photo'), async (req, res) => {
  const b = req.body;
  const photo = req.file ? await ST.save(req.file, 'public/barbers') : '';
  const id = await db.insert('INSERT INTO barbers (name, bio, photo, sort) VALUES (?,?,?,?)', [
    U.str(b.name, { field: 'Nome', min: 2, max: 60, required: true }), U.str(b.bio, { field: 'Bio', max: 200 }),
    photo, U.int(b.sort ?? 0, { field: 'Ordem', min: 0, max: 999 })]);
  res.status(201).json({ id });
});
r.put('/barbers/:id', P('catalog'), ST.imgUpload.single('photo'), async (req, res) => {
  const b = req.body;
  const photo = req.file ? await ST.save(req.file, 'public/barbers') : null;
  const args = [U.str(b.name, { field: 'Nome', min: 2, max: 60, required: true }), U.str(b.bio, { field: 'Bio', max: 200 }),
    b.active === '0' || b.active === false ? 0 : 1, U.int(b.sort ?? 0, { field: 'Ordem', min: 0, max: 999 })];
  if (photo) args.push(photo);
  args.push(U.int(req.params.id, { field: 'ID' }));
  await db.run(`UPDATE barbers SET name=?, bio=?, active=?, sort=?, is_demo=0 ${photo ? ', photo=?' : ''} WHERE id=?`, args);
  res.json({ ok: true });
});
r.delete('/barbers/:id', P('catalog'), async (req, res) => {
  const id = U.int(req.params.id, { field: 'ID' });
  if (await db.get('SELECT 1 x FROM appointments WHERE barber_id = ? LIMIT 1', [id])) {
    await db.run('UPDATE barbers SET active = 0 WHERE id = ?', [id]); return res.json({ archived: true });
  }
  await db.run('DELETE FROM barbers WHERE id = ?', [id]);
  res.json({ deleted: true });
});

const GALLERY_CATS = ['fade', 'social', 'americano', 'freestyle', 'navalhado', 'trancas', 'outros'];
r.get('/gallery', async (req, res) => res.json(await db.all('SELECT * FROM gallery ORDER BY sort, id DESC')));
r.post('/gallery', P('catalog'), ST.imgUpload.array('images', 10), async (req, res) => {
  if (!req.files?.length) throw U.bad('Envie ao menos uma imagem');
  const cat = U.oneOf(req.body.category, GALLERY_CATS, 'Categoria');
  const title = U.str(req.body.title, { field: 'Título', max: 80 });
  for (const f of req.files) await db.run('INSERT INTO gallery (image, category, title) VALUES (?,?,?)', [await ST.save(f, 'public/gallery'), cat, title]);
  res.status(201).json({ added: req.files.length });
});
r.put('/gallery/:id', P('catalog'), async (req, res) => {
  await db.run('UPDATE gallery SET category=?, title=?, active=? WHERE id=?', [U.oneOf(req.body.category, GALLERY_CATS, 'Categoria'),
    U.str(req.body.title, { field: 'Título', max: 80 }), req.body.active === false ? 0 : 1, U.int(req.params.id, { field: 'ID' })]);
  res.json({ ok: true });
});
r.delete('/gallery/:id', P('catalog'), async (req, res) => {
  const g = await db.get('SELECT image FROM gallery WHERE id = ?', [U.int(req.params.id, { field: 'ID' })]);
  await db.run('DELETE FROM gallery WHERE id = ?', [U.int(req.params.id, { field: 'ID' })]);
  if (g) await ST.remove(g.image);
  res.json({ ok: true });
});

r.get('/holidays', async (req, res) => res.json(await db.all(`SELECT h.*, b.name barber_name FROM holidays h LEFT JOIN barbers b ON b.id=h.barber_id
  WHERE h.date >= ? ORDER BY h.date`, [U.addDays(U.nowSP().date, -30)])));
r.post('/holidays', P('settings'), async (req, res) => {
  if (!U.isDate(req.body?.date)) throw U.bad('Data inválida');
  await db.run('INSERT INTO holidays (date, barber_id, reason) VALUES (?,?,?)', [req.body.date, req.body.barber_id ? Number(req.body.barber_id) : null, U.str(req.body.reason, { field: 'Motivo', max: 100 })]);
  res.status(201).json({ ok: true });
});
r.delete('/holidays/:id', P('settings'), async (req, res) => { await db.run('DELETE FROM holidays WHERE id = ?', [U.int(req.params.id, { field: 'ID' })]); res.json({ ok: true }); });

// ---------------- financeiro ----------------
r.get('/finance/summary', P('finance'), async (req, res) => {
  await N.materializeRecurring();
  const { from, to } = period(req.query);
  res.json({ from, to, ...(await reports.financeSummary(from, to)) });
});

r.get('/payments', P('finance'), async (req, res) => {
  const { from, to } = period(req.query);
  res.json(await db.all(`SELECT p.*, c.name client_name, b.name barber_name, s.name service_name FROM payments p
    LEFT JOIN clients c ON c.id=p.client_id LEFT JOIN barbers b ON b.id=p.barber_id LEFT JOIN services s ON s.id=p.service_id
    WHERE substr(p.paid_at,1,10) BETWEEN ? AND ? ORDER BY p.paid_at DESC`, [from, to]));
});
r.post('/payments', P('finance'), async (req, res) => {
  const b = req.body || {};
  let a = null;
  if (b.appointment_id) {
    a = await db.get('SELECT * FROM appointments WHERE id = ?', [Number(b.appointment_id)]);
    if (!a) throw U.bad('Agendamento não encontrado');
  }
  const date = U.isDate(b.date) ? b.date : U.nowSP().date;
  const time = U.toMin(b.time) != null ? b.time : now().slice(11);
  const id = await db.insert(`INSERT INTO payments (appointment_id, client_id, barber_id, service_id, description, amount_cents, method, paid_at, created_by)
    VALUES (?,?,?,?,?,?,?,?,?)`, [a?.id ?? null, a?.client_id ?? (b.client_id ? Number(b.client_id) : null), a?.barber_id ?? (b.barber_id ? Number(b.barber_id) : null),
    a?.service_id ?? (b.service_id ? Number(b.service_id) : null), U.str(b.description, { field: 'Descrição', max: 200 }),
    U.money(b.amount, 'Valor'), U.oneOf(b.method, ['dinheiro', 'pix', 'debito', 'credito', 'outro'], 'Forma de pagamento'), `${date} ${time}`, req.user.id]);
  res.status(201).json({ id });
});
r.delete('/payments/:id', P('finance'), async (req, res) => { await db.run('DELETE FROM payments WHERE id = ?', [U.int(req.params.id, { field: 'ID' })]); res.json({ ok: true }); });

const EXP_CATS = ['Aluguel', 'Energia', 'Água', 'Produtos', 'Equipamentos', 'Manutenção', 'Marketing', 'Funcionários', 'Outros'];
r.get('/expenses', P('finance'), async (req, res) => {
  await N.materializeRecurring();
  const { from, to } = period(req.query);
  const rows = await db.all('SELECT * FROM expenses WHERE date BETWEEN ? AND ? ORDER BY date DESC, id DESC', [from, to]);
  res.json({ categories: EXP_CATS, expenses: rows.map((e) => ({ ...e, receipt: e.receipt ? true : false })) });
});
function expenseInput(b) {
  if (!U.isDate(b.date)) throw U.bad('Data inválida');
  const amount = U.money(b.amount, 'Valor');
  if (amount <= 0) throw U.bad('Valor deve ser maior que zero');
  return [U.oneOf(b.kind || 'despesa', ['despesa', 'custo'], 'Tipo'), U.oneOf(b.category, EXP_CATS, 'Categoria'),
    U.str(b.description, { field: 'Descrição', max: 200 }), amount, b.date,
    U.oneOf(b.recurrence || 'nenhuma', ['nenhuma', 'semanal', 'mensal'], 'Recorrência')];
}
r.post('/expenses', P('finance'), ST.receiptUpload.single('receipt'), async (req, res) => {
  const v = expenseInput(req.body || {});
  const receipt = req.file ? await ST.save(req.file, 'private/receipts') : null;
  const id = await db.insert('INSERT INTO expenses (kind, category, description, amount_cents, date, recurrence, receipt, created_by) VALUES (?,?,?,?,?,?,?,?)', [...v, receipt, req.user.id]);
  res.status(201).json({ id });
});
r.put('/expenses/:id', P('finance'), ST.receiptUpload.single('receipt'), async (req, res) => {
  const v = expenseInput(req.body || {});
  const receipt = req.file ? await ST.save(req.file, 'private/receipts') : null;
  const args = [...v]; if (receipt) args.push(receipt); args.push(U.int(req.params.id, { field: 'ID' }));
  await db.run(`UPDATE expenses SET kind=?, category=?, description=?, amount_cents=?, date=?, recurrence=? ${receipt ? ', receipt=?' : ''} WHERE id=?`, args);
  res.json({ ok: true });
});
r.delete('/expenses/:id', P('finance'), async (req, res) => {
  const id = U.int(req.params.id, { field: 'ID' });
  await tx(async (q) => {
    // impede que a recorrência gere de novo a partir do registro anterior
    await q.run("UPDATE expenses SET recurrence = 'nenhuma' WHERE id = (SELECT parent_id FROM expenses WHERE id = ?)", [id]);
    await q.run('UPDATE expenses SET parent_id = NULL WHERE parent_id = ?', [id]);
    const e = await q.get('SELECT receipt FROM expenses WHERE id = ?', [id]);
    await q.run('DELETE FROM expenses WHERE id = ?', [id]);
    if (e?.receipt) await ST.remove(e.receipt);
  });
  res.json({ ok: true });
});
// Comprovante: servido pelo backend, a URL de armazenamento nunca vai para o navegador
r.get('/expenses/:id/receipt', P('finance'), async (req, res) => {
  const e = await db.get('SELECT receipt FROM expenses WHERE id = ?', [U.int(req.params.id, { field: 'ID' })]);
  if (!e?.receipt) throw new U.HttpError(404, 'Comprovante não encontrado');
  await ST.sendPrivate(e.receipt, res);
});

r.get('/finance/export', P('finance'), async (req, res) => {
  const { from, to } = period(req.query);
  const fmt = U.oneOf(req.query.format, ['xlsx', 'pdf'], 'Formato');
  res.setHeader('Content-Disposition', `attachment; filename="relatorio-financeiro-${from}_a_${to}.${fmt}"`);
  if (fmt === 'xlsx') {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    await reports.exportXlsx(from, to, res);
  } else {
    res.setHeader('Content-Type', 'application/pdf');
    await reports.exportPdf(from, to, res);
  }
});

// ---------------- notificações e fidelização ----------------
r.get('/notifications', P('notifications'), async (req, res) => {
  await N.detectLate();
  const scoped = scopeBarber(req);
  const rows = await db.all(`SELECT n.* FROM notifications n LEFT JOIN appointments a ON a.id = n.appointment_id
    WHERE (?::int IS NULL OR a.barber_id = ?::int) ORDER BY n.id DESC LIMIT 100`, [scoped, scoped]);
  res.json({ notifications: rows, unread: rows.filter((n) => !n.read_at).length });
});
r.post('/notifications/:id/read', P('notifications'), async (req, res) => {
  await db.run('UPDATE notifications SET read_at = ? WHERE id = ?', [now(), U.int(req.params.id, { field: 'ID' })]); res.json({ ok: true });
});
r.post('/notifications/read-all', P('notifications'), async (req, res) => {
  await db.run('UPDATE notifications SET read_at = ? WHERE read_at IS NULL', [now()]); res.json({ ok: true });
});

r.get('/late', P('agenda'), async (req, res) => {
  await N.detectLate();
  const s = await getSettings();
  const t = U.nowSP();
  const tol = Number(s.late_tolerance_min) || 10;
  const scoped = scopeBarber(req);
  const rows = await db.all(`${APPT_SELECT} WHERE a.date = ? AND a.status = 'confirmado' AND a.arrived_at IS NULL AND a.start_min + ? <= ?
    AND (?::int IS NULL OR a.barber_id = ?::int) ORDER BY a.start_min`, [t.date, tol, t.min, scoped, scoped]);
  res.json({ tolerance: tol, late: rows.map((a) => {
    const text = U.fillTemplate(s.tpl_late, N.apptVars(a, s));
    return { ...a, late_min: t.min - a.start_min, message: text, wa_link: N.waLink(a.client_phone, text) };
  }) });
});

async function inactiveList(days, cooldown) {
  const today = U.nowSP().date;
  return (await db.all(`SELECT c.id, c.name, c.phone, c.marketing_opt_in, MAX(a.date) last_visit, COUNT(a.id)::int visits,
      (SELECT s.name FROM appointments x JOIN services s ON s.id=x.service_id WHERE x.client_id=c.id AND x.status='concluido'
        GROUP BY s.id, s.name ORDER BY COUNT(*) DESC LIMIT 1) top_service,
      (SELECT MAX(created_at) FROM message_log m WHERE m.client_id=c.id AND m.kind='reativacao' AND m.status != 'falhou') last_contact
    FROM clients c JOIN appointments a ON a.client_id=c.id AND a.status='concluido'
    WHERE NOT EXISTS (SELECT 1 FROM appointments f WHERE f.client_id=c.id AND f.status IN ('aguardando','confirmado') AND f.date >= ?)
    GROUP BY c.id HAVING MAX(a.date) <= ? ORDER BY last_visit`, [today, U.addDays(today, -days)]))
    .map((c) => {
      const lastContactDays = c.last_contact ? U.daysBetween(c.last_contact.slice(0, 10), today) : null;
      return { ...c, days_since: U.daysBetween(c.last_visit, today), last_contact_days: lastContactDays,
        in_cooldown: lastContactDays != null && lastContactDays < cooldown };
    });
}

r.get('/inactive', P('clients'), async (req, res) => {
  const s = await getSettings();
  const days = req.query.days ? U.int(req.query.days, { field: 'Dias', min: 1, max: 730 }) : Number(s.inactive_days);
  const cooldown = Number(s.reactivation_cooldown_days) || 15;
  const list = (await inactiveList(days, cooldown)).map((c) => {
    const text = U.fillTemplate(s.tpl_reactivation, { nome: c.name.split(' ')[0], barbearia: s.shop_name });
    return { ...c, message: text, wa_link: N.waLink(c.phone, text) };
  });
  res.json({ days, cooldown, in_send_window: N.inSendWindow(s), whatsapp_api: N.waEnabled(), clients: list });
});

r.post('/campaigns', P('clients'), async (req, res) => {
  const s = await getSettings();
  const b = req.body || {};
  const days = U.int(b.inactive_days, { field: 'Dias de inatividade', min: 1, max: 730 });
  const template = U.str(b.template || s.tpl_reactivation, { field: 'Mensagem', min: 10, max: 700, required: true });
  const ids = Array.isArray(b.client_ids) ? b.client_ids.map(Number).slice(0, 500) : [];
  if (!ids.length) throw U.bad('Selecione ao menos um cliente');
  const cooldown = Number(s.reactivation_cooldown_days) || 15;
  const useApi = N.waEnabled() && b.send_via_api === true;
  if (useApi && !N.inSendWindow(s)) throw U.bad(`Fora do horário de envio (${s.send_window_start}–${s.send_window_end}).`);
  const eligible = new Map((await inactiveList(days, cooldown)).map((c) => [c.id, c]));
  const campaignId = await db.insert('INSERT INTO campaigns (name, inactive_days, template, created_by) VALUES (?,?,?,?)',
    [U.str(b.name || `Reativação ${days} dias`, { field: 'Nome', max: 80 }), days, template, req.user.id]);
  const results = [];
  for (const id of ids) {
    const c = eligible.get(id);
    if (!c) { results.push({ id, skipped: 'não está mais inativo' }); continue; }
    if (!c.marketing_opt_in) { results.push({ id, name: c.name, skipped: 'sem consentimento de comunicação' }); continue; }
    if (c.in_cooldown) { results.push({ id, name: c.name, skipped: `contatado há ${c.last_contact_days} dia(s)` }); continue; }
    const text = U.fillTemplate(template, { nome: c.name.split(' ')[0], barbearia: s.shop_name });
    if (useApi) {
      try { await N.sendWhatsApp(c.phone, text, 'reativacao'); await N.logMessage({ clientId: c.id, campaignId, kind: 'reativacao', channel: 'whatsapp_api', status: 'enviado', body: text }); results.push({ id, name: c.name, sent: true }); }
      catch (e) { await N.logMessage({ clientId: c.id, campaignId, kind: 'reativacao', channel: 'whatsapp_api', status: 'falhou', body: text, error: e.message }); results.push({ id, name: c.name, error: 'falha no envio' }); }
    } else results.push({ id, name: c.name, wa_link: N.waLink(c.phone, text), message: text });
  }
  res.status(201).json({ campaign_id: campaignId, mode: useApi ? 'api' : 'manual', results });
});

r.get('/campaigns', P('clients'), async (req, res) => {
  res.json(await db.all(`SELECT k.*, (SELECT COUNT(*)::int FROM message_log m WHERE m.campaign_id = k.id AND m.status != 'falhou') contacted
    FROM campaigns k ORDER BY id DESC LIMIT 50`));
});

r.post('/messages/manual', P('notifications'), async (req, res) => {
  const b = req.body || {};
  const kind = U.oneOf(b.kind, ['confirmacao', 'atraso', 'reativacao'], 'Tipo');
  const c = await db.get('SELECT id FROM clients WHERE id = ?', [Number(b.client_id) || 0]);
  if (!c) throw U.bad('Cliente inválido');
  await N.logMessage({ clientId: c.id, appointmentId: b.appointment_id ? Number(b.appointment_id) : null, campaignId: b.campaign_id ? Number(b.campaign_id) : null,
    kind, channel: 'whatsapp_manual', status: 'aberto_manual', body: U.str(b.body, { field: 'Mensagem', max: 1000 }) });
  res.json({ ok: true });
});

// ---------------- configurações ----------------
const EDITABLE = Object.keys(DEFAULT_SETTINGS).filter((k) => k !== 'logo');
const NUMERIC = ['slot_step_min', 'booking_window_days', 'min_lead_min', 'client_change_min_hours', 'late_tolerance_min', 'inactive_days', 'reactivation_cooldown_days'];
r.get('/settings', P('settings'), async (req, res) => res.json({ settings: await getSettings(), whatsapp_api: N.waEnabled() }));
r.put('/settings', P('settings'), async (req, res) => {
  const b = req.body || {};
  const updates = [];
  for (const k of EDITABLE) {
    if (b[k] === undefined) continue;
    let v = b[k];
    if (k === 'hours') {
      const h = {};
      for (let d = 0; d < 7; d++) {
        const x = v[d] || { closed: true };
        if (x.closed) { h[d] = { closed: true }; continue; }
        const o = U.toMin(x.open), c = U.toMin(x.close);
        if (o == null || c == null || c <= o) throw U.bad(`Horário inválido no dia ${d}`);
        const bs = U.toMin(x.break_start), be = U.toMin(x.break_end);
        if ((bs == null) !== (be == null) || (bs != null && (be <= bs || bs < o || be > c))) throw U.bad(`Intervalo inválido no dia ${d}`);
        h[d] = { closed: false, open: x.open, close: x.close, break_start: x.break_start || '', break_end: x.break_end || '' };
      }
      v = JSON.stringify(h);
    } else if (NUMERIC.includes(k)) {
      v = String(U.int(v, { field: k, min: 0, max: 1000 }));
      if (k === 'slot_step_min' && Number(v) < 5) throw U.bad('Intervalo da grade mínimo de 5 minutos');
    } else if (['send_window_start', 'send_window_end'].includes(k)) {
      if (U.toMin(v) == null) throw U.bad('Horário de envio inválido');
    } else if (['phone', 'whatsapp'].includes(k)) v = U.phone(v);
    else if (k === 'auto_confirm') v = v === true || v === '1' ? '1' : '0';
    else v = U.str(v, { field: k, max: 700 });
    updates.push([String(v), k]);
  }
  await tx(async (q) => { for (const u of updates) await q.run('UPDATE settings SET value = ? WHERE key = ?', u); });
  res.json({ settings: await getSettings() });
});
r.post('/settings/logo', P('settings'), ST.logoUpload.single('logo'), async (req, res) => {
  if (!req.file) throw U.bad('Envie uma imagem');
  await db.run("UPDATE settings SET value = ? WHERE key = 'logo'", [await ST.save(req.file, 'public/logo')]);
  res.json({ ok: true });
});

r.get('/users', P('users'), async (req, res) => res.json(await db.all('SELECT id, name, email, role, barber_id, active, created_at FROM users ORDER BY id')));
r.post('/users', P('users'), async (req, res) => {
  const b = req.body || {};
  const pw = String(b.password || '');
  if (pw.length < 8) throw U.bad('Senha deve ter ao menos 8 caracteres');
  const role = U.oneOf(b.role, ['owner', 'manager', 'barber'], 'Papel');
  const email = U.str(b.email, { field: 'E-mail', max: 120, required: true }).toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(email)) throw U.bad('E-mail inválido');
  if (await db.get('SELECT 1 x FROM users WHERE lower(email) = ?', [email])) throw Object.assign(U.bad('E-mail já cadastrado'), { status: 409 });
  await db.run('INSERT INTO users (name, email, password_hash, role, barber_id) VALUES (?,?,?,?,?)', [
    U.str(b.name, { field: 'Nome', min: 2, max: 80, required: true }), email, A.hashPassword(pw), role, role === 'barber' ? U.int(b.barber_id, { field: 'Profissional vinculado' }) : null]);
  res.status(201).json({ ok: true });
});
r.put('/users/:id', P('users'), async (req, res) => {
  const id = U.int(req.params.id, { field: 'ID' });
  const b = req.body || {};
  const role = U.oneOf(b.role, ['owner', 'manager', 'barber'], 'Papel');
  const active = b.active === false ? 0 : 1;
  if (id === req.user.id && (role !== 'owner' || !active)) throw U.bad('Você não pode remover o próprio acesso de proprietário.');
  await db.run('UPDATE users SET name=?, role=?, barber_id=?, active=? WHERE id=?', [U.str(b.name, { field: 'Nome', min: 2, max: 80, required: true }), role,
    role === 'barber' ? U.int(b.barber_id, { field: 'Profissional vinculado' }) : null, active, id]);
  if (b.password) {
    if (String(b.password).length < 8) throw U.bad('Senha deve ter ao menos 8 caracteres');
    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [A.hashPassword(String(b.password)), id]);
    await db.run('DELETE FROM sessions WHERE user_id = ?', [id]);
  }
  if (!active) await db.run('DELETE FROM sessions WHERE user_id = ?', [id]);
  res.json({ ok: true });
});

r.post('/demo/clear', P('settings'), async (req, res) => {
  await tx(async (q) => {
    await q.run('DELETE FROM payments WHERE is_demo = 1');
    await q.run('DELETE FROM expenses WHERE is_demo = 1');
    await q.run('DELETE FROM appointments WHERE is_demo = 1');
    await q.run('DELETE FROM clients WHERE is_demo = 1 AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.client_id = clients.id)');
    await q.run('DELETE FROM notifications WHERE appointment_id IS NULL AND client_id IS NULL');
    for (const [t, col] of [['services', 'service_id'], ['barbers', 'barber_id']]) {
      await q.run(`UPDATE ${t} SET active = 0 WHERE is_demo = 1 AND EXISTS (SELECT 1 FROM appointments a WHERE a.${col} = ${t}.id)`);
      await q.run(`DELETE FROM ${t} WHERE is_demo = 1 AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.${col} = ${t}.id)`);
    }
  });
  res.json({ ok: true });
});

module.exports = r;
