/**
 * Password hashing helpers built on Node's built-in scrypt (no extra dependency).
 *
 * Stored format: `scrypt$<salt hex>$<derived key hex>`. The algorithm name is kept
 * in the string so the format can be upgraded later without breaking old hashes.
 */
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);

const KEY_LENGTH = 64;
const SALT_BYTES = 16;

/**
 * Hashes a plain-text password with a random salt.
 * @param {string} password
 * @returns {Promise<string>} Hash string safe to store in the database.
 */
export async function hashPassword(password) {
  const salt = crypto.randomBytes(SALT_BYTES).toString('hex');
  const derived = await scrypt(password, salt, KEY_LENGTH);
  return `scrypt$${salt}$${derived.toString('hex')}`;
}

/**
 * Checks a plain-text password against a stored hash in constant time.
 * Returns false (never throws) for malformed hashes so callers can treat it as
 * "wrong password".
 * @param {string} password
 * @param {string} storedHash
 * @returns {Promise<boolean>}
 */
export async function verifyPassword(password, storedHash) {
  const [algorithm, salt, keyHex] = String(storedHash).split('$');
  if (algorithm !== 'scrypt' || !salt || !keyHex) {
    return false;
  }

  const expected = Buffer.from(keyHex, 'hex');
  const derived = await scrypt(password, salt, expected.length);
  return expected.length === derived.length && crypto.timingSafeEqual(expected, derived);
}

/**
 * A valid hash of a random password. Login runs verifyPassword against it when the
 * email is unknown, so "unknown email" and "wrong password" take the same time and
 * an attacker cannot use response timing to discover which emails exist.
 */
export const DUMMY_PASSWORD_HASH = await hashPassword(crypto.randomUUID());
