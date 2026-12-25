import 'dotenv/config';
import bcrypt from 'bcrypt';
import { makePool, setupSchema } from '../src/db.js';
import { todayInZone, dateRanges } from '../src/validation.js';
const pool = makePool(process.env.DATABASE_URL);
try {
  await setupSchema(pool);
  const email = 'demo@sweety.test';
  const hash = await bcrypt.hash('SweetyDemo123!', 12);
  // Never overwrite an existing account or its password.
  await pool.query('INSERT INTO users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING', ['Demo User', email, hash]);
  const { rows: [user] } = await pool.query('SELECT id FROM users WHERE email=$1', [email]);
  const today = todayInZone(process.env.APP_TIME_ZONE);
  const dates = dateRanges(today, today);
  const day = new Date(today + 'T00:00:00Z');
  const readings = [];
  for (let i = 0; i < 8; i++) {
    const d = new Date(day);
    d.setUTCDate(d.getUTCDate() - i);
    readings.push([d.toISOString().slice(0,10), 'morning', 96 + (i * 7) % 23]);
    readings.push([d.toISOString().slice(0,10), 'breakfast', 132 + (i * 9) % 30]);
    if (i !== 0) readings.push([d.toISOString().slice(0,10), 'dinner', 122 + (i * 13) % 33]);
  }
  readings.push([today, 'lunch', 148], [dates.monthly.start, 'morning', 103], [dates.monthly.end, 'lunch', 137]);
  for (const [date, slot, value] of readings) {
    await pool.query('INSERT INTO readings(user_id,reading_date,slot,value) VALUES($1,$2,$3,$4) ON CONFLICT(user_id,reading_date,slot) DO NOTHING', [user.id,date,slot,value]);
  }
  console.log('Demo: demo@sweety.test / SweetyDemo123!');
} finally {
  await pool.end();
}
