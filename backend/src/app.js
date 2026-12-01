import cors from 'cors';
import express from 'express';
import { createRequestController } from './controllers/requestController.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { createRequestRepository } from './repositories/requestRepository.js';
import { createDashboardRouter } from './routes/dashboardRoutes.js';
import { createRequestRouter } from './routes/requestRoutes.js';

/**
 * Builds the Express application with an injected Postgres pool/client.
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<any> }} db
 * @param {{ corsOrigin?: string }} [options]
 */
export function createApp(db, options = {}) {
  const app = express();
  const corsOrigin = options.corsOrigin || '*';

  app.use(
    cors({
      origin: corsOrigin,
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );
  app.use(express.json({ limit: '100kb' }));

  const repository = createRequestRepository(db);
  const controller = createRequestController(repository);

  app.get('/', (_req, res) => {
    res.status(200).json({
      name: 'RMS REST API',
      status: 'ok',
      endpoints: [
        'POST /api/requests',
        'GET /api/requests',
        'GET /api/requests/:id',
        'PUT /api/requests/:id',
        'DELETE /api/requests/:id',
        'GET /api/dashboard',
        'GET /health',
      ],
    });
  });

  app.get('/health', async (_req, res) => {
    await db.query('SELECT 1');
    res.status(200).json({ status: 'ok', database: 'connected' });
  });

  app.use('/api/requests', createRequestRouter(controller));
  app.use('/api/dashboard', createDashboardRouter(controller));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
