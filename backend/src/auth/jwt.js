/**
 * Minimal JSON Web Token (JWT) support using HS256 (HMAC-SHA256).
 *
 * Implemented with Node's crypto module instead of a library because the API only
 * needs to sign and verify its own tokens with one shared secret. Verification
 * pins the algorithm to HS256, so tokens claiming `alg: none` or another algorithm
 * are rejected.
 */
import crypto from 'node:crypto';
import { UnauthorizedError } from '../utils/errors.js';

/** How long a login stays valid: 8 hours, roughly one working day. */
export const DEFAULT_TOKEN_TTL_SECONDS = 8 * 60 * 60;

const HEADER = { alg: 'HS256', typ: 'JWT' };

/** Encodes a JSON value as unpadded base64url, as the JWT spec requires. */
function encodeSegment(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

/** Returns the base64url HMAC-SHA256 signature of `header.payload`. */
function sign(data, secret) {
  return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

/**
 * Creates a signed token. `iat` (issued at) and `exp` (expiry) are added
 * automatically, in seconds since the Unix epoch.
 * @param {Record<string, unknown>} claims e.g. `{ sub: userId, role: 'admin' }`
 * @param {string} secret
 * @param {{ expiresInSeconds?: number, now?: number }} [options] `now` is for tests.
 * @returns {string}
 */
export function signToken(claims, secret, options = {}) {
  const issuedAt = Math.floor((options.now ?? Date.now()) / 1000);
  const payload = {
    ...claims,
    iat: issuedAt,
    exp: issuedAt + (options.expiresInSeconds ?? DEFAULT_TOKEN_TTL_SECONDS),
  };

  const unsigned = `${encodeSegment(HEADER)}.${encodeSegment(payload)}`;
  return `${unsigned}.${sign(unsigned, secret)}`;
}

/**
 * Verifies a token's signature, algorithm and expiry and returns its payload.
 * @param {string} token
 * @param {string} secret
 * @param {{ now?: number }} [options] `now` is for tests.
 * @returns {Record<string, any>}
 * @throws {UnauthorizedError} If the token is malformed, tampered with or expired.
 */
export function verifyToken(token, secret, options = {}) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3) {
    throw new UnauthorizedError('Invalid authentication token');
  }

  const [headerSegment, payloadSegment, signature] = parts;
  const expected = Buffer.from(sign(`${headerSegment}.${payloadSegment}`, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
    throw new UnauthorizedError('Invalid authentication token');
  }

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(headerSegment, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadSegment, 'base64url').toString('utf8'));
  } catch {
    throw new UnauthorizedError('Invalid authentication token');
  }

  if (header?.alg !== 'HS256') {
    throw new UnauthorizedError('Invalid authentication token');
  }

  const nowSeconds = Math.floor((options.now ?? Date.now()) / 1000);
  if (typeof payload?.exp !== 'number' || payload.exp <= nowSeconds) {
    throw new UnauthorizedError('Session expired, please log in again', 'TOKEN_EXPIRED');
  }

  return payload;
}
