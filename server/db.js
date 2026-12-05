// Banco de dados PostgreSQL.
// - Produção (Vercel): Neon/Postgres via DATABASE_URL (driver `pg`).
// - Desenvolvimento local sem DATABASE_URL: PGlite (Postgres embutido, arquivo em ./data/pglite).
const path = require('node:path');

const NOW = "to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')";
const nowPlus = (interval) => `to_char((now() + interval '${interval}') AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`;

// Converte placeholders "?" em "$1, $2..."
const toPg = (sql) => { let i = 0; return sql.replace(/\?/g, () => `$${++i}`); };

function wrap(queryFn) {
  const api = {
    async all(sql, params = []) { return (await queryFn(toPg(sql), params)).rows; },
    async get(sql, params = []) { return (await queryFn(toPg(sql), params)).rows[0]; },
    async run(sql, params = []) { const r = await queryFn(toPg(sql), params); return { changes: r.rowCount ?? r.affectedRows ?? 0, rows: r.rows }; },
    async insert(sql, params = []) { const r = await queryFn(toPg(sql) + ' RETURNING id', params); return r.rows[0].id; },
  };
  return api;
}

let driverPromise;
function driver() {
  if (driverPromise) return driverPromise;
  driverPromise = (async () => {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (url) {
      const { Pool, types } = require('pg');
      types.setTypeParser(20, Number);   // int8
      types.setTypeParser(1700, Number); // numeric
      const pool = new Pool({ connectionString: url, max: Number(process.env.PG_POOL_MAX) || 5, idleTimeoutMillis: 10_000 });
      return {
        query: (sql, params) => pool.query(sql, params),
        async transaction(fn) {
          const client = await pool.connect();
          try {
            await client.query('BEGIN');
            const r = await fn((sql, params) => client.query(sql, params));
            await client.query('COMMIT');
            return r;
          } catch (e) { await client.query('ROLLBACK').catch(() => {}); throw e; }
          finally { client.release(); }
        },
      };
    }
    if (process.env.VERCEL) throw new Error('DATABASE_URL não configurada. Conecte um banco Neon/Postgres ao projeto na Vercel.');
    // Nome em variável para o bundler da Vercel não incluir o PGlite na função
    const mod = '@electric-sql/pglite';
    const { PGlite } = await import(mod);
    const dir = process.env.PGLITE_DIR || path.join(__dirname, '..', 'data', 'pglite');
    require('node:fs').mkdirSync(dir, { recursive: true });
    const pg = new PGlite(dir, { parsers: { 20: Number, 1700: Number } });
    await pg.waitReady;
    return {
      query: (sql, params) => pg.query(sql, params),
      transaction: (fn) => pg.transaction((tx) => fn((sql, params) => tx.query(sql, params))),
    };
  })();
  return driverPromise;
}

const db = wrap(async (sql, params) => (await driver()).query(sql, params));
// Transação: fn recebe um objeto com a mesma API de `db`
const tx = async (fn) => (await driver()).transaction((q) => fn(wrap(q)));

