/**
 * Shared startup sequence used by both entry points (server.js for local runs and
 * api/index.js for Vercel): read config, connect to Postgres, create tables,
 * create the first admin if needed, then build the Express app.
 */
import { createApp } from './app.js';
import { ensureAdminUser } from './auth/bootstrapAdmin.js';
import { getConfig } from './config/env.js';
import { createDatabase, initDatabase } from './db/database.js';
import { createUserRepository } from './repositories/userRepository.js';

/**
 * @returns {Promise<{ app: import('express').Express, db: import('pg').Pool, config: ReturnType<typeof getConfig> }>}
 */
export async function bootstrap() {
  const config = getConfig();
  const db = createDatabase(config.databaseUrl);

  await initDatabase(db);
  await ensureAdminUser(createUserRepository(db), config.admin);

  const app = createApp(db, { corsOrigin: config.corsOrigin, jwtSecret: config.jwtSecret });
  return { app, db, config };
}
