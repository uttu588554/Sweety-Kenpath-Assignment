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
  // Express's JSON parser requires body framing even when the platform
  // has supplied the body as a string without the original HTTP length.
  const headers = { ...event.headers };
  if (typeof event.body === 'string' &&
      !Object.keys(headers).some(key => ['content-length', 'transfer-encoding'].includes(key.toLowerCase()))) {
    headers['content-length'] = String(Buffer.byteLength(event.body, event.isBase64Encoded ? 'base64' : 'utf8'));
  }
  const path = event.path?.replace(/^\/\.netlify\/functions\/api(?=\/|$)/, '/api');
  return handle({ ...event, headers, ...(path ? { path } : {}) }, context);
}
