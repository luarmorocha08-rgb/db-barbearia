// Métricas, relatórios e exportação (Excel/PDF).
// Faturamento = soma dos PAGAMENTOS registrados. Agendamento não pago não entra.
// Lucro líquido = Faturamento − Despesas − Custos operacionais.
const { db, getSettings } = require('../db');
const U = require('./util');

const sumPay = (from, to) => db.get('SELECT COALESCE(SUM(amount_cents),0)::bigint v, COUNT(*)::int n FROM payments WHERE substr(paid_at,1,10) BETWEEN ? AND ?', [from, to]);
const sumExp = async (from, to, kind) => (await db.get('SELECT COALESCE(SUM(amount_cents),0)::bigint v FROM expenses WHERE date BETWEEN ? AND ? AND kind = ?', [from, to, kind])).v;

async function financeSummary(from, to) {
  const rev = await sumPay(from, to);
  const despesas = await sumExp(from, to, 'despesa');
  const custos = await sumExp(from, to, 'custo');
  const byMethod = await db.all(`SELECT method, SUM(amount_cents)::bigint v, COUNT(*)::int n FROM payments WHERE substr(paid_at,1,10) BETWEEN ? AND ? GROUP BY method ORDER BY v DESC`, [from, to]);
  const byService = await db.all(`SELECT COALESCE(s.name,'Avulso') AS name, SUM(p.amount_cents)::bigint v, COUNT(*)::int n FROM payments p LEFT JOIN services s ON s.id=p.service_id
    WHERE substr(p.paid_at,1,10) BETWEEN ? AND ? GROUP BY p.service_id, s.name ORDER BY v DESC`, [from, to]);
  const byBarber = await db.all(`SELECT COALESCE(b.name,'Sem profissional') AS name, SUM(p.amount_cents)::bigint v, COUNT(*)::int n FROM payments p LEFT JOIN barbers b ON b.id=p.barber_id
    WHERE substr(p.paid_at,1,10) BETWEEN ? AND ? GROUP BY p.barber_id, b.name ORDER BY v DESC`, [from, to]);
  const byCategory = await db.all(`SELECT category, kind, SUM(amount_cents)::bigint v FROM expenses WHERE date BETWEEN ? AND ? GROUP BY category, kind ORDER BY v DESC`, [from, to]);
  return { revenue: rev.v, payments: rev.n, despesas, custos, net: rev.v - despesas - custos,
    ticket: rev.n ? Math.round(rev.v / rev.n) : 0, byMethod, byService, byBarber, byCategory };
}

async function dashboard(from, to) {
  const now = U.nowSP();
  const today = now.date;
  const wd = U.weekday(today);
  const weekStart = U.addDays(today, -((wd + 6) % 7)); // segunda-feira
  const monthStart = today.slice(0, 8) + '01';
  const fin = await financeSummary(from, to);
  const st = (await db.all(`SELECT status, COUNT(*)::int n FROM appointments WHERE date BETWEEN ? AND ? GROUP BY status`, [from, to]))
    .reduce((m, r) => (m[r.status] = r.n, m), {});

  const span = U.daysBetween(from, to);
  const byMonth = span > 62;
  const keyPay = byMonth ? 'substr(paid_at,1,7)' : 'substr(paid_at,1,10)';
  const keyExp = byMonth ? 'substr(date,1,7)' : 'date';
  const revSeries = await db.all(`SELECT ${keyPay} k, SUM(amount_cents)::bigint v FROM payments WHERE substr(paid_at,1,10) BETWEEN ? AND ? GROUP BY k`, [from, to]);
  const expSeries = await db.all(`SELECT ${keyExp} k, SUM(amount_cents)::bigint v FROM expenses WHERE date BETWEEN ? AND ? GROUP BY k`, [from, to]);
  const labels = [];
  if (byMonth) { let d = from.slice(0, 7); while (d <= to.slice(0, 7)) { labels.push(d); const [y, m] = d.split('-').map(Number); d = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; } }
  else for (let d = from; d <= to; d = U.addDays(d, 1)) labels.push(d);
  const rm = Object.fromEntries(revSeries.map((r) => [r.k, r.v]));
  const em = Object.fromEntries(expSeries.map((r) => [r.k, r.v]));
  const revenue = labels.map((l) => rm[l] || 0), expenses = labels.map((l) => em[l] || 0);

  const topServices = await db.all(`SELECT s.name, COUNT(*)::int n FROM appointments a JOIN services s ON s.id=a.service_id
    WHERE a.date BETWEEN ? AND ? AND a.status='concluido' GROUP BY s.id, s.name ORDER BY n DESC LIMIT 6`, [from, to]);
  const hours = await db.all(`SELECT a.start_min/60 h, COUNT(*)::int n FROM appointments a WHERE a.date BETWEEN ? AND ?
    AND a.status NOT IN ('cancelado','nao_compareceu') GROUP BY 1 ORDER BY 1`, [from, to]);
  const barbers = await db.all(`SELECT b.name,
      (SELECT COUNT(*)::int FROM appointments a WHERE a.barber_id=b.id AND a.date BETWEEN ? AND ? AND a.status='concluido') n,
      (SELECT COALESCE(SUM(amount_cents),0)::bigint FROM payments p WHERE p.barber_id=b.id AND substr(p.paid_at,1,10) BETWEEN ? AND ?) v
    FROM barbers b WHERE b.active=1 ORDER BY v DESC`, [from, to, from, to]);

  const upcoming = await db.all(`SELECT a.id, a.start_min, a.status, c.name client_name, s.name service_name, b.name barber_name
    FROM appointments a JOIN clients c ON c.id=a.client_id JOIN services s ON s.id=a.service_id JOIN barbers b ON b.id=a.barber_id
    WHERE a.date = ? AND a.status IN ('aguardando','confirmado','chegou','em_atendimento') ORDER BY a.start_min LIMIT 8`, [today]);

  return {
    from, to, group: byMonth ? 'month' : 'day',
    fixed: { today: (await sumPay(today, today)).v, week: (await sumPay(weekStart, today)).v, month: (await sumPay(monthStart, today)).v },
    period: {
      revenue: fin.revenue, despesas: fin.despesas, custos: fin.custos, net: fin.net, ticket: fin.ticket,
      attendances: st.concluido || 0, confirmed: st.confirmado || 0, pending: st.aguardando || 0,
      cancelled: st.cancelado || 0, no_show: st.nao_compareceu || 0,
    },
    charts: {
      labels, revenue, expenses, profit: labels.map((_, i) => revenue[i] - expenses[i]),
      topServices, hours: hours.map((h) => ({ label: `${String(h.h).padStart(2, '0')}h`, n: h.n })), barbers,
    },
    upcoming: upcoming.map((u) => ({ ...u, time: U.fmtMin(u.start_min) })),
  };
}

