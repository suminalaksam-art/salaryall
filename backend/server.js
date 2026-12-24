import 'dotenv/config';
import { loadLocalEnv } from './config/env.js';
import { initDatabase } from './config/db.js';
import { ensureEnvConfiguredAdmin } from './controllers/authController.js';
import { createApiApp } from './app.js';

loadLocalEnv();

const PORT = Number(process.env.PORT || 5000);

async function start() {
  await initDatabase();
  await ensureEnvConfiguredAdmin();

  const app = createApiApp({ mountStandaloneRoot: true });
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[backend] SalaryAll API running on http://0.0.0.0:${PORT}`);
  });
}

start().catch((err) => {
  console.error('[backend] Failed to start server:', err);
  process.exit(1);
});
