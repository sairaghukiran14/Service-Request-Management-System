import { Router } from 'express';

export function createDashboardRouter(controller) {
  const router = Router();

  router.get('/', controller.getDashboard);

  return router;
}
