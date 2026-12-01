import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({
  path: path.resolve(import.meta.dirname, '../../.env'),
});

export function getConfig() {
  return {
    host: process.env.HOST || '0.0.0.0',
    port: Number(process.env.PORT) || 5001,
    databaseUrl: process.env.NEON_POSTGRESS || '',
    corsOrigin: process.env.CORS_ORIGIN || '*',
  };
}
