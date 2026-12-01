/**
 * API tests for the RMS backend. They run against the real Express app with two
 * in-memory fakes instead of Postgres:
 *
 * - createMockPostgresDb: understands the exact SQL the requests repository sends
 *   (matched by prefix/regex). If you change a query and see
 *   "Unhandled SQL in test mock", update the matching branch here.
 * - createInMemoryUserRepository: stands in for the users repository.
 *
 * Most tests log in as an admin first (see `api`); the "Authentication & roles"
 * section covers 401/403 behaviour for each role.
 *
 * Run with: npm test
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { signToken, verifyToken } from '../src/auth/jwt.js';
import { hashPassword, verifyPassword } from '../src/auth/password.js';
import { ensureAdminUser } from '../src/auth/bootstrapAdmin.js';

/** Test-only signing secret (any string of 32+ characters). */
const JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';
/** Test-only password shared by the seeded accounts below. */
const TEST_PASSWORD = 'correct-horse-battery';

/**
 * Lightweight in-memory Postgres-style query runner for unit/API tests.
 * Verifies parameterized ($1, $2, ...) SQL execution without touching live Neon data.
 */
function createMockPostgresDb() {
  let seq = 1;
  let rows = [];
  const queryLog = [];

  function matchesFilters(row, sql, params) {
    const condMatches = [...sql.matchAll(/(\w+)\s*=\s*\$(\d+)/g)];
    for (const [, col, idxStr] of condMatches) {
      if (col === 'id') continue;
      if (row[col] !== params[Number(idxStr) - 1]) return false;
    }

    const likeMatch = sql.match(/ILIKE\s+\$(\d+)/);
    if (likeMatch) {
      const raw = String(params[Number(likeMatch[1]) - 1]);
      const term = raw.slice(1, -1).replace(/\\([%_\\])/g, '$1').toLowerCase();
      const haystack = [
        row.id,
        row.client_name,
        row.email,
        row.company_name,
        row.description,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(term)) return false;
    }

    return true;
  }

  return {
    queryLog,
    async query(sql, params = []) {
      queryLog.push({ sql, params });
      const normalized = sql.replace(/\s+/g, ' ').trim();

      if (normalized === 'SELECT 1') {
        return { rows: [{ '?column?': 1 }], rowCount: 1 };
      }

      if (normalized.startsWith('INSERT INTO requests')) {
        const now = new Date().toISOString();
        const record = {
          _seq: seq++,
          id: params[0],
          client_name: params[1],
          email: params[2],
          company_name: params[3],
          service_type: params[4],
          description: params[5],
          priority: params[6],
          status: params[7],
          due_date: params[8],
          created_at: now,
          updated_at: now,
        };
        rows.push(record);
        const { _seq: _, ...publicRecord } = record;
        return { rows: [publicRecord], rowCount: 1 };
      }

      if (normalized.startsWith('SELECT COUNT(*)::int AS total FROM requests')) {
        const filtered = rows.filter((r) => matchesFilters(r, normalized, params));
        return { rows: [{ total: filtered.length }], rowCount: 1 };
      }

      if (normalized.startsWith('SELECT * FROM requests WHERE id = $1')) {
        const found = rows.find((r) => r.id === params[0]);
        if (!found) return { rows: [], rowCount: 0 };
        const { _seq: _, ...publicFound } = found;
        return { rows: [publicFound], rowCount: 1 };
      }

      if (normalized.startsWith('SELECT * FROM requests')) {
        // Mirror the repository's ORDER BY: due date (either direction) when asked,
        // otherwise newest first. Ties fall back to newest first.
        const dueDateOrder = normalized.match(/ORDER BY due_date (ASC|DESC)/);
        const filtered = rows
          .filter((r) => matchesFilters(r, normalized, params))
          .sort((a, b) => {
            if (dueDateOrder && a.due_date !== b.due_date) {
              const cmp = a.due_date < b.due_date ? -1 : 1;
              return dueDateOrder[1] === 'ASC' ? cmp : -cmp;
            }
            return b._seq - a._seq;
          });
        const offset = params.length >= 2 ? Number(params[params.length - 1]) : 0;
        const limit = params.length >= 2 ? Number(params[params.length - 2]) : 5;
        const page = filtered.slice(offset, offset + limit).map(({ _seq: _, ...rest }) => rest);
        return { rows: page, rowCount: page.length };
      }

      if (normalized.startsWith('UPDATE requests SET')) {
        const id = params[params.length - 1];
        const target = rows.find((r) => r.id === id);
        if (!target) return { rows: [], rowCount: 0 };

        const setPart = normalized.slice(
          'UPDATE requests SET '.length,
          normalized.indexOf(' WHERE id =')
        );
        for (const clause of setPart.split(',').map((s) => s.trim())) {
          const m = clause.match(/^(\w+)\s*=\s*\$(\d+)$/);
          if (m) {
            target[m[1]] = params[Number(m[2]) - 1];
          }
        }
        target.updated_at = new Date().toISOString();
        const { _seq: _, ...publicTarget } = target;
        return { rows: [publicTarget], rowCount: 1 };
      }

      if (normalized.startsWith('DELETE FROM requests WHERE id = $1')) {
        const before = rows.length;
        rows = rows.filter((r) => r.id !== params[0]);
        return { rows: [], rowCount: before - rows.length };
      }

      if (normalized.includes('AS "totalRequests"')) {
        const countWhere = (key, val) => rows.filter((r) => r[key] === val).length;
        return {
          rows: [
            {
              totalRequests: rows.length,
              status_pending: countWhere('status', 'Pending'),
              status_in_progress: countWhere('status', 'In Progress'),
              status_completed: countWhere('status', 'Completed'),
              priority_low: countWhere('priority', 'Low'),
              priority_medium: countWhere('priority', 'Medium'),
              priority_high: countWhere('priority', 'High'),
              service_bookkeeping: countWhere('service_type', 'Bookkeeping'),
              service_payroll: countWhere('service_type', 'Payroll'),
              service_tax_filing: countWhere('service_type', 'Tax Filing'),
              service_cfo_advisory: countWhere('service_type', 'CFO Advisory'),
              service_business_incorporation: countWhere(
                'service_type',
                'Business Incorporation'
              ),
            },
          ],
          rowCount: 1,
        };
      }

      throw new Error(`Unhandled SQL in test mock: ${normalized}`);
    },
  };
}

