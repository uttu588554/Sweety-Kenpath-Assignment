export const slots = {
  morning: 'Morning (fasting)', breakfast: 'After breakfast',
  lunch: 'After lunch', dinner: 'After dinner'
};

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function todayInZone(zone = 'Asia/Kolkata') {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(key => parts.find(p => p.type === key).value).join('-');
}

export function checkDate(date, today) {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    throw new HttpError(400, 'Please select a valid date.');
  }
  const parsed = new Date(date + 'T00:00:00Z');
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date < '1900-01-01') {
    throw new HttpError(400, 'Please select a valid date.');
  }
  if (date > today) throw new HttpError(400, 'Date cannot be in the future.');
  return date;
}

export function validateReading(body, today) {
  const { date, slot, value } = body ?? {};
  checkDate(date, today);
  if (typeof slot !== 'string' || !Object.hasOwn(slots, slot)) throw new HttpError(400, 'Please select a time slot.');
  if (value == null || (typeof value === 'string' && value.trim() === '')) {
    throw new HttpError(400, 'Please enter a glucose value.');
  }
  const number = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value.trim())) ? Number(value) : NaN;
  if (!Number.isInteger(number) || number < 40 || number > 600) {
    throw new HttpError(400, 'Value must be a whole number between 40 and 600 mg/dl.');
  }
  return { date, slot, value: number };
}

export function dateRanges(date, today) {
  checkDate(date, today);
  const start = date.slice(0, 7) + '-01';
  const previousEnd = new Date(start + 'T00:00:00Z');
  previousEnd.setUTCDate(0);
  const end = previousEnd.toISOString().slice(0, 10);
  return {
    daily: { start: date, end: date },
    monthToDate: { start, end: date },
    monthly: { start: end.slice(0, 7) + '-01', end }
  };
}

export function validateCredentials(body, register = false) {
  const { name, email, password } = body ?? {};
  const normalized = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized) || normalized.length > 254) {
    throw new HttpError(400, 'Please enter a valid email address.');
  }
  if (typeof password !== 'string' || Buffer.byteLength(password, 'utf8') > 72 ||
      (register ? password.length < 8 : !password)) {
    throw new HttpError(400, register ? 'Password must have at least 8 characters and at most 72 bytes.' : 'Please enter your password.');
  }
  if (register && (typeof name !== 'string' || !name.trim() || name.trim().length > 100)) {
    throw new HttpError(400, 'Please enter your name (up to 100 characters).');
  }
  return { name: typeof name === 'string' ? name.trim() : '', email: normalized, password };
}
