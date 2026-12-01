/**
 * Route handlers for /api/auth: logging in and fetching the current user.
 */
import { signToken } from '../auth/jwt.js';
import { DUMMY_PASSWORD_HASH, verifyPassword } from '../auth/password.js';
import { permissionsFor } from '../auth/permissions.js';
import { UnauthorizedError } from '../utils/errors.js';
import { validateLogin } from '../validators/userValidator.js';

/**
 * Adds the role's permission list to a public user record. The frontend uses
 * `permissions` to decide which buttons to show.
 * @param {{ role: string }} user
 */
export function toSessionUser(user) {
  return { ...user, permissions: permissionsFor(user.role) };
}

/**
 * @param {{
 *   userRepository: ReturnType<import('../repositories/userRepository.js').createUserRepository>,
 *   jwtSecret: string,
 * }} deps
 */
export function createAuthController({ userRepository, jwtSecret }) {
  return {
    /**
     * POST /api/auth/login with `{ email, password }`.
     * Returns 200 `{ data: { token, user } }`, or 401 for any wrong credential.
     */
    async login(req, res) {
      const { email, password } = validateLogin(req.body);
      const user = await userRepository.findByEmailWithPassword(email);

      // Always run a hash check, even for unknown emails, and return the same
      // message either way, so the response does not reveal which emails exist.
      const passwordOk = await verifyPassword(
        password,
        user?.password_hash ?? DUMMY_PASSWORD_HASH
      );
      if (!user || !passwordOk) {
        throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
      }

      const { password_hash: _omit, ...publicUser } = user;
      const token = signToken({ sub: publicUser.id, role: publicUser.role }, jwtSecret);
      res.status(200).json({ data: { token, user: toSessionUser(publicUser) } });
    },

    /** GET /api/auth/me: the logged-in user (set by the authenticate middleware). */
    async me(req, res) {
      res.status(200).json({ data: toSessionUser(req.user) });
    },
  };
}
