/**
 * Builds the Express application: middleware, routes and error handling.
 *
 * The database is passed in rather than imported, so tests can supply an
 * in-memory fake and the same app runs locally (server.js) and on Vercel
 * (api/index.js).
 */
import cors from 'cors';
import express from 'express';
import { createAuthController } from './controllers/authController.js';
import { createRequestController } from './controllers/requestController.js';
import { createUserController } from './controllers/userController.js';
import { createAuthenticate } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRequestRepository } from './repositories/requestRepository.js';
import { createUserRepository } from './repositories/userRepository.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createDashboardRouter } from './routes/dashboardRoutes.js';
import { createRequestRouter } from './routes/requestRoutes.js';
import { createUserRouter } from './routes/userRoutes.js';

/** Secrets shorter than this are easy to brute-force, so the app refuses to start. */
const MIN_JWT_SECRET_LENGTH = 32;

/**
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<any> }} db Postgres pool or test fake.
 * @param {{
 *   jwtSecret: string,
 *   corsOrigin?: string,
 *   userRepository?: ReturnType<typeof createUserRepository>,
 * }} options `userRepository` lets tests replace the SQL-backed user store.
 */
export function createApp(db, options) {
  const { jwtSecret, corsOrigin = '*' } = options ?? {};
  if (typeof jwtSecret !== 'string' || jwtSecret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be set to a random string of at least ${MIN_JWT_SECRET_LENGTH} characters`
    );
  }

  const app = express();

  app.use(
    cors({
      origin: corsOrigin,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );
  app.use(express.json({ limit: '100kb' }));

  // Wire up the layers: repository (SQL) -> controller (HTTP handlers) -> router.
  const requestRepository = createRequestRepository(db);
  const userRepository = options.userRepository ?? createUserRepository(db);
  const authenticate = createAuthenticate({ jwtSecret, userRepository });
  const requestController = createRequestController(requestRepository);

  // Public routes: no login needed.
  app.get('/', (_req, res) => {
    res.status(200).json({
      name: 'RMS REST API',
      status: 'ok',
      endpoints: [
        'POST /api/auth/login',
        'GET /api/auth/me',
        'POST /api/requests',
        'GET /api/requests',
        'GET /api/requests/:id',
        'PUT /api/requests/:id',
        'DELETE /api/requests/:id',
        'GET /api/dashboard',
        'GET /api/users',
        'POST /api/users',
        'DELETE /api/users/:id',
        'GET /health',
      ],
    });
  });

  app.get('/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.status(200).json({ status: 'ok', database: 'connected' });
  });

  app.use('/api/auth', createAuthRouter(createAuthController({ userRepository, jwtSecret }), authenticate));

  // Everything below requires a valid JWT; each router then checks permissions.
  app.use('/api/requests', authenticate, createRequestRouter(requestController));
  app.use('/api/dashboard', authenticate, createDashboardRouter(requestController));
  app.use('/api/users', authenticate, createUserRouter(createUserController({ userRepository })));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
