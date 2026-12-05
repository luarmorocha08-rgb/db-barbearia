// Uso: npm run seed  (ou npm run seed:force para recriar os dados demonstrativos)
const { ensureReady } = require('../server/db');
const { seedDemo } = require('../server/seed');
(async () => {
  await ensureReady();
  const done = await seedDemo({ force: process.argv.includes('--force') });
  console.log(done ? 'Dados demonstrativos criados.' : 'Banco já possui dados. Use --force para recriar os dados demonstrativos.');
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
