/**
 * Routes under /api/requests. Authentication is applied by app.js before this
 * router; each route then checks the permission its action needs:
 *
 *   POST   /            requests:create  (admin, staff)
 *   GET    /            requests:read    (everyone logged in)
 *   GET    /:id         requests:read
 *   PUT    /:id         requests:update  (admin, staff)
 *   DELETE /:id         requests:delete  (admin only)
 */
import { Router } from 'express';
import { PERMISSIONS } from '../auth/permissions.js';
import { requirePermission } from '../middleware/auth.js';

/**
 * @param {ReturnType<import('../controllers/requestController.js').createRequestController>} controller
 */
export function createRequestRouter(controller) {
  const router = Router();

  router.post('/', requirePermission(PERMISSIONS.CREATE_REQUESTS), controller.createRequest);
  router.get('/', requirePermission(PERMISSIONS.READ_REQUESTS), controller.getAllRequests);
  router.get('/:id', requirePermission(PERMISSIONS.READ_REQUESTS), controller.getRequestById);
  router.put('/:id', requirePermission(PERMISSIONS.UPDATE_REQUESTS), controller.updateRequest);
  router.delete('/:id', requirePermission(PERMISSIONS.DELETE_REQUESTS), controller.deleteRequest);

  return router;
}
