/**
 * PostgreSQL (Neon) connection pool and schema setup.
 *
 * - createDatabase: builds a `pg` Pool from the NEON_POSTGRESS connection string.
 * - initDatabase: creates the tables and indexes if they do not exist yet. It is
 *   safe to run on every startup.
 */
import dns from 'node:dns';
import net from 'node:net';
import pg from 'pg';

const { Pool } = pg;

/**
 * Database schema. The allowed values in the CHECK constraints must match
 * validators/requestValidator.js and auth/permissions.js.
 *
 * - requests: one row per client service request. `id` is a SERVICE-XXXXXXXX string
 *   generated in utils/requestNumber.js. `due_date` is stored as YYYY-MM-DD text.
 * - users: login accounts. `password_hash` is an scrypt hash (auth/password.js),
 *   never the password itself. `role` controls permissions.
 */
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

  CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'viewer' CHECK (role IN ('admin', 'staff', 'viewer')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  );
`;

// ---------------------------------------------------------------------------
// DNS fallback
//
// Some local networks fail to resolve Neon's hostnames. The lookup below tries the
// operating system's resolver first and, if it errors or takes longer than 500 ms,
// asks public DNS servers (Google 8.8.8.8, Cloudflare 1.1.1.1) instead. Results
// from public DNS are cached for 60 seconds. Only IPv4 addresses are returned.
//
// If you see connection problems, this is a good place to start: log inside
// resilientLookup to see which resolver answered and with what address.
// ---------------------------------------------------------------------------

const publicDns = new dns.Resolver({ timeout: 2000, tries: 1 });
publicDns.setServers(['8.8.8.8', '1.1.1.1']);

const dnsCache = new Map();
const DNS_CACHE_TTL_MS = 60_000;

/**
 * Drop-in replacement for `dns.lookup` with the public-DNS fallback described above.
 * Has the same callback signature, including the `{ all: true }` option.
 */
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

  // The OS lookup and the fallback can both answer; only the first answer is used.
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

/**
 * Socket factory for `pg`: a normal TCP socket whose connect() uses resilientLookup
 * for DNS resolution.
 */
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
 * Creates a PostgreSQL connection pool for Neon Postgres. TLS is on (with
 * certificate checks) unless the URL has `sslmode=disable`, e.g. for a local database.
 * @param {string} connectionString e.g. postgresql://user:pass@host/db?sslmode=require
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
 * Creates the `requests` and `users` tables and indexes if they are missing.
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<unknown> }} db
 */
export async function initDatabase(db) {
  await db.query(SCHEMA_SQL);
}