const METHOD = { dinheiro: 'Dinheiro', pix: 'Pix', debito: 'Débito', credito: 'Crédito', outro: 'Outro' };
const rowsPay = (from, to) => db.all(`SELECT p.paid_at, COALESCE(c.name,'') client, COALESCE(s.name, p.description) service, COALESCE(b.name,'') barber, p.method, p.amount_cents
  FROM payments p LEFT JOIN clients c ON c.id=p.client_id LEFT JOIN services s ON s.id=p.service_id LEFT JOIN barbers b ON b.id=p.barber_id
  WHERE substr(p.paid_at,1,10) BETWEEN ? AND ? ORDER BY p.paid_at`, [from, to]);
const rowsExp = (from, to) => db.all('SELECT date, kind, category, description, recurrence, amount_cents FROM expenses WHERE date BETWEEN ? AND ? ORDER BY date', [from, to]);

async function exportXlsx(from, to, stream) {
  const s = await financeSummary(from, to);
  const settings = await getSettings();
  const pays = await rowsPay(from, to), exps = await rowsExp(from, to);
  const ExcelJS = require('exceljs'); // carregado só na exportação
  const wb = new ExcelJS.Workbook();
  wb.creator = settings.shop_name;
  const money = '"R$" #,##0.00';
  const head = (ws) => { ws.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } }; ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF202020' } }; };

  const r = wb.addWorksheet('Resumo');
  r.columns = [{ header: 'Indicador', key: 'k', width: 34 }, { header: 'Valor', key: 'v', width: 18, style: { numFmt: money } }];
  head(r);
  r.addRows([
    { k: `Período`, v: `${U.fmtDateBR(from)} a ${U.fmtDateBR(to)}` },
    { k: 'Faturamento (pagamentos recebidos)', v: s.revenue / 100 },
    { k: 'Despesas', v: s.despesas / 100 },
    { k: 'Custos operacionais', v: s.custos / 100 },
    { k: 'Lucro líquido', v: s.net / 100 },
    { k: 'Ticket médio', v: s.ticket / 100 },
    { k: 'Quantidade de pagamentos', v: s.payments },
  ]);
  r.getCell('B8').numFmt = '0';

  const p = wb.addWorksheet('Receitas');
  p.columns = [{ header: 'Data/hora', key: 'd', width: 18 }, { header: 'Cliente', key: 'c', width: 26 }, { header: 'Serviço', key: 's', width: 26 },
    { header: 'Profissional', key: 'b', width: 20 }, { header: 'Forma', key: 'm', width: 12 }, { header: 'Valor', key: 'v', width: 14, style: { numFmt: money } }];
  head(p);
  for (const x of pays) p.addRow({ d: x.paid_at, c: x.client, s: x.service, b: x.barber, m: METHOD[x.method], v: x.amount_cents / 100 });

  const e = wb.addWorksheet('Despesas');
  e.columns = [{ header: 'Data', key: 'd', width: 12 }, { header: 'Tipo', key: 't', width: 12 }, { header: 'Categoria', key: 'c', width: 16 },
    { header: 'Descrição', key: 'x', width: 34 }, { header: 'Recorrência', key: 'r', width: 12 }, { header: 'Valor', key: 'v', width: 14, style: { numFmt: money } }];
  head(e);
  for (const x of exps) e.addRow({ d: x.date, t: x.kind === 'custo' ? 'Custo' : 'Despesa', c: x.category, x: x.description, r: x.recurrence, v: x.amount_cents / 100 });

  await wb.xlsx.write(stream);
  stream.end();
}

