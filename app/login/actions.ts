'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AUTH_COOKIE, authToken, safeEqual } from '../../lib/auth';

export async function login(_prev: { error: string } | null, form: FormData): Promise<{ error: string }> {
  const to = (() => { const next = String(form.get('next') ?? ''); return next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : '/billing'; })();
  // AUTH_DISABLED=true: the site has no login at all, so this window only shows again (File > User Login) and lets you straight in.
  if (process.env.AUTH_DISABLED === 'true') redirect(to);
  // The Name box is only for show: the single shared APP_PASSWORD is the only check (no user accounts).
  const expected = process.env.APP_PASSWORD;
  if (!expected) return { error: 'APP_PASSWORD is not set on the server.' };
  const given = String(form.get('password') ?? '');
  if (!safeEqual(await authToken(given), await authToken(expected))) {
    await new Promise(r => setTimeout(r, 800)); // slow down guessing
    return { error: 'Wrong password.' };
  }
  (await cookies()).set(AUTH_COOKIE, await authToken(expected), {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30,
  });
  const next = String(form.get('next') ?? '');
  redirect(next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/login') ? next : '/billing');
}

export async function logout() {
  (await cookies()).delete(AUTH_COOKIE);
  redirect('/login');
}
