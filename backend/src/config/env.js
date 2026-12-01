/**
 * Reads configuration from environment variables. Locally they come from
 * backend/.env (loaded below); on Vercel they come from the project settings.
 * See .env.example for the full list.
 */
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({
  path: path.resolve(import.meta.dirname, '../../.env'),
});

/**
 * @returns {{
 *   host: string, port: number, databaseUrl: string, corsOrigin: string,
 *   jwtSecret: string, admin: { email: string, password: string, name: string },
 * }}
 */
export function getConfig() {
  return {
    host: process.env.HOST || '0.0.0.0',
    port: Number(process.env.PORT) || 5001,
    databaseUrl: process.env.NEON_POSTGRESS || '',
    corsOrigin: process.env.CORS_ORIGIN || '*',
    // Secret used to sign login tokens. Changing it logs everyone out.
    jwtSecret: process.env.JWT_SECRET || '',
    // Only used to create the first admin when the users table is empty.
    admin: {
      email: process.env.ADMIN_EMAIL || '',
      password: process.env.ADMIN_PASSWORD || '',
      name: process.env.ADMIN_NAME || 'Administrator',
    },
  };
}