const SCHEMA = `
CREATE TABLE IF NOT EXISTS barbers (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, bio TEXT DEFAULT '', photo TEXT DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('owner','manager','barber')),
  barber_id INTEGER REFERENCES barbers(id) ON DELETE SET NULL,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS services (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, description TEXT DEFAULT '',
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0), duration_min INTEGER NOT NULL CHECK (duration_min BETWEEN 5 AND 480),
  image TEXT DEFAULT '', active INTEGER NOT NULL DEFAULT 1, sort INTEGER NOT NULL DEFAULT 0, is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS clients (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, phone TEXT NOT NULL UNIQUE, notes TEXT DEFAULT '',
  marketing_opt_in INTEGER NOT NULL DEFAULT 0, opt_in_at TEXT, is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS appointments (
  id SERIAL PRIMARY KEY, code TEXT NOT NULL UNIQUE,
  client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  barber_id INTEGER NOT NULL REFERENCES barbers(id), service_id INTEGER NOT NULL REFERENCES services(id),
  date TEXT NOT NULL, start_min INTEGER NOT NULL, end_min INTEGER NOT NULL, price_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando','confirmado','chegou','em_atendimento','concluido','cancelado','nao_compareceu')),
  source TEXT NOT NULL DEFAULT 'online' CHECK (source IN ('online','admin')),
  client_request TEXT CHECK (client_request IN ('cancelar','reagendar')),
  request_note TEXT, request_date TEXT, request_start_min INTEGER, notes TEXT DEFAULT '', arrived_at TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT ${NOW}, updated_at TEXT NOT NULL DEFAULT ${NOW});
CREATE INDEX IF NOT EXISTS idx_appt_barber_date ON appointments(barber_id, date);
CREATE INDEX IF NOT EXISTS idx_appt_date_status ON appointments(date, status);
CREATE INDEX IF NOT EXISTS idx_appt_client ON appointments(client_id);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY, appointment_id INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
  client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL, barber_id INTEGER REFERENCES barbers(id) ON DELETE SET NULL,
  service_id INTEGER REFERENCES services(id) ON DELETE SET NULL, description TEXT DEFAULT '',
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  method TEXT NOT NULL CHECK (method IN ('dinheiro','pix','debito','credito','outro')),
  paid_at TEXT NOT NULL, is_demo INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE INDEX IF NOT EXISTS idx_pay_date ON payments(paid_at);

CREATE TABLE IF NOT EXISTS expenses (
  id SERIAL PRIMARY KEY, kind TEXT NOT NULL DEFAULT 'despesa' CHECK (kind IN ('despesa','custo')),
  category TEXT NOT NULL, description TEXT DEFAULT '', amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  date TEXT NOT NULL, recurrence TEXT NOT NULL DEFAULT 'nenhuma' CHECK (recurrence IN ('nenhuma','semanal','mensal')),
  parent_id INTEGER REFERENCES expenses(id) ON DELETE SET NULL, receipt TEXT, is_demo INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE INDEX IF NOT EXISTS idx_exp_date ON expenses(date);

CREATE TABLE IF NOT EXISTS gallery (
  id SERIAL PRIMARY KEY, image TEXT NOT NULL, category TEXT NOT NULL, title TEXT DEFAULT '',
  sort INTEGER NOT NULL DEFAULT 0, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS holidays (
  id SERIAL PRIMARY KEY, date TEXT NOT NULL, barber_id INTEGER REFERENCES barbers(id) ON DELETE CASCADE, reason TEXT DEFAULT '');

CREATE TABLE IF NOT EXISTS campaigns (
  id SERIAL PRIMARY KEY, name TEXT NOT NULL, inactive_days INTEGER NOT NULL, template TEXT NOT NULL,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL, created_at TEXT NOT NULL DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS notifications (
  id SERIAL PRIMARY KEY, type TEXT NOT NULL, title TEXT NOT NULL, body TEXT DEFAULT '',
  appointment_id INTEGER REFERENCES appointments(id) ON DELETE CASCADE,
  client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  dedupe_key TEXT UNIQUE, read_at TEXT, created_at TEXT NOT NULL DEFAULT ${NOW});

CREATE TABLE IF NOT EXISTS message_log (
  id SERIAL PRIMARY KEY, client_id INTEGER REFERENCES clients(id) ON DELETE CASCADE,
  appointment_id INTEGER REFERENCES appointments(id) ON DELETE SET NULL,
  campaign_id INTEGER REFERENCES campaigns(id) ON DELETE SET NULL,
  kind TEXT NOT NULL, channel TEXT NOT NULL, status TEXT NOT NULL, body TEXT, error TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE INDEX IF NOT EXISTS idx_msg_client ON message_log(client_id, kind, created_at);

-- Limite de requisições compartilhado entre instâncias serverless
CREATE TABLE IF NOT EXISTS rate_hits (key TEXT NOT NULL, at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_rate_key ON rate_hits(key, at);

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`;

