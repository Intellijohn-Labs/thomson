'use server';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_COOKIE, signSession } from '../../lib/auth';
import { checkLogin } from '../../lib/password';

// Slow down repeated wrong passwords: per visitor address, the wait grows with each miss (1s, 2s, 4s ... up to 30s)
// and after 8 misses in 15 minutes further tries are refused for that time. (Kept in memory of the running server; it resets on restart.)
const misses = new Map<string, { n: number; first: number }>();
async function visitor() { const h = await headers(); return (h.get('x-forwarded-for') ?? h.get('x-real-ip') ?? 'local').split(',')[0].trim(); }

export async function login(_prev: { error: string; name: string } | null, form: FormData): Promise<{ error: string; name: string }> {
  const typed = String(form.get('name') ?? ''); // returned with an error so the Name box is not emptied
  const next = String(form.get('next') ?? '');
  const to = next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : '/billing';
  const who = await visitor();
  const m = misses.get(who);
  if (m && Date.now() - m.first > 15 * 60_000) misses.delete(who);
  if ((misses.get(who)?.n ?? 0) >= 8) return { error: 'Too many wrong attempts. Please wait 15 minutes and try again.', name: typed };
  const r = await checkLogin(String(form.get('name') ?? ''), String(form.get('password') ?? ''));
  if (!r) {
    const cur = misses.get(who) ?? { n: 0, first: Date.now() };
    cur.n++; misses.set(who, cur);
    await new Promise(res => setTimeout(res, Math.min(30_000, 1000 * 2 ** (cur.n - 1)))); // slow down guessing
    return { error: 'Wrong name or password.', name: typed };
  }
  misses.delete(who);
  (await cookies()).set(AUTH_COOKIE, await signSession(r.user), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30,
  });
  redirect(r.isDefault ? '/password?first=1' : to); // the first-run password must be changed straight away
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect('/login');
}
