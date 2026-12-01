import { createApp } from './app.js';
import { getConfig } from './config/env.js';
import { createDatabase, initDatabase } from './db/database.js';

async function start() {
  const config = getConfig();
  const db = createDatabase(config.databaseUrl);

  await initDatabase(db);

  const app = createApp(db, { corsOrigin: config.corsOrigin });
  const server = app.listen(config.port, config.host, () => {
    console.log(`RMS API server listening on http://${config.host}:${config.port}`);
  });

  async function shutdown(signal) {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await db.end();
      process.exit(0);
    });
  }

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