const DEFAULT_SETTINGS = {
  shop_name: 'Barbearia DB',
  tagline: 'Construindo sua melhor versão',
  address: 'Santos • SP',
  phone: '5513981368024',
  whatsapp: '5513981368024',
  instagram: 'barbeariaoficial_db',
  logo: '/img/logo-db.svg',
  hours: JSON.stringify({
    0: { closed: true },
    1: { closed: false, open: '09:00', close: '20:00', break_start: '12:00', break_end: '13:00' },
    2: { closed: false, open: '09:00', close: '20:00', break_start: '12:00', break_end: '13:00' },
    3: { closed: false, open: '09:00', close: '20:00', break_start: '12:00', break_end: '13:00' },
    4: { closed: false, open: '09:00', close: '20:00', break_start: '12:00', break_end: '13:00' },
    5: { closed: false, open: '09:00', close: '20:00', break_start: '12:00', break_end: '13:00' },
    6: { closed: false, open: '09:00', close: '18:00', break_start: '', break_end: '' },
  }),
  slot_step_min: '30',
  booking_window_days: '30',
  min_lead_min: '60',
  auto_confirm: '0',
  client_change_min_hours: '3',
  late_tolerance_min: '10',
  inactive_days: '30',
  reactivation_cooldown_days: '15',
  send_window_start: '09:00',
  send_window_end: '20:00',
  tpl_confirmation: 'Olá, [nome]! Seu horário na Barbearia DB está registrado: [servico] com [profissional] em [data] às [horario]. Código: [codigo].',
  tpl_late: 'Olá, [nome]! Tudo bem? Estamos aguardando você na Barbearia DB. Seu horário estava marcado para [horario]. Você está a caminho?',
  tpl_reactivation: 'Fala, [nome]! Faz um tempinho que você não aparece por aqui. Que tal renovar o visual? A Barbearia DB está te esperando!',
};

// Cria tabelas e configurações na primeira requisição (idempotente)
let readyPromise;
function ensureReady() {
  if (!readyPromise) {
    readyPromise = (async () => {
      // Lock consultivo: várias instâncias frias podem iniciar ao mesmo tempo
      await tx(async (q) => {
        await q.get("SELECT pg_advisory_xact_lock(hashtext('db-schema')) x");
        for (const stmt of SCHEMA.split(';').map((s) => s.trim()).filter(Boolean)) await q.run(stmt);
        for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
          await q.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING', [k, String(v)]);
        }
      });
      // Proprietário inicial via variáveis de ambiente
      if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD && !(await db.get('SELECT 1 x FROM users LIMIT 1'))) {
        const { hashPassword } = require('./lib/auth');
        await db.run("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'owner') ON CONFLICT (email) DO NOTHING",
          [process.env.ADMIN_NAME || 'Proprietário', process.env.ADMIN_EMAIL.toLowerCase(), hashPassword(process.env.ADMIN_PASSWORD)]);
      }
      // Dados demonstrativos opcionais (SEED_DEMO=1) quando o banco está vazio
      if (process.env.SEED_DEMO === '1' && !(await db.get('SELECT 1 x FROM services LIMIT 1'))) {
        await require('./seed').seedDemo();
      } else if (!(await db.get('SELECT 1 x FROM gallery LIMIT 1'))) {
        await require('./seed').seedGallery(db);
      }
    })().catch((e) => { readyPromise = null; throw e; });
  }
  return readyPromise;
}

async function getSettings(q = db) {
  const out = {};
  for (const r of await q.all('SELECT key, value FROM settings')) out[r.key] = r.value;
  out.hours = JSON.parse(out.hours || '{}');
  return out;
}

module.exports = { db, tx, getSettings, ensureReady, DEFAULT_SETTINGS, NOW, nowPlus };
