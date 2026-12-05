const crypto = require('node:crypto');
const { db, NOW, nowPlus } = require('../db');
const { HttpError, sha256 } = require('./util');

const COOKIE = 'db_session';
const SESSION_DAYS = 7;
const SECURE = process.env.NODE_ENV === 'production' || !!process.env.VERCEL;

function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(pw, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}
function verifyPassword(pw, stored) {
  const [alg, saltHex, keyHex] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const key = crypto.scryptSync(pw, Buffer.from(saltHex, 'hex'), 64, { N: 16384, r: 8, p: 1 });
  const exp = Buffer.from(keyHex, 'hex');
  return exp.length === key.length && crypto.timingSafeEqual(exp, key);
}

// Permissões por papel. Profissional (barber) NÃO acessa financeiro nem configurações.
const PERMS = {
  owner: ['dashboard', 'finance', 'agenda', 'agenda_all', 'clients', 'catalog', 'notifications', 'settings', 'users'],
  manager: ['dashboard', 'finance', 'agenda', 'agenda_all', 'clients', 'catalog', 'notifications'],
  barber: ['agenda', 'clients', 'notifications'],
};

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  await db.run(`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ${nowPlus(SESSION_DAYS + ' days')})`, [sha256(token), userId]);
  return token;
}
function setCookie(res, token) {
  res.cookie(COOKIE, token, { httpOnly: true, sameSite: 'strict', secure: SECURE, maxAge: SESSION_DAYS * 864e5, path: '/' });
}
function parseCookies(header = '') {
  const out = {};
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

async function loadUser(req) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (!token) return null;
  const u = await db.get(`SELECT u.id, u.name, u.email, u.role, u.barber_id FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ${NOW} AND u.active = 1`, [sha256(token)]);
  if (u) u.perms = PERMS[u.role] || [];
  return u || null;
}

async function requireAuth(req, res, next) {
  const u = await loadUser(req);
  if (!u) throw new HttpError(401, 'Sessão expirada. Faça login novamente.');
  req.user = u;
  next();
}
const requirePerm = (perm) => (req, res, next) => {
  if (!req.user?.perms.includes(perm)) return next(new HttpError(403, 'Sem permissão para esta área.'));
  next();
};

// Limite de requisições guardado no banco (funciona entre instâncias serverless)
const rateLimit = (name, max, windowMs) => async (req, res, next) => {
  const key = `${name}:${req.ip}`;
  const now = Date.now();
  await db.run('DELETE FROM rate_hits WHERE key = ? AND at < ?', [key, now - windowMs]);
  const { n } = await db.get('SELECT COUNT(*)::int n FROM rate_hits WHERE key = ?', [key]);
  if (n >= max) throw new HttpError(429, 'Muitas tentativas. Aguarde alguns minutos.');
  await db.run('INSERT INTO rate_hits (key, at) VALUES (?, ?)', [key, now]);
  next();
};

async function logout(req, res) {
  const token = parseCookies(req.headers.cookie)[COOKIE];
  if (token) await db.run('DELETE FROM sessions WHERE token_hash = ?', [sha256(token)]);
  res.clearCookie(COOKIE, { path: '/' });
}

module.exports = { hashPassword, verifyPassword, createSession, setCookie, requireAuth, requirePerm, rateLimit, logout, PERMS };
