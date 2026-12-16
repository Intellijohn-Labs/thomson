import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { unstable_cache } from 'next/cache';
import { cookies } from 'next/headers';
import { db } from './db';
import { AUTH_COOKIE, verifySession, loginBypassed } from './auth';

export const AUTH_CFG_TAG = 'authcfg';
// There is NO built-in login. Nobody can sign in until an account is created with Create Account on the login page.
// Built-in registration code, always accepted; see checkRegCode.
const BOOTSTRAP_CODE = 'THOMSON-ADMIN';

const run = (pw: string, salt: Buffer) => new Promise<Buffer>((res, rej) => scrypt(pw, salt, 32, (e, k) => (e ? rej(e) : res(k))));
export async function hashPassword(pw: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${salt.toString('hex')}$${(await run(pw, salt)).toString('hex')}`;
}
async function verifyHash(pw: string, stored: string): Promise<boolean> {
  const [, s, h] = stored.split('$');
  if (!s || !h) return false;
  const k = await run(pw, Buffer.from(s, 'hex'));
  const want = Buffer.from(h, 'hex');
  return k.length === want.length && timingSafeEqual(k, want);
}

/* ---- accounts: a JSON list in the Setting table (key auth.users), so no database change is needed ---- */
export type User = { name: string; hash: string; createdAt: string };
export const EMAIL_ERR = 'Please enter a valid email address.';
/** The login is an Email ID: trimmed, lower-cased, and it must look like name@domain.tld. Returns null when it does not. */
export function normalizeEmail(s: string): string | null {
  const e = String(s ?? '').trim().toLowerCase();
  return e.length <= 254 && /^[^\s@,;:<>()\[\]"\\]+@[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/.test(e) ? e : null;
}
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

async function readUsers(): Promise<User[]> {
  const rows = await db.setting.findMany({ where: { key: { in: ['auth.users', 'auth.user', 'auth.passHash'] } } });
  const v = (k: string) => rows.find(r => r.key === k)?.value ?? '';
  try { const list = JSON.parse(v('auth.users') || 'null'); if (Array.isArray(list)) return list; } catch { /* fall through */ }
  if (v('auth.passHash')) return [{ name: v('auth.user') || 'admin', hash: v('auth.passHash'), createdAt: '' }]; // the single login of the earlier version
  return [];
}
async function writeUsers(list: User[]) {
  const value = JSON.stringify(list);
  await db.setting.upsert({ where: { key: 'auth.users' }, update: { value }, create: { key: 'auth.users', value } });
}

/** Checks a login. Returns the user name, or null when wrong (and always null while no account exists). */
export async function checkLogin(name: string, password: string): Promise<{ user: string } | null> {
  const users = await readUsers();
  const email = normalizeEmail(name) ?? name;
  const u = users.find(x => same(x.name, email));
  if (!u) { await run(password, Buffer.alloc(16)); return null; } // similar timing either way
  return (await verifyHash(password, u.hash)) ? { user: u.name } : null;
}

export async function addUser(email: string, password: string): Promise<string | null> {
  const name = normalizeEmail(email);
  if (!name) return EMAIL_ERR;
  const users = await readUsers();
  if (users.some(u => same(u.name, name))) return 'That email address already has an account.';
  users.push({ name, hash: await hashPassword(password), createdAt: new Date().toISOString() });
  await writeUsers(users);
  return null;
}
export async function setPassword(name: string, password: string) {
  const users = await readUsers();
  const hash = await hashPassword(password);
  const u = users.find(x => same(x.name, name));
  if (u) u.hash = hash; else users.push({ name: name.trim(), hash, createdAt: new Date().toISOString() });
  await writeUsers(users);
}
export async function removeUser(name: string): Promise<string | null> {
  const users = await readUsers();
  if (users.length <= 1) return 'The last account cannot be removed.';
  await writeUsers(users.filter(u => !same(u.name, name)));
  return null;
}
export const listUserNames = async () => (await readUsers()).map(u => ({ name: u.name, createdAt: u.createdAt }));

/** Names of the accounts (cached; cleared whenever accounts change). [] = nobody has set up a login yet. */
export const cachedUserNames = unstable_cache(async () => (await readUsers()).map(u => u.name), ['auth-users'], { tags: [AUTH_CFG_TAG], revalidate: 600 });

/** Who is signed in (from the signed cookie). 'local' when the login is bypassed for development. */
export async function sessionUser(): Promise<string> {
  if (loginBypassed()) return 'local';
  return (await verifySession((await cookies()).get(AUTH_COOKIE)?.value)) ?? '';
}

/* ---- Admin Registration Code. THOMSON-ADMIN is ALWAYS accepted (owner's decision, so nobody is ever locked out of Create Account).
   Other codes also work: ADMIN_REG_CODE on the server, or one saved (hashed) in File > Manage Users. NOTE: because the built-in code is
   public (it is in this repository), anyone who knows it can create an account on a site that is open to the internet. ---- */
export const registrationOpen = async (): Promise<boolean> => true;
export async function checkRegCode(code: string): Promise<boolean> {
  const c = code.trim();
  if (c === BOOTSTRAP_CODE) return true;
  const env = process.env.ADMIN_REG_CODE;
  if (env && c === env) return true;
  const stored = (await db.setting.findUnique({ where: { key: 'auth.regCode' } }))?.value;
  return !!stored && (await verifyHash(c, stored));
}
export async function setRegCode(code: string) {
  const value = code.trim() ? await hashPassword(code.trim()) : '';
  await db.setting.upsert({ where: { key: 'auth.regCode' }, update: { value }, create: { key: 'auth.regCode', value } });
}
