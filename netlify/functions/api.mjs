import serverless from 'serverless-http';
import { createApp } from '../../server/src/app.js';
import { makePool } from '../../server/src/db.js';

// Reuse a small, pooled connection across invocations in a warm function.
let handle;
export async function handler(event, context) {
  if (!handle) {
    const pool = makePool(process.env.DATABASE_URL, {
      max: 3,
      idleTimeoutMillis: 10000,
      connectionTimeoutMillis: 10000,
      allowExitOnIdle: true
    });
    handle = serverless(createApp({
      pool,
      secret: process.env.JWT_SECRET,
      origin: false,
      zone: process.env.APP_TIME_ZONE
    }));
  }
  return handle(event, context);
}
