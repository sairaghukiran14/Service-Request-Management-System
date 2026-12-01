/**
 * Vercel serverless entry point. vercel.json rewrites every path to this function.
 *
 * The app (and its database pool) is built once per warm function instance and
 * reused across requests. If startup fails, the cached promise is cleared so the
 * next request tries again instead of failing forever.
 */
import { bootstrap } from '../src/bootstrap.js';

let appPromise;

async function getApp() {
  if (!appPromise) {
    appPromise = bootstrap().then(({ app }) => app);
  }
  return appPromise;
}

/**
 * @param {import('http').IncomingMessage} req
 * @param {import('http').ServerResponse & { status: Function, json: Function }} res
 */
export default async function handler(req, res) {
  try {
    const app = await getApp();
    return app(req, res);
  } catch (err) {
    appPromise = undefined;
    console.error('Failed to initialize backend service:', err);
    res.status(500).json({
      error: {
        code: 'SERVER_INITIALIZATION_ERROR',
        message: 'Failed to initialize backend service',
      },
    });
  }
}
