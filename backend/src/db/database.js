import dns from 'node:dns';
import net from 'node:net';
import pg from 'pg';

const { Pool } = pg;

const SCHEMA_SQL = `
  CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    client_name TEXT NOT NULL,
    email TEXT NOT NULL,
    company_name TEXT NOT NULL,
    service_type TEXT NOT NULL CHECK (
      service_type IN (
        'Bookkeeping',
        'Payroll',
        'Tax Filing',
        'CFO Advisory',
        'Business Incorporation'
      )
    ),
    description TEXT NOT NULL,
    priority TEXT NOT NULL DEFAULT 'Medium' CHECK (priority IN ('Low', 'Medium', 'High')),
    status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'In Progress', 'Completed')),
    due_date TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );

  CREATE INDEX IF NOT EXISTS idx_requests_status ON requests (status);
  CREATE INDEX IF NOT EXISTS idx_requests_priority ON requests (priority);
  CREATE INDEX IF NOT EXISTS idx_requests_service_type ON requests (service_type);
  CREATE INDEX IF NOT EXISTS idx_requests_due_date ON requests (due_date);
  CREATE INDEX IF NOT EXISTS idx_requests_created_at ON requests (created_at DESC);
`;

const publicDns = new dns.Resolver({ timeout: 2000, tries: 1 });
publicDns.setServers(['8.8.8.8', '1.1.1.1']);

const dnsCache = new Map();
const DNS_CACHE_TTL_MS = 60_000;

function resilientLookup(hostname, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }

  const cached = dnsCache.get(hostname);
  if (cached && cached.expiresAt > Date.now()) {
    if (options?.all) {
      return callback(null, cached.addresses.map((address) => ({ address, family: 4 })));
    }
    return callback(null, cached.addresses[0], 4);
  }

  let settled = false;
  const finish = (err, address, family) => {
    if (settled) return;
    settled = true;
    clearTimeout(fallbackTimer);
    callback(err, address, family);
  };

  const resolvePublic = (osErr) => {
    publicDns.resolve4(hostname, (rErr, addresses) => {
      if (rErr || !addresses?.length) {
        return finish(osErr || rErr);
      }
      dnsCache.set(hostname, {
        addresses,
        expiresAt: Date.now() + DNS_CACHE_TTL_MS,
      });
      if (options?.all) {
        return finish(null, addresses.map((address) => ({ address, family: 4 })));
      }
      return finish(null, addresses[0], 4);
    });
  };

  const fallbackTimer = setTimeout(() => resolvePublic(null), 500);

  dns.lookup(hostname, options, (err, address, family) => {
    if (!err) {
      return finish(null, address, family);
    }
    resolvePublic(err);
  });
}

function createResilientSocket() {
  const socket = new net.Socket();
  const originalConnect = socket.connect.bind(socket);

  socket.connect = (port, host, ...rest) => {
    if (typeof port === 'object' && port !== null) {
      return originalConnect({ lookup: resilientLookup, ...port }, host, ...rest);
    }
    return originalConnect({ port, host, lookup: resilientLookup }, ...rest);
  };

  return socket;
}

/**
 * Creates a PostgreSQL connection pool for Neon Postgres.
 * @param {string} connectionString
 * @returns {pg.Pool}
 */
export function createDatabase(connectionString) {
  if (!connectionString) {
    throw new Error('NEON_POSTGRESS environment variable is required');
  }

  const url = new URL(connectionString);
  const sslMode = url.searchParams.get('sslmode');
  const useSsl = sslMode !== 'disable';

  return new Pool({
    host: url.hostname,
    port: Number(url.port) || 5432,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    ssl: useSsl ? { rejectUnauthorized: true, servername: url.hostname } : false,
    stream: createResilientSocket,
  });
}

/**
 * Ensures the requests table uses SERVICE-XXXXXXXX text IDs and indexes exist.
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<unknown> }} db
 */
export async function initDatabase(db) {
  await db.query(SCHEMA_SQL);
}