async function exportPdf(from, to, stream) {
  const s = await financeSummary(from, to);
  const settings = await getSettings();
  const pays = await rowsPay(from, to), exps = await rowsExp(from, to);
  const PDFDocument = require('pdfkit'); // carregado só na exportação
  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  doc.pipe(stream);
  doc.rect(0, 0, doc.page.width, 90).fill('#050505');
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(20).text(settings.shop_name.toUpperCase(), 48, 30);
  doc.font('Helvetica').fontSize(10).fillColor('#D9D9D9').text(`Relatório financeiro • ${U.fmtDateBR(from)} a ${U.fmtDateBR(to)}`, 48, 56);
  doc.moveDown(3).fillColor('#050505');
  doc.y = 120;
  const line = (k, v, bold) => { doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(11).text(k, 48, doc.y, { continued: true, width: 300 }).text(v, { align: 'right' }); doc.moveDown(0.4); };
  line('Faturamento (pagamentos recebidos)', U.brl(s.revenue));
  line('(−) Despesas', U.brl(s.despesas));
  line('(−) Custos operacionais', U.brl(s.custos));
  doc.moveTo(48, doc.y).lineTo(doc.page.width - 48, doc.y).strokeColor('#777777').stroke(); doc.moveDown(0.4);
  line('Lucro líquido', U.brl(s.net), true);
  line('Ticket médio', U.brl(s.ticket));
  line('Pagamentos registrados', String(s.payments));
  doc.moveDown(1);

  const table = (title, cols, rows) => {
    if (doc.y > 700) doc.addPage();
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#050505').text(title, 48); doc.moveDown(0.3);
    const widths = cols.map((c) => c.w);
    const drawRow = (vals, bold) => {
      if (doc.y > 780) doc.addPage();
      let x = 48; const y = doc.y;
      vals.forEach((v, i) => { doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).text(String(v), x, y, { width: widths[i] - 4, align: cols[i].r ? 'right' : 'left', lineBreak: false, ellipsis: true }); x += widths[i]; });
      doc.y = y + 14;
    };
    drawRow(cols.map((c) => c.h), true);
    rows.forEach((r) => drawRow(r));
    doc.moveDown(1);
  };
  table('Receitas por serviço', [{ h: 'Serviço', w: 300 }, { h: 'Qtd', w: 60, r: 1 }, { h: 'Total', w: 140, r: 1 }], s.byService.map((x) => [x.name, x.n, U.brl(x.v)]));
  table('Receitas por profissional', [{ h: 'Profissional', w: 300 }, { h: 'Qtd', w: 60, r: 1 }, { h: 'Total', w: 140, r: 1 }], s.byBarber.map((x) => [x.name, x.n, U.brl(x.v)]));
  table('Despesas e custos por categoria', [{ h: 'Categoria', w: 240 }, { h: 'Tipo', w: 120 }, { h: 'Total', w: 140, r: 1 }], s.byCategory.map((x) => [x.category, x.kind === 'custo' ? 'Custo' : 'Despesa', U.brl(x.v)]));
  table('Pagamentos', [{ h: 'Data', w: 80 }, { h: 'Cliente', w: 120 }, { h: 'Serviço', w: 120 }, { h: 'Forma', w: 60 }, { h: 'Valor', w: 120, r: 1 }],
    pays.map((x) => [x.paid_at, x.client, x.service, METHOD[x.method], U.brl(x.amount_cents)]));
  table('Despesas', [{ h: 'Data', w: 70 }, { h: 'Categoria', w: 90 }, { h: 'Descrição', w: 220 }, { h: 'Valor', w: 120, r: 1 }],
    exps.map((x) => [U.fmtDateBR(x.date), x.category, x.description, U.brl(x.amount_cents)]));
  doc.end();
}

module.exports = { dashboard, financeSummary, exportXlsx, exportPdf };
