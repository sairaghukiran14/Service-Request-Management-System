/**
 * Generates the human-friendly request IDs used as the requests table's primary key.
 */
import crypto from 'node:crypto';

/**
 * Generates a random request number: SERVICE- followed by 8 digits taken from a
 * random UUID. Example: SERVICE-48291034.
 *
 * With 100 million possible numbers, collisions are rare but possible, so
 * requestRepository.create retries with a new number if the insert hits a
 * duplicate key.
 */
export function generateRequestNumber() {
  const hex = crypto.randomUUID().replace(/-/g, '').slice(0, 12);
  const digits = String(Number.parseInt(hex, 16) % 100_000_000).padStart(8, '0');
  return `SERVICE-${digits}`;
}
