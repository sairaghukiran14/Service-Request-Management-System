/**
 * Creates the first admin account so a fresh database is usable.
 *
 * Runs at startup. It does nothing if any user already exists, so changing
 * ADMIN_EMAIL or ADMIN_PASSWORD later does not create a second admin or reset a
 * password. After the first login, create other users from the Users page.
 */
import { hashPassword } from './password.js';

/**
 * @param {ReturnType<import('../repositories/userRepository.js').createUserRepository>} userRepository
 * @param {{ email?: string, password?: string, name?: string }} admin Values from config.
 * @returns {Promise<'created' | 'skipped-existing-users' | 'skipped-not-configured'>}
 */
export async function ensureAdminUser(userRepository, admin) {
  if ((await userRepository.count()) > 0) {
    return 'skipped-existing-users';
  }

  if (!admin.email || !admin.password) {
    console.warn(
      'No users exist yet. Set ADMIN_EMAIL and ADMIN_PASSWORD to create the first admin account.'
    );
    return 'skipped-not-configured';
  }

  await userRepository.create({
    name: admin.name || 'Administrator',
    email: admin.email.trim().toLowerCase(),
    role: 'admin',
    passwordHash: await hashPassword(admin.password),
  });
  console.log(`Created initial admin user ${admin.email}`);
  return 'created';
}
