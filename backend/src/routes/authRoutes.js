/**
 * Routes under /api/auth.
 *
 *   POST /api/auth/login  public: exchange email + password for a JWT
 *   GET  /api/auth/me     logged in: the current user and their permissions
 */
import { Router } from 'express';

/**
 * @param {ReturnType<import('../controllers/authController.js').createAuthController>} controller
 * @param {import('express').RequestHandler} authenticate Middleware that requires a valid JWT.
 */
export function createAuthRouter(controller, authenticate) {
  const router = Router();

  router.post('/login', controller.login);
  router.get('/me', authenticate, controller.me);

  return router;
}