/**
 * In-memory replacement for repositories/userRepository.js with the same methods.
 */
function createInMemoryUserRepository() {
  const users = [];
  const toPublic = ({ password_hash: _omit, ...user }) => user;

  return {
    users,
    async findByEmailWithPassword(email) {
      return users.find((u) => u.email === email) ?? null;
    },
    async findById(id) {
      const user = users.find((u) => u.id === id);
      return user ? toPublic(user) : null;
    },
    async findAll() {
      return users.map(toPublic);
    },
    async count() {
      return users.length;
    },
    async create({ name, email, role, passwordHash }) {
      const user = {
        id: crypto.randomUUID(),
        name,
        email,
        role,
        password_hash: passwordHash,
        created_at: new Date().toISOString(),
      };
      users.push(user);
      return toPublic(user);
    },
    async deleteById(id) {
      const index = users.findIndex((u) => u.id === id);
      if (index === -1) return false;
      users.splice(index, 1);
      return true;
    },
  };
}

/** Hashing is slow on purpose, so hash the shared test password only once. */
const testPasswordHash = await hashPassword(TEST_PASSWORD);

/** Adds one user per role to the repository and returns them keyed by role. */
async function seedUsers(userRepository) {
  const seeded = {};
  for (const role of ['admin', 'staff', 'viewer']) {
    seeded[role] = await userRepository.create({
      name: `${role} user`,
      email: `${role}@rms.test`,
      role,
      passwordHash: testPasswordHash,
    });
  }
  return seeded;
}

const validPayload = {
  client_name: 'Alice Johnson',
  email: 'alice@acmecorp.com',
  company_name: 'Acme Corp',
  service_type: 'Bookkeeping',
  description: 'Monthly bookkeeping reconciliation for Q4.',
  due_date: '2026-12-15',
};

