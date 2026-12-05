// Notificações: WhatsApp Business (Cloud API da Meta) quando configurado;
// caso contrário, notificações internas + links wa.me com a mensagem pronta.
const { db, getSettings, NOW } = require('../db');
const { nowSP, toMin, fmtMin, fmtDateBR, fillTemplate, addDays } = require('./util');

const WA_TOKEN = process.env.WHATSAPP_TOKEN || '';
const WA_PHONE_ID = process.env.WHATSAPP_PHONE_ID || '';
const WA_VERSION = process.env.WHATSAPP_API_VERSION || 'v21.0';
const waEnabled = () => Boolean(WA_TOKEN && WA_PHONE_ID);
const waLink = (phone, text) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

function inSendWindow(settings) {
  const n = nowSP().min;
  const a = toMin(settings.send_window_start) ?? 0, b = toMin(settings.send_window_end) ?? 1440;
  return n >= a && n <= b;
}

// Fora da janela de 24h de conversa a Meta exige modelos aprovados.
// Defina WHATSAPP_TEMPLATE_<TIPO> para usar um modelo; senão envia texto simples.
async function sendWhatsApp(phone, text, kind) {
  const tpl = process.env[`WHATSAPP_TEMPLATE_${String(kind).toUpperCase()}`];
  const body = tpl
    ? { messaging_product: 'whatsapp', to: phone, type: 'template',
        template: { name: tpl, language: { code: 'pt_BR' }, components: [{ type: 'body', parameters: [{ type: 'text', text }] }] } }
    : { messaging_product: 'whatsapp', to: phone, type: 'text', text: { body: text } };
  const res = await fetch(`https://graph.facebook.com/${WA_VERSION}/${WA_PHONE_ID}/messages`, {
    method: 'POST', headers: { Authorization: `Bearer ${WA_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`WhatsApp API ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

const logMessage = ({ clientId, appointmentId = null, campaignId = null, kind, channel, status, body, error = null }) =>
  db.run(`INSERT INTO message_log (client_id, appointment_id, campaign_id, kind, channel, status, body, error) VALUES (?,?,?,?,?,?,?,?)`,
    [clientId, appointmentId, campaignId, kind, channel, status, body, error]);

const notify = ({ type, title, body = '', appointmentId = null, clientId = null, dedupeKey = null }) =>
  db.run(`INSERT INTO notifications (type, title, body, appointment_id, client_id, dedupe_key) VALUES (?,?,?,?,?,?) ON CONFLICT (dedupe_key) DO NOTHING`,
    [type, title, body, appointmentId, clientId, dedupeKey]);

const apptVars = (a, settings) => ({
  nome: a.client_name?.split(' ')[0] || '', servico: a.service_name, profissional: a.barber_name,
  data: fmtDateBR(a.date), horario: fmtMin(a.start_min), codigo: a.code, barbearia: settings.shop_name,
});

const apptFull = (id) => db.get(`SELECT a.*, c.name client_name, c.phone client_phone, s.name service_name, b.name barber_name
  FROM appointments a JOIN clients c ON c.id = a.client_id JOIN services s ON s.id = a.service_id
  JOIN barbers b ON b.id = a.barber_id WHERE a.id = ?`, [id]);

async function onNewBooking(apptId) {
  const settings = await getSettings();
  const a = await apptFull(apptId);
  const text = fillTemplate(settings.tpl_confirmation, apptVars(a, settings));
  await notify({ type: 'novo_agendamento', title: `Novo agendamento: ${a.client_name}`,
    body: `${a.service_name} • ${fmtDateBR(a.date)} ${fmtMin(a.start_min)} • ${a.barber_name}`,
    appointmentId: a.id, clientId: a.client_id, dedupeKey: `novo:${a.id}` });
  let channel = 'whatsapp_manual';
  if (waEnabled()) {
    try {
      await sendWhatsApp(a.client_phone, text, 'confirmacao');
      await logMessage({ clientId: a.client_id, appointmentId: a.id, kind: 'confirmacao', channel: 'whatsapp_api', status: 'enviado', body: text });
      channel = 'whatsapp_api';
    } catch (e) {
      await logMessage({ clientId: a.client_id, appointmentId: a.id, kind: 'confirmacao', channel: 'whatsapp_api', status: 'falhou', body: text, error: e.message });
    }
  }
  const shopLink = waLink(settings.whatsapp, `Olá! Acabei de agendar pelo site: ${a.service_name} em ${fmtDateBR(a.date)} às ${fmtMin(a.start_min)} com ${a.barber_name}. Código ${a.code}.`);
  return { channel, shopLink, message: text };
}

// Atraso: confirmado + passou do horário + tolerância, sem chegada registrada.
// Calculado sob demanda (painel consulta a cada 30s) — não depende de tarefa agendada.
async function detectLate() {
  const settings = await getSettings();
  const tol = Number(settings.late_tolerance_min) || 10;
  const now = nowSP();
  const rows = await db.all(`SELECT a.id, a.client_id, a.start_min, c.name FROM appointments a JOIN clients c ON c.id = a.client_id
    WHERE a.date = ? AND a.status = 'confirmado' AND a.arrived_at IS NULL AND a.start_min + ? <= ?`, [now.date, tol, now.min]);
  for (const r of rows) {
    await notify({ type: 'atraso', title: `Atraso: ${r.name}`, body: `Horário ${fmtMin(r.start_min)} — sem registro de chegada.`,
      appointmentId: r.id, clientId: r.client_id, dedupeKey: `atraso:${r.id}` });
  }
  return rows.length;
}

// Gera ocorrências de despesas recorrentes vencidas (chamado pelo cron diário e ao abrir o financeiro)
async function materializeRecurring() {
  const today = nowSP().date;
  for (let round = 0; round < 60; round++) {
    const recs = await db.all(`SELECT * FROM expenses e WHERE recurrence != 'nenhuma'
      AND NOT EXISTS (SELECT 1 FROM expenses x WHERE x.parent_id = e.id)`);
    let created = 0;
    for (const e of recs) {
      let next;
      if (e.recurrence === 'semanal') next = addDays(e.date, 7);
      else {
        const [y, m, d] = e.date.split('-').map(Number);
        const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
        const last = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
        next = `${ny}-${String(nm).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`;
      }
      if (next > today) continue;
      await db.run(`INSERT INTO expenses (kind, category, description, amount_cents, date, recurrence, parent_id, is_demo, created_by)
        VALUES (?,?,?,?,?,?,?,?,?)`, [e.kind, e.category, e.description, e.amount_cents, next, e.recurrence, e.id, e.is_demo, e.created_by]);
      created++;
    }
    if (!created) break;
  }
}

async function dailyMaintenance() {
  await materializeRecurring();
  await detectLate();
  await db.run(`DELETE FROM sessions WHERE expires_at < ${NOW}`);
  await db.run('DELETE FROM rate_hits WHERE at < ?', [Date.now() - 24 * 3600_000]);
}

module.exports = { waEnabled, waLink, sendWhatsApp, logMessage, notify, onNewBooking, detectLate, materializeRecurring, dailyMaintenance, apptFull, apptVars, inSendWindow };
