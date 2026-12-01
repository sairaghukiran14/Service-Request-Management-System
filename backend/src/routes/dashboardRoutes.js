/**
 * Routes under /api/dashboard. Authentication is applied by app.js; any logged-in
 * role with `requests:read` may view the dashboard.
 *
 *   GET /api/dashboard  counts by status, priority and service type + 5 newest requests
 */
import { Router } from 'express';
import { PERMISSIONS } from '../auth/permissions.js';
import { requirePermission } from '../middleware/auth.js';

/**
 * @param {ReturnType<import('../controllers/requestController.js').createRequestController>} controller
 */
export function createDashboardRouter(controller) {
  const router = Router();

  router.get('/', requirePermission(PERMISSIONS.READ_REQUESTS), controller.getDashboard);

  return router;
}
