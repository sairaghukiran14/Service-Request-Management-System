import { createApp } from '../src/app.js';
import { getConfig } from '../src/config/env.js';
import { createDatabase, initDatabase } from '../src/db/database.js';

let appPromise;

async function getApp() {
  if (!appPromise) {
    appPromise = (async () => {
      const config = getConfig();
      const db = createDatabase(config.databaseUrl);
      await initDatabase(db);
      return createApp(db, { corsOrigin: config.corsOrigin });
    })();
  }
  return appPromise;
}

export default async function handler(req, res) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    appPromise = undefined;
    console.error('Failed to handle request:', err);
    res.status(500).json({
      error: {
        code: 'SERVER_INITIALIZATION_ERROR',
        message: 'Failed to initialize backend service',
      },
    });
  }
}
