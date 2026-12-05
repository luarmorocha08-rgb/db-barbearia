// Dados DEMONSTRATIVOS (is_demo = 1), removíveis pelo painel (Configurações → Remover dados demonstrativos).
// As fotos da galeria são trabalhos reais da barbearia (Instagram @barbeariaoficial_db).
const { db, tx } = require('./db');
const U = require('./lib/util');

// Lista fixa: na Vercel os arquivos de public/ ficam na CDN, não dentro da função.
const GALLERY_FILES = ['db-01-fade', 'db-02-fade', 'db-03-fade', 'db-04-freestyle', 'db-05-outros', 'db-06-fade', 'db-07-trancas',
  'db-08-social', 'db-09-americano', 'db-10-navalhado', 'db-11-americano', 'db-12-social', 'db-13-trancas', 'db-14-freestyle', 'db-15-navalhado'];
const TITLES = { fade: 'Degradê', social: 'Corte social', americano: 'Corte americano', freestyle: 'Freestyle', navalhado: 'Navalhado', trancas: 'Tranças', outros: 'Estilo' };

// INSERT de várias linhas de uma vez (em lotes)
async function insertMany(q, table, cols, rows, returning = '') {
  const out = [];
  for (let i = 0; i < rows.length; i += 400) {
    const chunk = rows.slice(i, i + 400);
    const ph = chunk.map(() => `(${cols.map(() => '?').join(',')})`).join(',');
    const res = await q.all(`INSERT INTO ${table} (${cols.join(',')}) VALUES ${ph} ${returning}`, chunk.flat());
    out.push(...res);
  }
  return out;
}

async function seedGallery(q) {
  if (!q) return tx(async (t) => { await t.get("SELECT pg_advisory_xact_lock(hashtext('db-seed')) x"); return seedGallery(t); });
  if (await q.get('SELECT 1 x FROM gallery LIMIT 1')) return;
  await insertMany(q, 'gallery', ['image', 'category', 'title', 'sort'], GALLERY_FILES.map((f, i) => {
    const cat = f.replace(/^db-\d+-/, '');
    return [`/img/gallery/${f}.jpg`, cat, TITLES[cat] || '', i];
  }));
}

