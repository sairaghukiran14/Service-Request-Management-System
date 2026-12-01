/**
 * Data access for the `requests` table.
 *
 * Every value from the client goes in as a $n parameter. The only parts of SQL
 * built from strings are column names and sort directions, and those come from
 * fixed lists in this file, never directly from user input.
 */
import { generateRequestNumber } from '../utils/requestNumber.js';

/** Columns PUT /api/requests/:id may change. Anything else is ignored. */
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

/**
 * ORDER BY clauses for each allowed `sortBy` + `order` pair. The validator only
 * lets these keys through. Tie-breakers keep the order stable, so paging does not
 * skip or repeat rows when several requests share a due date.
 */
const ORDER_BY = {
  'created_at:desc': 'created_at DESC, id DESC',
  'created_at:asc': 'created_at ASC, id ASC',
  'due_date:asc': 'due_date ASC, created_at DESC, id DESC',
  'due_date:desc': 'due_date DESC, created_at DESC, id DESC',
};
const DEFAULT_ORDER_BY = ORDER_BY['created_at:desc'];

/** Columns searched by the `search` filter. */
const SEARCH_COLUMNS = ['id', 'client_name', 'email', 'company_name', 'description'];

/** Escapes %, _ and \ so a search term is matched literally by ILIKE. */
function escapeLikePattern(term) {
  return term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Creates a repository using parameterized PostgreSQL queries ($1, $2, ...).
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[], rowCount: number }> }} db
 */
export function createRequestRepository(db) {
  async function findById(id) {
    const { rows } = await db.query('SELECT * FROM requests WHERE id = $1', [id]);
    return rows[0] ?? null;
  }

  return {
    /**
     * Inserts a request with a new random SERVICE-XXXXXXXX id. If the id is
     * already taken (error 23505), retries with a new id, up to 3 attempts.
     * @param {Record<string, string>} data Output of validateCreateRequest.
     */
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

    /**
     * Returns one page of requests matching the filters, plus the total number of
     * matches (for "Page X of Y").
     * @param {{ status?: string, priority?: string, service_type?: string, search?: string,
     *   sortBy?: string, order?: string, limit?: number, offset?: number }} filters
     */
    async findAll(filters = {}) {
      const conditions = [];
      const params = [];

      // Each filter adds a parameter and refers to it by its position ($1, $2, ...).
      for (const column of ['status', 'priority', 'service_type']) {
        if (filters[column]) {
          params.push(filters[column]);
          conditions.push(`${column} = $${params.length}`);
        }
      }
      if (filters.search) {
        params.push(`%${escapeLikePattern(filters.search)}%`);
        const p = `$${params.length}`;
        const matches = SEARCH_COLUMNS.map((column) => `${column} ILIKE ${p} ESCAPE '\\'`);
        conditions.push(`(${matches.join(' OR ')})`);
      }

      const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
      const orderBy = ORDER_BY[`${filters.sortBy}:${filters.order}`] ?? DEFAULT_ORDER_BY;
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
        `SELECT * FROM requests ${whereClause} ORDER BY ${orderBy} LIMIT ${limitParam} OFFSET ${offsetParam}`,
        listParams
      );

      return { items: listResult.rows, total, limit, offset };
    },

    /** @param {string} id A validated SERVICE-XXXXXXXX id. */
    findById,

    /**
     * Updates only the given columns and bumps updated_at.
     * @param {string} id
     * @param {Record<string, string>} updates Output of validateUpdateRequest.
     * @returns {Promise<object | null>} The updated row, or null if the id does not exist.
     */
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
        return findById(id);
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

    /**
     * @param {string} id
     * @returns {Promise<boolean>} true if a row was deleted.
     */
    async deleteById(id) {
      const result = await db.query('DELETE FROM requests WHERE id = $1', [id]);
      return result.rowCount > 0;
    },

    /**
     * Dashboard data: total count, counts per status, priority and service type
     * (zero when none), and the 5 newest requests. Runs two queries in parallel.
     */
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

      // Reshape the flat SQL row into the nested object the frontend expects.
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
