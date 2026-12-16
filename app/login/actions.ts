'use server';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_COOKIE, signSession } from '../../lib/auth';
import { revalidateTag } from 'next/cache';
import { AUTH_CFG_TAG, EMAIL_ERR, addUser, normalizeEmail, checkLogin, checkRegCode, registrationOpen } from '../../lib/password';

// Slow down repeated wrong passwords: per visitor address, the wait grows with each miss (1s, 2s, 4s ... up to 30s)
// and after 8 misses in 15 minutes further tries are refused for that time. (Kept in memory of the running server; it resets on restart.)
const misses = new Map<string, { n: number; first: number }>();
async function visitor() { const h = await headers(); return (h.get('x-forwarded-for') ?? h.get('x-real-ip') ?? 'local').split(',')[0].trim(); }

export async function login(_prev: { error: string; name: string; to?: string; created?: boolean } | null, form: FormData): Promise<{ error: string; name: string; to?: string; created?: boolean }> {
  const typed = String(form.get('name') ?? '').trim(); // returned with an error so the Email box is not emptied
  if (!normalizeEmail(typed)) return { error: EMAIL_ERR, name: typed };
  const next = String(form.get('next') ?? '');
  const to = next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : '/billing';
  const who = await visitor();
  const m = misses.get(who);
  if (m && Date.now() - m.first > 15 * 60_000) misses.delete(who);
  if ((misses.get(who)?.n ?? 0) >= 8) return { error: 'Too many wrong attempts. Please wait 15 minutes and try again.', name: typed };
  const r = await checkLogin(typed, String(form.get('password') ?? ''));
  if (!r) {
    const cur = misses.get(who) ?? { n: 0, first: Date.now() };
    cur.n++; misses.set(who, cur);
    await new Promise(res => setTimeout(res, Math.min(30_000, 1000 * 2 ** (cur.n - 1)))); // slow down guessing
    return { error: 'Wrong email or password.', name: typed };
  }
  misses.delete(who);
  (await cookies()).set(AUTH_COOKIE, await signSession(r.user), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30,
  });
  return { error: '', name: typed, to }; // the page plays its fly-out animation, then opens this address
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect('/login');
}

/** "Create Account" on the login window: needs the Admin Registration Code (ADMIN_REG_CODE, or one saved in Manage Users). Closed until a code exists. */
export async function register(_prev: { error: string; name: string; to?: string; created?: boolean } | null, form: FormData): Promise<{ error: string; name: string; to?: string; created?: boolean }> {
  const typed = String(form.get('name') ?? '').trim();
  const name = normalizeEmail(typed) ?? typed;
  const pw = String(form.get('password') ?? ''), again = String(form.get('again') ?? ''), code = String(form.get('code') ?? '');
  const fail = (error: string) => ({ error, name: typed });
  if (!(await registrationOpen())) return fail('Creating accounts is closed. Ask the owner to set a registration code (File > Manage Users).');
  const who = await visitor();
  const m = misses.get(who);
  if (m && Date.now() - m.first > 15 * 60_000) misses.delete(who);
  if ((misses.get(who)?.n ?? 0) >= 8) return fail('Too many wrong attempts. Please wait 15 minutes and try again.');
  if (!(await checkRegCode(code))) {
    const cur = misses.get(who) ?? { n: 0, first: Date.now() };
    cur.n++; misses.set(who, cur);
    await new Promise(res => setTimeout(res, Math.min(30_000, 1000 * 2 ** (cur.n - 1))));
    return fail('The registration code is not right.');
  }
  if (!normalizeEmail(typed)) return fail(EMAIL_ERR);
  if (pw.length < 8) return fail('The password needs at least 8 characters.');
  if (pw !== again) return fail('The two passwords are not the same.');
  const err = await addUser(name, pw);
  if (err) return fail(err);
  misses.delete(who);
  revalidateTag(AUTH_CFG_TAG);
  return { error: '', name, created: true }; // no cookie: the person must now sign in
}
