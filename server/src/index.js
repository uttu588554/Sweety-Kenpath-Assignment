import 'dotenv/config';
import { fileURLToPath } from 'node:url';
import { makePool } from './db.js';
import { createApp } from './app.js';
const pool = makePool(process.env.DATABASE_URL);
const port = Number(process.env.PORT || 4000);
const serveClient = process.env.SERVE_CLIENT === 'true';
const staticDir = serveClient ? fileURLToPath(new URL('../../client/dist/', import.meta.url)) : undefined;
const app = createApp({
  pool,
  secret: process.env.JWT_SECRET,
  origin: serveClient ? false : process.env.CLIENT_ORIGIN,
  zone: process.env.APP_TIME_ZONE,
  staticDir
});
await pool.query('SELECT 1');
const server = app.listen(port, '0.0.0.0', () => console.log(`Sweety API running on http://localhost:${port}/api`));
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => pool.end().finally(() => process.exit(0))));
}
