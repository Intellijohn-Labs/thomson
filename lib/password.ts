import { scrypt, randomBytes, timingSafeEqual } from 'node:crypto';
import { unstable_cache } from 'next/cache';
import { db } from './db';

export const AUTH_CFG_TAG = 'authcfg';
export const DEFAULT_USER = 'admin';
// First-run password, used only until it is changed under File > Change Login. If APP_PASSWORD is set on the server it is used instead.
export const initialPassword = () => process.env.APP_PASSWORD || 'ChangeMe@123';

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

/** Checks a login. Returns the user name and whether the first-run password is still in use, or null when wrong. */
export async function checkLogin(name: string, password: string): Promise<{ user: string; isDefault: boolean } | null> {
  const rows = await db.setting.findMany({ where: { key: { in: ['auth.user', 'auth.passHash'] } } });
  const user = rows.find(r => r.key === 'auth.user')?.value || DEFAULT_USER;
  const hash = rows.find(r => r.key === 'auth.passHash')?.value;
  if (name.trim().toLowerCase() !== user.toLowerCase()) { await run(password, Buffer.alloc(16)); return null; } // similar timing either way
  const ok = hash ? await verifyHash(password, hash) : password === initialPassword();
  return ok ? { user, isDefault: !hash } : null;
}

export async function setLogin(user: string, password: string) {
  const passHash = await hashPassword(password);
  await db.$transaction([
    db.setting.upsert({ where: { key: 'auth.user' }, update: { value: user }, create: { key: 'auth.user', value: user } }),
    db.setting.upsert({ where: { key: 'auth.passHash' }, update: { value: passHash }, create: { key: 'auth.passHash', value: passHash } }),
  ]);
}

export const currentUser = async () => (await db.setting.findUnique({ where: { key: 'auth.user' } }))?.value || DEFAULT_USER;
/** True while nobody has chosen a password yet (cached; cleared when the login is changed). */
export const usingDefaultLogin = unstable_cache(async () => !(await db.setting.findUnique({ where: { key: 'auth.passHash' } })), ['auth-default'], { tags: [AUTH_CFG_TAG], revalidate: 600 });
