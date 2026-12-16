import { createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { sql } from './db.js';

const scrypt = promisify(scryptCb);
const YEAR = 60 * 60 * 24 * 365;

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(password, salt, 32)).toString('hex')}`;
}

export async function checkPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  return timingSafeEqual(await scrypt(password, salt, 32), Buffer.from(hash, 'hex'));
}

export function sameText(a, b) {
  const digest = (s) => createHmac('sha256', 'compare').update(String(s)).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function sign(value) {
  if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is not set');
  return createHmac('sha256', process.env.SESSION_SECRET).update(value).digest('base64url');
}

export function sessionCookie(req, personId) {
  const secure = /^(localhost|127\.0\.0\.1)(:|$)/.test(req.headers.host || '') ? '' : ' Secure;';
  if (!personId) return `wwyd=; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=0`;
  const value = `${personId}.${Math.floor(Date.now() / 1000) + YEAR}`;
  return `wwyd=${value}.${sign(value)}; Path=/; HttpOnly;${secure} SameSite=Lax; Max-Age=${YEAR}`;
}

export async function whoIs(req) {
  const raw = /(?:^|;\s*)wwyd=([^;]+)/.exec(req.headers.cookie || '')?.[1];
  if (!raw) return null;
  const [id, expires, signature] = raw.split('.');
  if (!signature || !sameText(signature, sign(`${id}.${expires}`))) return null;
  if (Number(expires) * 1000 < Date.now()) return null;
  const [person] = await sql('select id, name, is_owner from people where id = $1', [id]);
  return person || null;
}
