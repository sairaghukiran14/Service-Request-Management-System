/**
 * Routes under /api/users. Every route requires the `users:manage` permission
 * (admins only). Authentication is applied by app.js before this router.
 */
import { Router } from 'express';
import { PERMISSIONS } from '../auth/permissions.js';
import { requirePermission } from '../middleware/auth.js';

/**
 * @param {ReturnType<import('../controllers/userController.js').createUserController>} controller
 */
export function createUserRouter(controller) {
  const router = Router();

  router.use(requirePermission(PERMISSIONS.MANAGE_USERS));
  router.get('/', controller.listUsers);
  router.post('/', controller.createUser);
  router.delete('/:id', controller.deleteUser);

  return router;
}
