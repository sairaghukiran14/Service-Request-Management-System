/**
 * Data access for the `users` table. All SQL uses $n parameters.
 *
 * Every method except findByEmailWithPassword returns "public" user objects that
 * never include password_hash, so a user record can be sent to the client as is.
 */

/** Columns that are safe to return to clients. */
const PUBLIC_COLUMNS = 'id, name, email, role, created_at';

/**
 * @param {{ query: (sql: string, params?: unknown[]) => Promise<{ rows: any[], rowCount: number }> }} db
 */
export function createUserRepository(db) {
  return {
    /**
     * Looks up a user for login, including the password hash.
     * @param {string} email Already lower-cased by the validator.
     */
    async findByEmailWithPassword(email) {
      const { rows } = await db.query(
        `SELECT ${PUBLIC_COLUMNS}, password_hash FROM users WHERE email = $1`,
        [email]
      );
      return rows[0] ?? null;
    },

    /** @param {string} id */
    async findById(id) {
      const { rows } = await db.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = $1`, [id]);
      return rows[0] ?? null;
    },

    /** Lists all users, oldest first. */
    async findAll() {
      const { rows } = await db.query(
        `SELECT ${PUBLIC_COLUMNS} FROM users ORDER BY created_at ASC, email ASC`
      );
      return rows;
    },

    /** @returns {Promise<number>} */
    async count() {
      const { rows } = await db.query('SELECT COUNT(*)::int AS total FROM users');
      return rows[0]?.total ?? 0;
    },

    /**
     * Inserts a user. A duplicate email raises Postgres error 23505, which the
     * error handler turns into 409.
     * @param {{ name: string, email: string, role: string, passwordHash: string }} data
     */
    async create({ name, email, role, passwordHash }) {
      const { rows } = await db.query(
        `INSERT INTO users (name, email, role, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING ${PUBLIC_COLUMNS}`,
        [name, email, role, passwordHash]
      );
      return rows[0];
    },

    /**
     * @param {string} id
     * @returns {Promise<boolean>} true if a row was deleted.
     */
    async deleteById(id) {
      const result = await db.query('DELETE FROM users WHERE id = $1', [id]);
      return result.rowCount > 0;
    },
  };
}
