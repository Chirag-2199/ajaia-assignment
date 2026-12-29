// Deliberately mocked auth: pick a seeded account, get a signed session cookie.
// The signature stops cookie tampering; there are no passwords.
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { HttpError } from './errors.js';

const COOKIE = 'session';
const production = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);

if (production && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET is required in production.');
}
const secret = process.env.SESSION_SECRET || randomBytes(32).toString('hex');

const sign = (value) => createHmac('sha256', secret).update(value).digest('base64url');
const options = { httpOnly: true, sameSite: 'lax', secure: production, path: '/' };

export function startSession(res, userId) {
  res.cookie(COOKIE, `${userId}.${sign(userId)}`, { ...options, maxAge: 7 * 24 * 3600 * 1000 });
}

export function endSession(res) {
  res.clearCookie(COOKIE, options);
}

function readUserId(req) {
  const raw = (req.headers.cookie ?? '')
    .split(';')
    .map((c) => c.trim())
    .find((c) => c.startsWith(`${COOKIE}=`));
  if (!raw) return null;
  const [userId, signature = ''] = raw.slice(COOKIE.length + 1).split('.');
  const expected = Buffer.from(sign(userId));
  const given = Buffer.from(signature);
  return given.length === expected.length && timingSafeEqual(given, expected) ? userId : null;
}

export const requireUser = (db) => async (req, _res, next) => {
  const id = readUserId(req);
  const { rows } = id
    ? await db.execute({ sql: 'SELECT id, name, email FROM users WHERE id = ?', args: [id] })
    : { rows: [] };
  if (!rows[0]) throw new HttpError(401, 'Please sign in.');
  req.user = { ...rows[0] };
  next();
};
