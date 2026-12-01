/**
 * Route handlers for /api/users: admin-only user account management.
 * Permission checks happen in the router (routes/userRoutes.js).
 */
import { hashPassword } from '../auth/password.js';
import { ConflictError, NotFoundError, ValidationError } from '../utils/errors.js';
import { parseUserId, validateCreateUser } from '../validators/userValidator.js';

/**
 * @param {{ userRepository: ReturnType<import('../repositories/userRepository.js').createUserRepository> }} deps
 */
export function createUserController({ userRepository }) {
  return {
    /** GET /api/users: all users (without password hashes). */
    async listUsers(_req, res) {
      const users = await userRepository.findAll();
      res.status(200).json({ data: users });
    },

    /** POST /api/users with `{ name, email, password, role }`. Returns 201 or 409. */
    async createUser(req, res) {
      const { name, email, password, role } = validateCreateUser(req.body);

      // Checked up front for a clear message; the UNIQUE constraint on users.email
      // still protects against two requests racing each other.
      if (await userRepository.findByEmailWithPassword(email)) {
        throw new ConflictError(`A user with email ${email} already exists`);
      }

      const passwordHash = await hashPassword(password);
      const created = await userRepository.create({ name, email, role, passwordHash });
      res.status(201).json({ data: created });
    },

    /**
     * DELETE /api/users/:id. Admins cannot delete their own account, which also
     * guarantees at least one admin always remains.
     */
    async deleteUser(req, res) {
      const id = parseUserId(req.params.id);
      if (id === req.user.id) {
        throw new ValidationError('You cannot delete your own account', [
          { field: 'id', message: 'Choose a different user to delete' },
        ]);
      }

      const deleted = await userRepository.deleteById(id);
      if (!deleted) {
        throw new NotFoundError(`User with id ${id} not found`);
      }
      res.status(200).json({ message: 'User deleted successfully', id });
    },
  };
}
