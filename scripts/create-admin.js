// Uso: npm run create-admin -- email@dominio.com "SenhaForte123" "Nome"
const { db, ensureReady } = require('../server/db');
const { hashPassword } = require('../server/lib/auth');
(async () => {
  const [emailArg, password, name = 'Proprietário'] = process.argv.slice(2);
  if (!emailArg || !password || password.length < 8) { console.error('Uso: npm run create-admin -- <email> <senha (mín. 8)> [nome]'); process.exit(1); }
  const email = emailArg.toLowerCase();
  await ensureReady();
  const ex = await db.get('SELECT id FROM users WHERE lower(email) = ?', [email]);
  if (ex) { await db.run("UPDATE users SET password_hash = ?, role = 'owner', active = 1 WHERE id = ?", [hashPassword(password), ex.id]); console.log('Senha atualizada para', email); }
  else { await db.run("INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, 'owner')", [name, email, hashPassword(password)]); console.log('Proprietário criado:', email); }
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