async function seedDemo({ force = false } = {}) {
  if (!force && (await db.get('SELECT 1 x FROM services LIMIT 1'))) return false;
  let seed = 42;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pick = (a) => a[Math.floor(rnd() * a.length)];

  return tx(async (q) => {
    await q.get("SELECT pg_advisory_xact_lock(hashtext('db-seed')) x");
    if (!force && (await q.get('SELECT 1 x FROM services LIMIT 1'))) return false;
    if (force) {
      for (const t of ['message_log', 'notifications', 'payments', 'expenses', 'appointments', 'campaigns', 'clients', 'gallery', 'holidays']) await q.run(`DELETE FROM ${t}`);
      await q.run('UPDATE users SET barber_id = NULL');
      await q.run('DELETE FROM services'); await q.run('DELETE FROM barbers');
    }
    const services = [
      ['Corte', 'Corte masculino com acabamento na navalha e finalização.', 4000, 40, '/img/gallery/db-03-fade.jpg'],
      ['Degradê / Fade', 'Low, mid ou high fade com transição precisa.', 4500, 45, '/img/gallery/db-06-fade.jpg'],
      ['Corte + Barba', 'Corte completo com barba modelada e toalha quente.', 7000, 70, '/img/gallery/db-15-navalhado.jpg'],
      ['Barba', 'Modelagem, alinhamento e hidratação.', 3000, 30, ''],
      ['Freestyle / Desenho', 'Desenhos e riscos personalizados.', 1500, 15, '/img/gallery/db-04-freestyle.jpg'],
      ['Sobrancelha', 'Alinhamento na navalha.', 1000, 10, ''],
      ['Tranças', 'Tranças nagô / box braids. Valor varia pelo volume.', 12000, 150, '/img/gallery/db-07-trancas.jpg'],
      ['Corte Infantil', 'Para os pequenos, com paciência e estilo.', 3500, 40, '/img/gallery/db-08-social.jpg'],
    ];
    const sv = [];
    for (const [i, s] of services.entries()) {
      sv.push({ id: await q.insert('INSERT INTO services (name, description, price_cents, duration_min, image, sort, is_demo) VALUES (?,?,?,?,?,?,1)', [...s, i]), price: s[2], dur: s[3] });
    }
    const barbers = [];
    for (const [i, b] of [['Profissional A (demo)', 'Especialista em fade e freestyle.'], ['Profissional B (demo)', 'Cortes clássicos, barba e tranças.']].entries()) {
      barbers.push(await q.insert('INSERT INTO barbers (name, bio, sort, is_demo) VALUES (?,?,?,1)', [...b, i]));
    }
    await seedGallery(q);

    const first = ['Lucas', 'Gabriel', 'Rafael', 'Matheus', 'Pedro', 'João', 'Thiago', 'Bruno', 'Vinícius', 'Felipe', 'Diego', 'Caio', 'André', 'Leonardo', 'Gustavo', 'Eduardo', 'Samuel', 'Daniel', 'Arthur', 'Enzo', 'Davi', 'Henrique', 'Murilo', 'Igor', 'Renan', 'Wesley', 'Kauã', 'Ryan', 'Otávio', 'Nicolas', 'Breno', 'Marcos', 'Victor', 'Luan', 'Alan', 'Yuri'];
    const last = ['Silva', 'Souza', 'Oliveira', 'Santos', 'Lima', 'Costa', 'Pereira', 'Almeida', 'Rocha', 'Ribeiro'];
    const today = U.nowSP().date;
    const nowMin = U.nowSP().min;
    const profiles = [];
    const clientRows = Array.from({ length: 120 }, (_, i) => {
      const created = U.addDays(today, -Math.floor(10 + rnd() * 150));
      const opt = rnd() > 0.2 ? 1 : 0;
      const phone = `55139000${String(10000 + i)}`;
      profiles.push({ phone, every: pick([14, 18, 21, 28, 35]), stopAfter: rnd() > 0.7 ? Math.floor(25 + rnd() * 50) : 0 });
      return [`${first[i % first.length]} ${pick(last)} (demo)`, phone, opt, opt ? created + ' 10:00' : null, 1, created + ' 10:00'];
    });
    const inserted = await insertMany(q, 'clients', ['name', 'phone', 'marketing_opt_in', 'opt_in_at', 'is_demo', 'created_at'], clientRows, 'RETURNING id, phone');
    const idByPhone = new Map(inserted.map((r) => [r.phone, r.id]));

    const busy = new Set();
    const slots = []; for (let m = 9 * 60; m <= 19 * 60; m += 30) if (m < 12 * 60 || m >= 13 * 60) slots.push(m);
    const weights = [0.45, 0.2, 0.15, 0.06, 0.04, 0.04, 0.02, 0.04];
    const pickService = () => { let x = rnd(), i = 0; while (i < weights.length - 1 && (x -= weights[i]) > 0) i++; return sv[i]; };
    const appts = [];
    for (const c of profiles) {
      const clientId = idByPhone.get(c.phone);
      let d = U.addDays(today, -Math.floor(75 + rnd() * 10));
      while (true) {
        d = U.addDays(d, c.every + Math.floor(rnd() * 6) - 2);
        const diff = U.daysBetween(today, d);
        if (diff > 12) break;
        if (c.stopAfter && diff > -c.stopAfter) break;
        if (U.weekday(d) === 0) d = U.addDays(d, 1);
        const s = pickService();
        const b = pick(barbers);
        let start = null;
        for (let k = 0; k < 10; k++) {
          const t = pick(slots);
          const satEnd = U.weekday(d) === 6 ? 18 * 60 : 20 * 60;
          if (t + s.dur > satEnd) continue;
          let free = true; for (let m = t; m < t + s.dur; m += 30) if (busy.has(`${b}|${d}|${m}`)) free = false;
          if (t < 12 * 60 && t + s.dur > 12 * 60) free = false;
          if (free) { start = t; break; }
        }
        if (start == null) continue;
        for (let m = start; m < start + s.dur; m += 30) busy.add(`${b}|${d}|${m}`);
        const past = d < today || (d === today && start + s.dur < nowMin);
        let status;
        if (past) { const x = rnd(); status = x < 0.86 ? 'concluido' : x < 0.94 ? 'cancelado' : 'nao_compareceu'; }
        else status = rnd() < 0.6 ? 'confirmado' : 'aguardando';
        appts.push([U.code(), clientId, b, s.id, d, start, start + s.dur, s.price, status, rnd() < 0.7 ? 'online' : 'admin',
          status === 'concluido' ? `${d} ${U.fmtMin(start)}` : null, 1]);
      }
    }
    await insertMany(q, 'appointments', ['code', 'client_id', 'barber_id', 'service_id', 'date', 'start_min', 'end_min', 'price_cents', 'status', 'source', 'arrived_at', 'is_demo'], appts);
    // Pagamentos demonstrativos para cada atendimento concluído
    await q.run(`INSERT INTO payments (appointment_id, client_id, barber_id, service_id, description, amount_cents, method, paid_at, is_demo)
      SELECT a.id, a.client_id, a.barber_id, a.service_id, 'Atendimento', a.price_cents,
        (ARRAY['pix','pix','pix','dinheiro','debito','credito'])[1 + (a.id % 6)],
        a.date || ' ' || lpad((a.end_min / 60)::text, 2, '0') || ':' || lpad((a.end_min % 60)::text, 2, '0'), 1
      FROM appointments a WHERE a.is_demo = 1 AND a.status = 'concluido'`);

    const exp = [];
    for (let k = 3; k >= 0; k--) {
      const base = U.addDays(today.slice(0, 8) + '01', -k * 30).slice(0, 8);
      const rec = k === 0 ? 'mensal' : 'nenhuma';
      const add = (kind, cat, desc, cents, day) => { const d = base + String(day).padStart(2, '0'); if (d <= today) exp.push([kind, cat, desc, cents, d, rec, 1]); };
      add('despesa', 'Aluguel', 'Aluguel do salão (demo)', 180000, 5);
      add('despesa', 'Energia', 'Conta de luz (demo)', 32000 + Math.floor(rnd() * 8000), 10);
      add('despesa', 'Água', 'Conta de água (demo)', 9000 + Math.floor(rnd() * 3000), 12);
      add('despesa', 'Marketing', 'Impulsionamento Instagram (demo)', 15000, 15);
      add('custo', 'Produtos', 'Pomadas, lâminas e finalizadores (demo)', 40000 + Math.floor(rnd() * 20000), 8);
      add('custo', 'Manutenção', 'Afiação e manutenção de máquinas (demo)', 8000, 20);
    }
    if (exp.length) await insertMany(q, 'expenses', ['kind', 'category', 'description', 'amount_cents', 'date', 'recurrence', 'is_demo'], exp);
    return true;
  });
}

module.exports = { seedDemo, seedGallery };
