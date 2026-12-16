// Login session cookie, signed with HMAC (Web Crypto, so it works in the Edge middleware and in Node server actions).
// The signing key is derived from the server's own DATABASE_URL (or AUTH_SECRET if you set one), so no extra setting is needed and nothing secret is stored in the code.
export const AUTH_COOKIE = 'thomson_auth';
const DAY = 86400000;

async function hmac(data: string): Promise<string> {
  const secret = process.env.AUTH_SECRET || process.env.DATABASE_URL || 'local-development-only';
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(`thomson-session-v2:${secret}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', k, new TextEncoder().encode(data));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Signed token "user.expiry.signature" (user is hex-encoded). */
export async function signSession(user: string, days = 30): Promise<string> {
  const u = Array.from(new TextEncoder().encode(user)).map(b => b.toString(16).padStart(2, '0')).join('');
  const body = `${u}.${Date.now() + days * DAY}`;
  return `${body}.${await hmac(body)}`;
}

/** The user name if the token is genuine and not expired, else null. */
export async function verifySession(token: string | undefined): Promise<string | null> {
  if (!token) return null;
  const [u, exp, sig] = token.split('.');
  if (!u || !exp || !sig || !(Number(exp) > Date.now())) return null;
  if (!safeEqual(sig, await hmac(`${u}.${exp}`))) return null;
  try { return new TextDecoder().decode(new Uint8Array((u.match(/../g) ?? []).map(h => parseInt(h, 16)))); } catch { return null; }
}

/** Length-independent comparison (no early exit). */
export function safeEqual(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

/** Local development / automated tests only: DEV_NO_LOGIN=1 skips the login, but NEVER on Vercel. (AUTH_DISABLED is no longer honoured anywhere.) */
export const loginBypassed = () => process.env.DEV_NO_LOGIN === '1' && !process.env.VERCEL;
