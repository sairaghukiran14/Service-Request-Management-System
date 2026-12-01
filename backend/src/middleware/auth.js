/**
 * Authentication and authorization middleware.
 *
 * - authenticate: requires a valid `Authorization: Bearer <JWT>` header and sets
 *   `req.user` to the current user record.
 * - requirePermission: lets the request through only if `req.user`'s role grants
 *   the given permission (see auth/permissions.js).
 */
import { hasPermission } from '../auth/permissions.js';
import { verifyToken } from '../auth/jwt.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

/**
 * Builds the authentication middleware.
 *
 * The user is re-loaded from the database on every request instead of trusting the
 * role stored in the token. That way a deleted user or a changed role takes effect
 * immediately rather than when the token expires.
 *
 * @param {{ jwtSecret: string, userRepository: { findById: (id: string) => Promise<any> } }} deps
 */
export function createAuthenticate({ jwtSecret, userRepository }) {
  return async function authenticate(req, _res, next) {
    const header = req.get('authorization') || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new UnauthorizedError('Authentication required');
    }

    const payload = verifyToken(token, jwtSecret);
    const user = await userRepository.findById(String(payload.sub));
    if (!user) {
      throw new UnauthorizedError('User account no longer exists');
    }

    req.user = user;
    next();
  };
}

/**
 * Builds middleware that rejects the request with 403 unless the logged-in user's
 * role grants `permission`. Must run after `authenticate`.
 * @param {string} permission e.g. `requests:delete`
 */
export function requirePermission(permission) {
  return function checkPermission(req, _res, next) {
    if (!req.user || !hasPermission(req.user.role, permission)) {
      throw new ForbiddenError();
    }
    next();
  };
}
