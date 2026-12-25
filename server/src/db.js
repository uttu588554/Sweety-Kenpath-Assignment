import pg from 'pg';
import { readFile } from 'node:fs/promises';
export function makePool(connectionString, options = {}) {
  if (!connectionString) throw new Error('DATABASE_URL is required.');
  return new pg.Pool({ connectionString, ...options });
}
export async function setupSchema(pool) {
  const sql = await readFile(new URL('../schema.sql', import.meta.url), 'utf8');
  await pool.query(sql);
}
