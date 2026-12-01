import { generateRequestNumber } from '../utils/requestNumber.js';

const ALLOWED_UPDATE_COLUMNS = new Set([
  'client_name',
  'email',
  'company_name',
  'service_type',
  'description',
  'priority',
  'status',
  'due_date',
]);

function escapeLikePattern(term) {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Creates a repository using parameterized PostgreSQL queries ($1, $2, ...).
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[], rowCount: number }> }} db
 */
export function createRequestRepository(db) {
  return {
    async create(data) {
      const maxAttempts = 3;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const id = generateRequestNumber();
        try {
          const { rows } = await db.query(
            `
              INSERT INTO requests (
                id,
                client_name,
                email,
                company_name,
                service_type,
                description,
                priority,
                status,
                due_date
              )
              VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
              RETURNING *
            `,
            [
              id,
              data.client_name,
              data.email,
              data.company_name,
              data.service_type,
              data.description,
              data.priority,
              data.status,
              data.due_date,
            ]
          );
          return rows[0];
        } catch (err) {
          if (err?.code === '23505' && attempt < maxAttempts - 1) {
            continue;
          }
          throw err;
        }
      }
    },

    async findAll(filters = {}) {
      const conditions = [];
      const params = [];

      if (filters.status) {
        params.push(filters.status);
        conditions.push(`status = $${params.length}`);
      }
      if (filters.priority) {
        params.push(filters.priority);
        conditions.push(`priority = $${params.length}`);
      }
      if (filters.service_type) {
        params.push(filters.service_type);
        conditions.push(`service_type = $${params.length}`);
      }
      if (filters.search) {
        params.push(`%${escapeLikePattern(filters.search)}%`);
        const p = `$${params.length}`;
        conditions.push(
          `(id ILIKE ${p} ESCAPE '\\' OR client_name ILIKE ${p} ESCAPE '\\' OR email ILIKE ${p} ESCAPE '\\' OR company_name ILIKE ${p} ESCAPE '\\' OR description ILIKE ${p} ESCAPE '\\')`
        );
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const limit = filters.limit ?? 50;
      const offset = filters.offset ?? 0;

      const countResult = await db.query(
        `SELECT COUNT(*)::int AS total FROM requests ${whereClause}`,
        params
      );
      const total = countResult.rows[0]?.total ?? 0;

      const listParams = [...params, limit, offset];
      const limitParam = `$${params.length + 1}`;
      const offsetParam = `$${params.length + 2}`;

      const listResult = await db.query(
        `SELECT * FROM requests ${whereClause} ORDER BY created_at DESC, id DESC LIMIT ${limitParam} OFFSET ${offsetParam}`,
        listParams
      );

      return { items: listResult.rows, total, limit, offset };
    },

    async findById(id) {
      const { rows } = await db.query('SELECT * FROM requests WHERE id = $1', [id]);
      return rows[0] ?? null;
    },

    async update(id, updates) {
      const setClauses = [];
      const params = [];

      for (const [column, value] of Object.entries(updates)) {
        if (!ALLOWED_UPDATE_COLUMNS.has(column)) {
          continue;
        }
        params.push(value);
        setClauses.push(`${column} = $${params.length}`);
      }

      if (setClauses.length === 0) {
        return this.findById(id);
      }

      setClauses.push('updated_at = NOW()');
      params.push(id);
      const idParam = `$${params.length}`;

      const { rows } = await db.query(
        `UPDATE requests SET ${setClauses.join(', ')} WHERE id = ${idParam} RETURNING *`,
        params
      );
      return rows[0] ?? null;
    },

    async deleteById(id) {
      const result = await db.query('DELETE FROM requests WHERE id = $1', [id]);
      return result.rowCount > 0;
    },

    async getDashboardCounts() {
      const [countsResult, recentResult] = await Promise.all([
        db.query(`
          SELECT
            COUNT(*)::int AS "totalRequests",
            COALESCE(SUM(CASE WHEN status = 'Pending' THEN 1 ELSE 0 END), 0)::int AS status_pending,
            COALESCE(SUM(CASE WHEN status = 'In Progress' THEN 1 ELSE 0 END), 0)::int AS status_in_progress,
            COALESCE(SUM(CASE WHEN status = 'Completed' THEN 1 ELSE 0 END), 0)::int AS status_completed,
            COALESCE(SUM(CASE WHEN priority = 'Low' THEN 1 ELSE 0 END), 0)::int AS priority_low,
            COALESCE(SUM(CASE WHEN priority = 'Medium' THEN 1 ELSE 0 END), 0)::int AS priority_medium,
            COALESCE(SUM(CASE WHEN priority = 'High' THEN 1 ELSE 0 END), 0)::int AS priority_high,
            COALESCE(SUM(CASE WHEN service_type = 'Bookkeeping' THEN 1 ELSE 0 END), 0)::int AS service_bookkeeping,
            COALESCE(SUM(CASE WHEN service_type = 'Payroll' THEN 1 ELSE 0 END), 0)::int AS service_payroll,
            COALESCE(SUM(CASE WHEN service_type = 'Tax Filing' THEN 1 ELSE 0 END), 0)::int AS service_tax_filing,
            COALESCE(SUM(CASE WHEN service_type = 'CFO Advisory' THEN 1 ELSE 0 END), 0)::int AS service_cfo_advisory,
            COALESCE(SUM(CASE WHEN service_type = 'Business Incorporation' THEN 1 ELSE 0 END), 0)::int AS service_business_incorporation
          FROM requests
        `),
        db.query(
          'SELECT * FROM requests ORDER BY created_at DESC, id DESC LIMIT 5'
        ),
      ]);

      const row = countsResult.rows[0];
      return {
        totalRequests: row.totalRequests,
        byStatus: {
          Pending: row.status_pending,
          'In Progress': row.status_in_progress,
          Completed: row.status_completed,
        },
        byPriority: {
          Low: row.priority_low,
          Medium: row.priority_medium,
          High: row.priority_high,
        },
        byServiceType: {
          Bookkeeping: row.service_bookkeeping,
          Payroll: row.service_payroll,
          'Tax Filing': row.service_tax_filing,
          'CFO Advisory': row.service_cfo_advisory,
          'Business Incorporation': row.service_business_incorporation,
        },
        recentRequests: recentResult.rows,
      };
    },
  };
}
