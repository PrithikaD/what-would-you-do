import { createHmac, createPublicKey, timingSafeEqual, verify } from 'node:crypto';
import { sql } from './db.js';

const YEAR = 60 * 60 * 24 * 365;

export function sameText(a, b) {
  const digest = (s) => createHmac('sha256', 'compare').update(String(s)).digest();
  return timingSafeEqual(digest(a), digest(b));
}

// These Google accounts can edit the questions. OWNER_EMAIL can add one more.
const OWNERS = ['prithika.devarajan@gmail.com', process.env.OWNER_EMAIL]
  .filter(Boolean)
  .map((email) => email.trim().toLowerCase());
export const isOwnerEmail = (email) => !!email && OWNERS.includes(email.toLowerCase());

// ---------- Google sign-in ----------
// The browser gets a signed ID token from Google; we check Google's signature here.
let keys = null;
let keysUntil = 0;

async function googleKeys(fresh = false) {
  if (keys && !fresh && Date.now() < keysUntil) return keys;
  const res = await fetch('https://www.googleapis.com/oauth2/v3/certs', { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Google certs ${res.status}`);
  const age = Number(/max-age=(\d+)/.exec(res.headers.get('cache-control') || '')?.[1] || 3600);
  keys = (await res.json()).keys || [];
  keysUntil = Date.now() + age * 1000;
  return keys;
}

// Returns { sub, email, name } for a valid token, or null.
export async function checkGoogle(token) {
  if (!process.env.GOOGLE_CLIENT_ID) throw new Error('GOOGLE_CLIENT_ID is not set');
  const [head, body, signature] = String(token).split('.');
  if (!signature) return null;
  let header;
  let claims;
  try {
    header = JSON.parse(Buffer.from(head, 'base64url'));
    claims = JSON.parse(Buffer.from(body, 'base64url'));
  } catch {
    return null;
  }
  if (header.alg !== 'RS256' || !header.kid) return null;
  let jwk = (await googleKeys()).find((k) => k.kid === header.kid);
  // Google rotates its keys; look again once before giving up.
  if (!jwk) jwk = (await googleKeys(true)).find((k) => k.kid === header.kid);
  if (!jwk) return null;
  const good = verify(
    'RSA-SHA256',
    Buffer.from(`${head}.${body}`),
    createPublicKey({ key: jwk, format: 'jwk' }),
    Buffer.from(signature, 'base64url'),
  );
  if (!good) return null;
  if (claims.aud !== process.env.GOOGLE_CLIENT_ID) return null;
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss)) return null;
  if (!(Number(claims.exp) > Date.now() / 1000)) return null;
  if (!claims.sub || !claims.email || String(claims.email_verified) !== 'true') return null;
  return {
    sub: String(claims.sub),
    email: String(claims.email).toLowerCase(),
    name: String(claims.given_name || claims.name || ''),
  };
}

// ---------- the session cookie ----------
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
  const [person] = await sql('select id, name, email, is_owner from people where id = $1', [id]);
  if (!person) return null;
  return { ...person, is_owner: person.is_owner || isOwnerEmail(person.email) };
}
