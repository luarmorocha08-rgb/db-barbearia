// App Express — usado tanto localmente (server/index.js) quanto como função da Vercel (api/index.js).
const path = require('node:path');
const express = require('express');
const { ensureReady } = require('./db');
const { HttpError } = require('./lib/util');
const { dailyMaintenance } = require('./lib/notify');
const ST = require('./lib/storage');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const CSP = "default-src 'self'; img-src 'self' data: blob: https://*.public.blob.vercel-storage.com; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'";
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Content-Security-Policy', CSP);
  next();
});

// Tarefa diária (Vercel Cron envia Authorization: Bearer <CRON_SECRET>)
app.get('/api/cron/daily', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) throw new HttpError(401, 'Não autorizado');
  await ensureReady();
  await dailyMaintenance();
  res.json({ ok: true });
});

// Diagnóstico de implantação: mostra só o que está configurado (nunca valores)
app.get('/api/health', async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const t = Date.now();
  const out = {
    env: { DATABASE_URL: !!(process.env.DATABASE_URL || process.env.POSTGRES_URL), BLOB_READ_WRITE_TOKEN: !!process.env.BLOB_READ_WRITE_TOKEN,
      ADMIN_EMAIL: !!process.env.ADMIN_EMAIL, ADMIN_PASSWORD: !!process.env.ADMIN_PASSWORD, CRON_SECRET: !!process.env.CRON_SECRET },
    region: process.env.VERCEL_REGION || null,
  };
  try { await ensureReady(); out.database = 'ok'; }
  catch (e) { out.database = 'erro'; out.error_code = e.code || (/DATABASE_URL/.test(e.message) ? 'SEM_DATABASE_URL' : /timeout/i.test(e.message) ? 'TIMEOUT' : 'DESCONHECIDO'); }
  out.ms = Date.now() - t;
  res.status(out.database === 'ok' ? 200 : 503).json(out);
});

app.use(express.json({ limit: '200kb' }));
// Escritas na API: apenas JSON/multipart e mesma origem (bloqueia formulários de outros sites)
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const ct = req.headers['content-type'] || '';
    if (req.method !== 'DELETE' && !ct.startsWith('application/json') && !ct.startsWith('multipart/form-data')) return next(new HttpError(415, 'Tipo de conteúdo não suportado'));
    const origin = req.headers.origin;
    const host = req.headers['x-forwarded-host'] || req.headers.host;
    try { if (origin && new URL(origin).host !== host) return next(new HttpError(403, 'Origem não permitida')); }
    catch { return next(new HttpError(403, 'Origem não permitida')); }
  }
  next();
});
app.use('/api', async (req, res, next) => { await ensureReady(); next(); });
app.use('/api/public', require('./routes/public'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api', (req, res, next) => next(new HttpError(404, 'Rota não encontrada')));

// Arquivos estáticos (na Vercel quem serve é a CDN a partir de public/)
if (!process.env.VERCEL) {
  const pub = path.join(__dirname, '..', 'public');
  app.use('/uploads/public', express.static(path.join(ST.LOCAL_DIR, 'public'), { maxAge: '7d' }));
  app.use(express.static(pub, { extensions: ['html'] }));
  app.get(['/admin', '/admin/'], (req, res) => res.sendFile(path.join(pub, 'admin', 'index.html')));
}

app.use((err, req, res, next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') err = new HttpError(400, 'Arquivo muito grande (máx. 4 MB)');
  if (err?.type === 'entity.parse.failed') err = new HttpError(400, 'JSON inválido');
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  if (res.headersSent) return res.end();
  if (req.path.startsWith('/api')) return res.status(status).json({ error: status >= 500 ? 'Erro interno. Tente novamente.' : err.message });
  res.status(status).send(status === 404 ? 'Página não encontrada' : 'Erro');
});

module.exports = app;
