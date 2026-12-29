import pg from './vendor/node-postgres/index.js';

export async function openWorkspaceStore() {
  const host = process.env.VSO_PG_HOST ?? '/run/postgresql';
  if (!host.startsWith('/')) throw new Error('A local PostgreSQL socket is required.');
  const pool = new pg.Pool({
    host,
    port: Number(process.env.VSO_PG_PORT ?? 5432),
    database: 'vso',
    user: process.env.VSO_PG_USER ?? 'cargofit_app',
    ssl: false,
    max: 4,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 30000,
    statement_timeout: 5000,
    application_name: 'cargofit',
  });
  pool.on('error', error => console.error('PostgreSQL connection failed', error.code ?? error.name));

  try {
    await pool.query('SELECT 1 FROM cargo.workspaces LIMIT 1');
  } catch (error) {
    await pool.end();
    throw error;
  }

  return {
    async insert(hash, content) {
      await pool.query('INSERT INTO cargo.workspaces (token_hash, content) VALUES ($1, $2::json)', [hash, content]);
    },
    async read(hash) {
      const { rows } = await pool.query(
        'SELECT content, revision::float8 AS revision FROM cargo.workspaces WHERE token_hash = $1', [hash],
      );
      return rows[0];
    },
    async update(hash, revision, content) {
      const { rowCount } = await pool.query(`
        UPDATE cargo.workspaces SET content = $1::json, revision = revision + 1
        WHERE token_hash = $2 AND revision = $3
      `, [content, hash, revision]);
      return rowCount === 1;
    },
    close() { return pool.end(); },
  };
}
