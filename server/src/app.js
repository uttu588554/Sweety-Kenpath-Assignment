import express from 'express';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { HttpError, slots, todayInZone, checkDate, validateReading, dateRanges, validateCredentials } from './validation.js';

const fields = 'id, reading_date::text AS date, slot, value';
const slotOrder = "CASE slot WHEN 'morning' THEN 1 WHEN 'breakfast' THEN 2 WHEN 'lunch' THEN 3 WHEN 'dinner' THEN 4 END";

export function createApp({ pool, secret, origin = 'http://localhost:5173', zone = 'Asia/Kolkata', staticDir, jsonMiddleware = express.json({ limit: '20kb' }) }) {
  if (!secret || secret.length < 24) throw new Error('JWT_SECRET must have at least 24 characters.');
  const app = express();
  const today = () => todayInZone(zone);
  today(); // fail early for an invalid time zone
  app.disable('x-powered-by');
  app.use(cors({ origin }));
  app.use(jsonMiddleware);
  const api = express.Router();
  app.use('/api', api);

  function session(user) {
    const token = jwt.sign({ sub: String(user.id) }, secret, { algorithm: 'HS256', expiresIn: '8h' });
    return { token, user: { id: user.id, name: user.name, email: user.email }, today: today() };
  }
  api.get('/health', (_req, res) => res.json({ ok: true }));

  api.post('/auth/register', async (req, res) => {
    const { name, email, password } = validateCredentials(req.body, true);
    const hash = await bcrypt.hash(password, 12);
    try {
      const { rows } = await pool.query(
        'INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email',
        [name, email, hash]);
      res.status(201).json({ message: 'Account created. Please log in.', user: rows[0] });
    } catch (err) {
      if (err.code === '23505') throw new HttpError(409, 'An account with this email already exists.');
      throw err;
    }
  });

  api.post('/auth/login', async (req, res) => {
    const { email, password } = validateCredentials(req.body);
    const { rows } = await pool.query('SELECT id,name,email,password_hash FROM users WHERE email=$1', [email]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      throw new HttpError(401, 'Incorrect email or password.');
    }
    res.json(session(user));
  });

  async function authenticate(req, _res, next) {
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    let id;
    try {
      if (!token) throw new Error();
      id = Number(jwt.verify(token, secret, { algorithms: ['HS256'] }).sub);
      if (!Number.isSafeInteger(id) || id <= 0) throw new Error();
    } catch {
      throw new HttpError(401, 'Please log in to continue.');
    }
    const { rows } = await pool.query('SELECT id,name,email FROM users WHERE id=$1', [id]);
    if (!rows[0]) throw new HttpError(401, 'Please log in to continue.');
    req.user = rows[0];
    next();
  }
  api.use(authenticate);
  api.get('/auth/me', (req, res) => res.json({ user: req.user, today: today() }));

  // Date, if supplied, filters the list. Pagination is optional.
  api.get('/readings', async (req, res) => {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 20);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000 ||
        !Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new HttpError(400, 'Invalid page or limit.');
    }
    const params = [req.user.id];
    let where = 'user_id=$1';
    if (req.query.date !== undefined) {
      params.push(checkDate(req.query.date, today()));
      where += ' AND reading_date=$2';
    }
    const [{ rows }, count] = await Promise.all([
      pool.query(`SELECT ${fields} FROM readings WHERE ${where}
        ORDER BY reading_date DESC, ${slotOrder} LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, (page - 1) * limit]),
      pool.query(`SELECT COUNT(*)::int AS total FROM readings WHERE ${where}`, params)
    ]);
    res.json({ readings: rows, page, limit, total: count.rows[0].total });
  });

  // Four allowed slots + a database unique constraint also protect concurrent requests.
  async function slotError(userId, date, slot, excludeId = null) {
    const { rows } = await pool.query(
      'SELECT slot FROM readings WHERE user_id=$1 AND reading_date=$2 AND ($3::int IS NULL OR id<>$3)',
      [userId, date, excludeId]);
    if (rows.length >= 4) return new HttpError(409, 'You can add only 4 readings per day.');
    if (rows.some(row => row.slot === slot)) {
      return new HttpError(409, `You already have an ${slots[slot]} reading for this date.`);
    }
    return null;
  }

  api.post('/readings', async (req, res) => {
    const { date, slot, value } = validateReading(req.body, today());
    const error = await slotError(req.user.id, date, slot);
    if (error) throw error;
    try {
      const { rows } = await pool.query(
        `INSERT INTO readings (user_id,reading_date,slot,value) VALUES ($1,$2,$3,$4) RETURNING ${fields}`,
        [req.user.id, date, slot, value]);
      res.status(201).json(rows[0]);
    } catch (err) {
      if (err.code === '23505') throw (await slotError(req.user.id, date, slot)) ?? new HttpError(409, 'This slot already has a reading.');
      throw err;
    }
  });

  function readingId(id) {
    if (!/^\d+$/.test(id) || Number(id) < 1 || Number(id) > 2147483647) throw new HttpError(404, 'Reading not found.');
    return Number(id);
  }

  api.put('/readings/:id', async (req, res) => {
    const id = readingId(req.params.id);
    const { date, slot, value } = validateReading(req.body, today());
    const own = await pool.query('SELECT id FROM readings WHERE id=$1 AND user_id=$2', [id, req.user.id]);
    if (!own.rowCount) throw new HttpError(404, 'Reading not found.');
    const error = await slotError(req.user.id, date, slot, id);
    if (error) throw error;
    try {
      const { rows } = await pool.query(
        `UPDATE readings SET reading_date=$1,slot=$2,value=$3 WHERE id=$4 AND user_id=$5 RETURNING ${fields}`,
        [date, slot, value, id, req.user.id]);
      if (!rows[0]) throw new HttpError(404, 'Reading not found.');
      res.json(rows[0]);
    } catch (err) {
      if (err.code === '23505') throw (await slotError(req.user.id, date, slot, id)) ?? new HttpError(409, 'This slot already has a reading.');
      throw err;
    }
  });
  api.delete('/readings/:id', async (req, res) => {
    const result = await pool.query('DELETE FROM readings WHERE id=$1 AND user_id=$2', [readingId(req.params.id), req.user.id]);
    if (!result.rowCount) throw new HttpError(404, 'Reading not found.');
    res.status(204).end();
  });

  api.get('/reports', async (req, res) => {
    const date = req.query.date ?? today();
    const ranges = dateRanges(date, today());
    async function summarize(range) {
      const { rows } = await pool.query(
        `SELECT COUNT(*)::int AS count, MAX(value) AS highest,
          MIN(value) AS lowest, ROUND(AVG(value),1)::float AS average
          FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3`,
        [req.user.id, range.start, range.end]);
      return { ...range, ...rows[0] };
    }
    const [daily, monthToDate, monthly, dayRows, trend] = await Promise.all([
      summarize(ranges.daily), summarize(ranges.monthToDate), summarize(ranges.monthly),
      pool.query(`SELECT ${fields} FROM readings WHERE user_id=$1 AND reading_date=$2 ORDER BY ${slotOrder}`, [req.user.id, date]),
      pool.query(`SELECT reading_date::text AS date, ROUND(AVG(value),1)::float AS average
        FROM readings WHERE user_id=$1 AND reading_date BETWEEN $2 AND $3 GROUP BY reading_date ORDER BY reading_date`,
        [req.user.id, ranges.monthToDate.start, ranges.monthToDate.end])
    ]);
    res.json({ daily: { ...daily, readings: dayRows.rows }, monthToDate, monthly, trend: trend.rows });
  });

  // In production, serve the Vite build from the same origin as the API.
  if (staticDir) app.use(express.static(staticDir));

  app.use((_req, res) => res.status(404).json({ message: 'Route not found.' }));
  app.use((err, _req, res, _next) => {
    if (err.status && err.status < 500) return res.status(err.status).json({ message: err instanceof HttpError ? err.message : 'Invalid request.' });
    console.error(err);
    res.status(500).json({ message: 'Something went wrong. Please try again.' });
  });
  return app;
}