describe('RMS REST API', () => {
  let db;
  let app;
  let userRepository;
  let users;
  let tokens;

  /**
   * supertest client that sends the given role's token on every request:
   * `api().get(url)` acts as admin, `api('viewer').get(url)` as a viewer.
   */
  function api(role = 'admin') {
    const auth = (req) => req.set('Authorization', `Bearer ${tokens[role]}`);
    return {
      get: (url) => auth(request(app).get(url)),
      post: (url) => auth(request(app).post(url)),
      put: (url) => auth(request(app).put(url)),
      delete: (url) => auth(request(app).delete(url)),
    };
  }

  beforeEach(async () => {
    db = createMockPostgresDb();
    userRepository = createInMemoryUserRepository();
    users = await seedUsers(userRepository);
    app = createApp(db, { jwtSecret: JWT_SECRET, userRepository });

    tokens = {};
    for (const role of Object.keys(users)) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: `${role}@rms.test`, password: TEST_PASSWORD });
      tokens[role] = res.body.data.token;
    }
  });

  describe('POST /api/requests', () => {
    it('creates a request with default Priority and Status and returns 201', async () => {
      const res = await api()
        .post('/api/requests')
        .send({
          ...validPayload,
          client_name: '  Alice Johnson  ',
          email: '  ALICE@AcmeCorp.com ',
        });

      assert.equal(res.status, 201);
      assert.match(res.body.data.id, /^SERVICE-\d{8}$/);
      assert.equal(res.body.data.client_name, 'Alice Johnson');
      assert.equal(res.body.data.email, 'alice@acmecorp.com');
      assert.equal(res.body.data.priority, 'Medium');
      assert.equal(res.body.data.status, 'Pending');
    });

    it('normalizes service_type, priority, and status case-insensitively', async () => {
      const res = await api().post('/api/requests').send({
        client_name: 'Bob Smith',
        email: 'bob@example.com',
        company_name: 'Beta LLC',
        service_type: 'cfo advisory',
        description: 'Quarterly financial modeling and cash flow review.',
        priority: 'high',
        status: 'in progress',
        due_date: '2026-12-20',
      });

      assert.equal(res.status, 201);
      assert.equal(res.body.data.service_type, 'CFO Advisory');
      assert.equal(res.body.data.priority, 'High');
      assert.equal(res.body.data.status, 'In Progress');
    });

    it('returns 400 when required fields or enums or due_date are invalid', async () => {
      const res = await api().post('/api/requests').send({
        client_name: 'A',
        email: 'not-an-email',
        company_name: 'X',
        service_type: 'Consulting',
        description: 'No',
        priority: 'Urgent',
        status: 'Archived',
        due_date: '2026-02-30',
      });

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      assert.equal(res.body.error.details.length, 8);
    });

    it('returns 400 on malformed JSON body', async () => {
      const res = await api()
        .post('/api/requests')
        .set('Content-Type', 'application/json')
        .send('{"client_name": "broken"');

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INVALID_JSON');
    });
  });

  describe('GET /api/requests', () => {
    it('returns paginated and filtered requests', async () => {
      await api().post('/api/requests').send({
        ...validPayload,
        service_type: 'Payroll',
        priority: 'Low',
        status: 'Pending',
      });
      await api().post('/api/requests').send({
        client_name: 'Bob Smith',
        email: 'bob@globex.com',
        company_name: 'Globex Inc',
        service_type: 'Tax Filing',
        description: 'Annual corporate tax return preparation.',
        priority: 'High',
        status: 'In Progress',
        due_date: '2026-12-31',
      });

      const allRes = await api().get('/api/requests');
      assert.equal(allRes.status, 200);
      assert.equal(allRes.body.data.length, 2);
      assert.equal(allRes.body.meta.total, 2);

      const filteredRes = await api().get(
        '/api/requests?status=in%20progress&priority=high&service_type=tax%20filing'
      );
      assert.equal(filteredRes.status, 200);
      assert.equal(filteredRes.body.data.length, 1);
      assert.equal(filteredRes.body.data[0].company_name, 'Globex Inc');

      const searchRes = await api().get('/api/requests?search=Acme');
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.data.length, 1);
      assert.equal(searchRes.body.data[0].client_name, 'Alice Johnson');
    });

    it('uses parameterized $n queries instead of string interpolation', async () => {
      const injection = "'; DROP TABLE requests; --";
      await api().post('/api/requests').send({
        ...validPayload,
        company_name: injection,
      });

      const res = await api().get(
        `/api/requests?search=${encodeURIComponent(injection)}`
      );
      assert.equal(res.status, 200);
      assert.equal(res.body.data.length, 1);
      assert.equal(res.body.data[0].company_name, injection);

      for (const entry of db.queryLog) {
        assert.equal(entry.sql.includes(injection), false);
      }
    });

    it('returns 400 for invalid query parameters', async () => {
      const res = await api().get(
        '/api/requests?status=bad&service_type=invalid&limit=0&offset=-2'
      );
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    });
  });

  describe('GET /api/requests/:id', () => {
    it('returns a specific request by id', async () => {
      const created = await api().post('/api/requests').send(validPayload);
      const res = await api().get(`/api/requests/${created.body.data.id}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.company_name, 'Acme Corp');
    });

    it('returns 404 when request does not exist', async () => {
      const res = await api().get('/api/requests/SERVICE-99999999');
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, 'NOT_FOUND');
    });

    it('returns 400 when id does not match SERVICE-XXXXXXXX format', async () => {
      for (const badId of ['abc', '0', '123', 'SERVICE-123', 'SERVICE-123456789']) {
        const res = await api().get(`/api/requests/${badId}`);
        assert.equal(res.status, 400);
        assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      }
    });
  });

  describe('PUT /api/requests/:id', () => {
    it('updates an existing request and returns 200', async () => {
      const created = await api().post('/api/requests').send(validPayload);
      const res = await api()
        .put(`/api/requests/${created.body.data.id}`)
        .send({
          status: 'Completed',
          priority: 'High',
          service_type: 'Business Incorporation',
          due_date: '2026-12-28',
        });

      assert.equal(res.status, 200);
      assert.equal(res.body.data.status, 'Completed');
      assert.equal(res.body.data.priority, 'High');
      assert.equal(res.body.data.service_type, 'Business Incorporation');
      assert.equal(res.body.data.due_date, '2026-12-28');
    });

    it('returns 400 on empty update body or invalid fields', async () => {
      const created = await api().post('/api/requests').send(validPayload);

      const emptyRes = await api()
        .put(`/api/requests/${created.body.data.id}`)
        .send({});
      assert.equal(emptyRes.status, 400);

      const invalidRes = await api()
        .put(`/api/requests/${created.body.data.id}`)
        .send({ status: 'Archived', due_date: '15-12-2026' });
      assert.equal(invalidRes.status, 400);
    });

    it('returns 404 when updating a non-existent request', async () => {
      const res = await api()
        .put('/api/requests/SERVICE-99999999')
        .send({ status: 'Completed' });
      assert.equal(res.status, 404);
    });
  });

  describe('DELETE /api/requests/:id', () => {
    it('deletes an existing request and returns 200', async () => {
      const created = await api().post('/api/requests').send(validPayload);
      const deleteRes = await api().delete(`/api/requests/${created.body.data.id}`);
      assert.equal(deleteRes.status, 200);
      assert.equal(deleteRes.body.id, created.body.data.id);

      const getRes = await api().get(`/api/requests/${created.body.data.id}`);
      assert.equal(getRes.status, 404);
    });

    it('returns 404 when deleting a non-existent request', async () => {
      const res = await api().delete('/api/requests/SERVICE-99999999');
      assert.equal(res.status, 404);
    });

    it('returns 400 when deleting with an invalid id', async () => {
      const res = await api().delete('/api/requests/not-a-number');
      assert.equal(res.status, 400);
    });
  });

  describe('GET /api/dashboard', () => {
    it('returns zero counts and empty recentRequests when no requests exist', async () => {
      const res = await api().get('/api/dashboard');
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.data, {
        totalRequests: 0,
        byStatus: { Pending: 0, 'In Progress': 0, Completed: 0 },
        byPriority: { Low: 0, Medium: 0, High: 0 },
        byServiceType: {
          Bookkeeping: 0,
          Payroll: 0,
          'Tax Filing': 0,
          'CFO Advisory': 0,
          'Business Incorporation': 0,
        },
        recentRequests: [],
      });
    });

    it('returns accurate status, priority, service type counts, and recentRequests after mutations', async () => {
      const r1 = await api().post('/api/requests').send({
        ...validPayload,
        service_type: 'Bookkeeping',
        priority: 'High',
        status: 'Pending',
      });
      await api().post('/api/requests').send({
        ...validPayload,
        client_name: 'User Two',
        service_type: 'Payroll',
        priority: 'Low',
        status: 'In Progress',
      });
      await api().post('/api/requests').send({
        ...validPayload,
        client_name: 'User Three',
        service_type: 'CFO Advisory',
        priority: 'Medium',
        status: 'Pending',
      });

      await api()
        .put(`/api/requests/${r1.body.data.id}`)
        .send({ status: 'Completed' });

      const res = await api().get('/api/dashboard');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.totalRequests, 3);
      assert.deepEqual(res.body.data.byStatus, {
        Pending: 1,
        'In Progress': 1,
        Completed: 1,
      });
      assert.deepEqual(res.body.data.byPriority, {
        Low: 1,
        Medium: 1,
        High: 1,
      });
      assert.deepEqual(res.body.data.byServiceType, {
        Bookkeeping: 1,
        Payroll: 1,
        'Tax Filing': 0,
        'CFO Advisory': 1,
        'Business Incorporation': 0,
      });
      assert.equal(res.body.data.recentRequests.length, 3);
      assert.equal(res.body.data.recentRequests[0].client_name, 'User Three');
    });
  });

  describe('Public access, health & unknown routes', () => {
    it('returns API metadata on /, public CORS header, 200 on /health, and 404 JSON on unknown routes', async () => {
      const rootRes = await request(app)
        .get('/')
        .set('Origin', 'https://example.com');
      assert.equal(rootRes.status, 200);
      assert.equal(rootRes.headers['access-control-allow-origin'], '*');
      assert.equal(rootRes.body.status, 'ok');
      assert.ok(Array.isArray(rootRes.body.endpoints));

      const healthRes = await request(app).get('/health');
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.body.status, 'ok');

      const notFoundRes = await request(app).get('/api/unknown');
      assert.equal(notFoundRes.status, 404);
      assert.equal(notFoundRes.body.error.code, 'ROUTE_NOT_FOUND');
    });
  });
  describe('Sorting by due date', () => {
    /** Creates three requests whose due dates are deliberately out of order. */
    async function createWithDueDates() {
      for (const [client_name, due_date] of [
        ['Middle Due', '2026-06-15'],
        ['Latest Due', '2026-12-31'],
        ['Earliest Due', '2026-01-05'],
      ]) {
        const res = await api().post('/api/requests').send({ ...validPayload, client_name, due_date });
        assert.equal(res.status, 201);
      }
    }

    it('sorts ascending (soonest first) by default when sort_by=due_date', async () => {
      await createWithDueDates();
      const res = await api().get('/api/requests?sort_by=due_date');
      assert.equal(res.status, 200);
      assert.deepEqual(
        res.body.data.map((r) => r.client_name),
        ['Earliest Due', 'Middle Due', 'Latest Due']
      );
      assert.equal(res.body.meta.sort_by, 'due_date');
      assert.equal(res.body.meta.order, 'asc');
      assert.ok(db.queryLog.some((q) => q.sql.includes('ORDER BY due_date ASC')));
    });

    it('sorts descending when order=desc', async () => {
      await createWithDueDates();
      const res = await api().get('/api/requests?sort_by=due_date&order=desc');
      assert.equal(res.status, 200);
      assert.deepEqual(
        res.body.data.map((r) => r.client_name),
        ['Latest Due', 'Middle Due', 'Earliest Due']
      );
    });

    it('defaults to newest first and reports it in meta', async () => {
      await createWithDueDates();
      const res = await api().get('/api/requests');
      assert.equal(res.body.data[0].client_name, 'Earliest Due');
      assert.equal(res.body.meta.sort_by, 'created_at');
      assert.equal(res.body.meta.order, 'desc');
    });

    it('rejects unknown sort fields and directions with 400', async () => {
      const res = await api().get('/api/requests?sort_by=client_name;DROP&order=sideways');
      assert.equal(res.status, 400);
      assert.deepEqual(
        res.body.error.details.map((d) => d.field),
        ['sort_by', 'order']
      );
    });
  });

  describe('Authentication', () => {
    it('logs in with valid credentials and returns a token plus the user and permissions', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: '  STAFF@rms.test ', password: TEST_PASSWORD });
      assert.equal(res.status, 200);
      assert.equal(typeof res.body.data.token, 'string');
      assert.equal(res.body.data.user.email, 'staff@rms.test');
      assert.equal(res.body.data.user.role, 'staff');
      assert.deepEqual(res.body.data.user.permissions, [
        'requests:read',
        'requests:create',
        'requests:update',
      ]);
      assert.equal('password_hash' in res.body.data.user, false);
    });

    it('returns the same 401 for a wrong password and an unknown email', async () => {
      const wrongPassword = await request(app)
        .post('/api/auth/login')
        .send({ email: 'admin@rms.test', password: 'not-the-password' });
      const unknownEmail = await request(app)
        .post('/api/auth/login')
        .send({ email: 'nobody@rms.test', password: TEST_PASSWORD });

      for (const res of [wrongPassword, unknownEmail]) {
        assert.equal(res.status, 401);
        assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
        assert.equal(res.body.error.message, 'Invalid email or password');
      }
    });

    it('returns 400 when login fields are missing', async () => {
      const res = await request(app).post('/api/auth/login').send({});
      assert.equal(res.status, 400);
      assert.deepEqual(
        res.body.error.details.map((d) => d.field),
        ['email', 'password']
      );
    });

    it('GET /api/auth/me returns the logged-in user', async () => {
      const res = await api('viewer').get('/api/auth/me');
      assert.equal(res.status, 200);
      assert.equal(res.body.data.email, 'viewer@rms.test');
      assert.deepEqual(res.body.data.permissions, ['requests:read']);
    });

    it('returns 401 for protected routes without a token', async () => {
      for (const url of ['/api/requests', '/api/dashboard', '/api/users', '/api/auth/me']) {
        const res = await request(app).get(url);
        assert.equal(res.status, 401, url);
        assert.equal(res.body.error.code, 'UNAUTHORIZED');
      }
    });

    it('returns 401 for tampered, wrongly signed, or expired tokens', async () => {
      const [header, , signature] = tokens.admin.split('.');
      const forgedPayload = Buffer.from(
        JSON.stringify({ sub: users.viewer.id, role: 'admin', exp: 9_999_999_999 })
      ).toString('base64url');

      const badTokens = [
        'not-a-jwt',
        `${header}.${forgedPayload}.${signature}`,
        signToken({ sub: users.admin.id }, 'a-different-secret-that-is-32-chars-long'),
        signToken({ sub: users.admin.id }, JWT_SECRET, { now: Date.now() - 9 * 60 * 60 * 1000 }),
      ];
      for (const token of badTokens) {
        const res = await request(app)
          .get('/api/requests')
          .set('Authorization', `Bearer ${token}`);
        assert.equal(res.status, 401);
      }
    });

    it('rejects a valid token once its user has been deleted', async () => {
      await userRepository.deleteById(users.staff.id);
      const res = await api('staff').get('/api/requests');
      assert.equal(res.status, 401);
    });

    it('refuses to build the app without a strong JWT secret', () => {
      assert.throws(() => createApp(db, {}), /JWT_SECRET/);
      assert.throws(() => createApp(db, { jwtSecret: 'short' }), /JWT_SECRET/);
    });
  });

  describe('Role-based access control', () => {
    it('lets a viewer read but not create, update, or delete requests', async () => {
      const created = await api().post('/api/requests').send(validPayload);
      const id = created.body.data.id;

      assert.equal((await api('viewer').get('/api/requests')).status, 200);
      assert.equal((await api('viewer').get(`/api/requests/${id}`)).status, 200);
      assert.equal((await api('viewer').get('/api/dashboard')).status, 200);

      const writes = [
        await api('viewer').post('/api/requests').send(validPayload),
        await api('viewer').put(`/api/requests/${id}`).send({ status: 'Completed' }),
        await api('viewer').delete(`/api/requests/${id}`),
      ];
      for (const res of writes) {
        assert.equal(res.status, 403);
        assert.equal(res.body.error.code, 'FORBIDDEN');
      }
    });

    it('lets staff create and update requests but not delete them', async () => {
      const created = await api('staff').post('/api/requests').send(validPayload);
      assert.equal(created.status, 201);
      const id = created.body.data.id;

      const updated = await api('staff').put(`/api/requests/${id}`).send({ status: 'Completed' });
      assert.equal(updated.status, 200);

      const deleted = await api('staff').delete(`/api/requests/${id}`);
      assert.equal(deleted.status, 403);
    });

    it('checks the role stored in the database, not the one in the token', async () => {
      userRepository.users.find((u) => u.id === users.admin.id).role = 'viewer';
      const res = await api('admin').post('/api/requests').send(validPayload);
      assert.equal(res.status, 403);
    });
  });

  describe('User management (/api/users)', () => {
    const newUser = {
      name: 'New Staff',
      email: 'new.staff@rms.test',
      password: 'another-long-password',
      role: 'staff',
    };

    it('lets an admin list and create users, never returning password hashes', async () => {
      const created = await api().post('/api/users').send(newUser);
      assert.equal(created.status, 201);
      assert.equal(created.body.data.email, 'new.staff@rms.test');
      assert.equal('password_hash' in created.body.data, false);

      const login = await request(app)
        .post('/api/auth/login')
        .send({ email: newUser.email, password: newUser.password });
      assert.equal(login.status, 200);
      assert.equal(login.body.data.user.role, 'staff');

      const list = await api().get('/api/users');
      assert.equal(list.status, 200);
      assert.equal(list.body.data.length, 4);
      assert.ok(list.body.data.every((u) => !('password_hash' in u)));
    });

    it('returns 409 for a duplicate email and 400 for invalid fields', async () => {
      const duplicate = await api().post('/api/users').send({ ...newUser, email: 'STAFF@rms.test' });
      assert.equal(duplicate.status, 409);

      const invalid = await api().post('/api/users').send({
        name: 'X',
        email: 'nope',
        password: 'short',
        role: 'superuser',
      });
      assert.equal(invalid.status, 400);
      assert.deepEqual(
        invalid.body.error.details.map((d) => d.field),
        ['name', 'email', 'role', 'password']
      );
    });

    it('lets an admin delete another user but not themselves', async () => {
      const self = await api().delete(`/api/users/${users.admin.id}`);
      assert.equal(self.status, 400);

      const other = await api().delete(`/api/users/${users.viewer.id}`);
      assert.equal(other.status, 200);

      const again = await api().delete(`/api/users/${users.viewer.id}`);
      assert.equal(again.status, 404);

      const badId = await api().delete('/api/users/not-a-uuid');
      assert.equal(badId.status, 400);
    });

    it('forbids staff and viewers from managing users', async () => {
      for (const role of ['staff', 'viewer']) {
        assert.equal((await api(role).get('/api/users')).status, 403);
        assert.equal((await api(role).post('/api/users').send(newUser)).status, 403);
      }
    });
  });
});

describe('Auth helpers', () => {
  it('signs and verifies a token round trip', () => {
    const token = signToken({ sub: 'user-1', role: 'admin' }, JWT_SECRET);
    const payload = verifyToken(token, JWT_SECRET);
    assert.equal(payload.sub, 'user-1');
    assert.equal(payload.exp - payload.iat, 8 * 60 * 60);
  });

  it('rejects tokens that use a different algorithm, such as alg: none', () => {
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'x', exp: 9_999_999_999 })).toString('base64url');
    assert.throws(() => verifyToken(`${header}.${payload}.`, JWT_SECRET), /Invalid/);
  });

  it('hashes passwords with a random salt and verifies them', async () => {
    const first = await hashPassword('s3cret-password');
    const second = await hashPassword('s3cret-password');
    assert.notEqual(first, second);
    assert.equal(await verifyPassword('s3cret-password', first), true);
    assert.equal(await verifyPassword('wrong-password', first), false);
    assert.equal(await verifyPassword('anything', 'garbage'), false);
  });

  it('creates the first admin only when no users exist and credentials are configured', async () => {
    const repo = createInMemoryUserRepository();
    const admin = { email: 'Boss@RMS.test', password: TEST_PASSWORD, name: 'Boss' };

    assert.equal(await ensureAdminUser(repo, { email: '', password: '' }), 'skipped-not-configured');
    assert.equal(await ensureAdminUser(repo, admin), 'created');
    assert.equal(repo.users[0].email, 'boss@rms.test');
    assert.equal(repo.users[0].role, 'admin');
    assert.equal(await ensureAdminUser(repo, admin), 'skipped-existing-users');
    assert.equal(repo.users.length, 1);
  });
});
