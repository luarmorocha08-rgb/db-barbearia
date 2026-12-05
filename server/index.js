// Servidor local (desenvolvimento). Na Vercel o app roda como função em api/index.js.
const app = require('./app');
const { ensureReady } = require('./db');
const { dailyMaintenance } = require('./lib/notify');

const PORT = Number(process.env.PORT) || 3000;
ensureReady().then(() => {
  app.listen(PORT, () => console.log(`Barbearia DB rodando em http://localhost:${PORT}  (painel: /admin)`));
  const run = () => dailyMaintenance().catch((e) => console.error('Manutenção falhou:', e.message));
  run();
  setInterval(run, 60 * 60_000);
}).catch((e) => { console.error(e); process.exit(1); });
