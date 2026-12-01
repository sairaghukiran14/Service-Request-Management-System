/**
 * Local entry point (`npm run dev` / `npm start`): starts an HTTP server and
 * closes the database pool cleanly on Ctrl+C or a termination signal.
 * On Vercel, api/index.js is used instead.
 */
import { bootstrap } from './bootstrap.js';

async function start() {
  const { app, db, config } = await bootstrap();

  const server = app.listen(config.port, config.host, () => {
    console.log(`RMS API server listening on http://${config.host}:${config.port}`);
  });

  // Stop accepting connections, let in-flight requests finish, then close the pool.
  function shutdown(signal) {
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
