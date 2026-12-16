'use server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath, revalidateTag } from 'next/cache';
import { AUTH_COOKIE, signSession } from '../../lib/auth';
import { AUTH_CFG_TAG, checkLogin, currentUser, setLogin, initialPassword } from '../../lib/password';

export async function changeLogin(_prev: { error: string } | null, form: FormData): Promise<{ error: string }> {
  const current = String(form.get('current') ?? '');
  const user = String(form.get('user') ?? '').trim();
  const pw = String(form.get('password') ?? '');
  const again = String(form.get('again') ?? '');
  if (!(await checkLogin(await currentUser(), current))) return { error: 'The current password is not right.' };
  if (user.length < 3) return { error: 'The login name needs at least 3 characters.' };
  if (pw.length < 8) return { error: 'The new password needs at least 8 characters.' };
  if (pw !== again) return { error: 'The two new passwords are not the same.' };
  if (pw === initialPassword()) return { error: 'Please choose a password different from the first-run one.' };
  await setLogin(user, pw);
  revalidateTag(AUTH_CFG_TAG); revalidatePath('/', 'layout');
  (await cookies()).set(AUTH_COOKIE, await signSession(user), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24 * 30 });
  redirect('/billing');
}
