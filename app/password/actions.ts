'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, revalidateTag } from 'next/cache';
import { AUTH_COOKIE, signSession } from '../../lib/auth';
import { AUTH_CFG_TAG, checkLogin, sessionUser, setPassword } from '../../lib/password';

/** Change my own password (the signed-in account). */
export async function changeLogin(_prev: { error: string } | null, form: FormData): Promise<{ error: string }> {
  const current = String(form.get('current') ?? '');
  const pw = String(form.get('password') ?? '');
  const again = String(form.get('again') ?? '');
  const name = await sessionUser();
  if (!name) return { error: 'You are not signed in.' };
  if (!(await checkLogin(name, current))) return { error: 'The current password is not right.' };
  if (pw.length < 8) return { error: 'The new password needs at least 8 characters.' };
  if (pw !== again) return { error: 'The two new passwords are not the same.' };
  await setPassword(name, pw);
  revalidateTag(AUTH_CFG_TAG); revalidatePath('/', 'layout');
  (await cookies()).set(AUTH_COOKIE, await signSession(name), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
  redirect('/billing');
}
