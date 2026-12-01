import crypto from 'node:crypto';

/**
 * Generates a unique request number prefixed with SERVICE- and 8 digits derived from a UUID.
 * Example: SERVICE-48291034
 */
export function generateRequestNumber() {
  const hex = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const digits = String(Number.parseInt(hex, 16) % 100_000_000).padStart(8, '0');
  return `SERVICE-${digits}`;
}
