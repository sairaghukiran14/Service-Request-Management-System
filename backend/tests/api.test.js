import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import request from 'supertest';
import { createApp } from '../src/app.js';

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
        const filtered = rows
          .filter((r) => matchesFilters(r, normalized, params))
          .sort((a, b) => b._seq - a._seq);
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

  beforeEach(() => {
    db = createMockPostgresDb();
    app = createApp(db);
  });

  describe('POST /api/requests', () => {
    it('creates a request with default Priority and Status and returns 201', async () => {
      const res = await request(app)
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
      const res = await request(app).post('/api/requests').send({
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
      const res = await request(app).post('/api/requests').send({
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
      const res = await request(app)
        .post('/api/requests')
        .set('Content-Type', 'application/json')
        .send('{"client_name": "broken"');

      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'INVALID_JSON');
    });
  });

  describe('GET /api/requests', () => {
    it('returns paginated and filtered requests', async () => {
      await request(app).post('/api/requests').send({
        ...validPayload,
        service_type: 'Payroll',
        priority: 'Low',
        status: 'Pending',
      });
      await request(app).post('/api/requests').send({
        client_name: 'Bob Smith',
        email: 'bob@globex.com',
        company_name: 'Globex Inc',
        service_type: 'Tax Filing',
        description: 'Annual corporate tax return preparation.',
        priority: 'High',
        status: 'In Progress',
        due_date: '2026-12-31',
      });

      const allRes = await request(app).get('/api/requests');
      assert.equal(allRes.status, 200);
      assert.equal(allRes.body.data.length, 2);
      assert.equal(allRes.body.meta.total, 2);

      const filteredRes = await request(app).get(
        '/api/requests?status=in%20progress&priority=high&service_type=tax%20filing'
      );
      assert.equal(filteredRes.status, 200);
      assert.equal(filteredRes.body.data.length, 1);
      assert.equal(filteredRes.body.data[0].company_name, 'Globex Inc');

      const searchRes = await request(app).get('/api/requests?search=Acme');
      assert.equal(searchRes.status, 200);
      assert.equal(searchRes.body.data.length, 1);
      assert.equal(searchRes.body.data[0].client_name, 'Alice Johnson');
    });

    it('uses parameterized $n queries instead of string interpolation', async () => {
      const injection = "'; DROP TABLE requests; --";
      await request(app).post('/api/requests').send({
        ...validPayload,
        company_name: injection,
      });

      const res = await request(app).get(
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
      const res = await request(app).get(
        '/api/requests?status=bad&service_type=invalid&limit=0&offset=-2'
      );
      assert.equal(res.status, 400);
      assert.equal(res.body.error.code, 'VALIDATION_ERROR');
    });
  });

  describe('GET /api/requests/:id', () => {
    it('returns a specific request by id', async () => {
      const created = await request(app).post('/api/requests').send(validPayload);
      const res = await request(app).get(`/api/requests/${created.body.data.id}`);
      assert.equal(res.status, 200);
      assert.equal(res.body.data.company_name, 'Acme Corp');
    });

    it('returns 404 when request does not exist', async () => {
      const res = await request(app).get('/api/requests/SERVICE-99999999');
      assert.equal(res.status, 404);
      assert.equal(res.body.error.code, 'NOT_FOUND');
    });

    it('returns 400 when id does not match SERVICE-XXXXXXXX format', async () => {
      for (const badId of ['abc', '0', '123', 'SERVICE-123', 'SERVICE-123456789']) {
        const res = await request(app).get(`/api/requests/${badId}`);
        assert.equal(res.status, 400);
        assert.equal(res.body.error.code, 'VALIDATION_ERROR');
      }
    });
  });

  describe('PUT /api/requests/:id', () => {
    it('updates an existing request and returns 200', async () => {
      const created = await request(app).post('/api/requests').send(validPayload);
      const res = await request(app)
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
      const created = await request(app).post('/api/requests').send(validPayload);

      const emptyRes = await request(app)
        .put(`/api/requests/${created.body.data.id}`)
        .send({});
      assert.equal(emptyRes.status, 400);

      const invalidRes = await request(app)
        .put(`/api/requests/${created.body.data.id}`)
        .send({ status: 'Archived', due_date: '15-12-2026' });
      assert.equal(invalidRes.status, 400);
    });

    it('returns 404 when updating a non-existent request', async () => {
      const res = await request(app)
        .put('/api/requests/SERVICE-99999999')
        .send({ status: 'Completed' });
      assert.equal(res.status, 404);
    });
  });

  describe('DELETE /api/requests/:id', () => {
    it('deletes an existing request and returns 200', async () => {
      const created = await request(app).post('/api/requests').send(validPayload);
      const deleteRes = await request(app).delete(`/api/requests/${created.body.data.id}`);
      assert.equal(deleteRes.status, 200);
      assert.equal(deleteRes.body.id, created.body.data.id);

      const getRes = await request(app).get(`/api/requests/${created.body.data.id}`);
      assert.equal(getRes.status, 404);
    });

    it('returns 404 when deleting a non-existent request', async () => {
      const res = await request(app).delete('/api/requests/SERVICE-99999999');
      assert.equal(res.status, 404);
    });

    it('returns 400 when deleting with an invalid id', async () => {
      const res = await request(app).delete('/api/requests/not-a-number');
      assert.equal(res.status, 400);
    });
  });

  describe('GET /api/dashboard', () => {
    it('returns zero counts and empty recentRequests when no requests exist', async () => {
      const res = await request(app).get('/api/dashboard');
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
      const r1 = await request(app).post('/api/requests').send({
        ...validPayload,
        service_type: 'Bookkeeping',
        priority: 'High',
        status: 'Pending',
      });
      await request(app).post('/api/requests').send({
        ...validPayload,
        client_name: 'User Two',
        service_type: 'Payroll',
        priority: 'Low',
        status: 'In Progress',
      });
      await request(app).post('/api/requests').send({
        ...validPayload,
        client_name: 'User Three',
        service_type: 'CFO Advisory',
        priority: 'Medium',
        status: 'Pending',
      });

      await request(app)
        .put(`/api/requests/${r1.body.data.id}`)
        .send({ status: 'Completed' });

      const res = await request(app).get('/api/dashboard');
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
});
