import 'dotenv/config';
import { makePool, setupSchema } from '../src/db.js';
const pool = makePool(process.env.DATABASE_URL);
try {
  await setupSchema(pool);
  console.log('Database tables are ready.');
} finally {
  await pool.end();
}
