'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { AUTH_CFG_TAG, addUser, removeUser, sessionUser, setRegCode } from '../../lib/password';

type R = { ok: boolean; error?: string };
const done = (): R => { revalidateTag(AUTH_CFG_TAG); revalidatePath('/users'); return { ok: true }; };

export async function addStaff(name: string, password: string, again: string): Promise<R> {
  if (!(await sessionUser())) return { ok: false, error: 'You are not signed in.' };
  name = name.trim();
  if (name.length < 3) return { ok: false, error: 'The login name needs at least 3 characters.' };
  if (password.length < 8) return { ok: false, error: 'The password needs at least 8 characters.' };
  if (password !== again) return { ok: false, error: 'The two passwords are not the same.' };
  const err = await addUser(name, password);
  return err ? { ok: false, error: err } : done();
}

export async function removeStaff(name: string): Promise<R> {
  const me = await sessionUser();
  if (!me) return { ok: false, error: 'You are not signed in.' };
  if (me.toLowerCase() === name.toLowerCase()) return { ok: false, error: 'You cannot remove the account you are signed in with.' };
  const err = await removeUser(name);
  return err ? { ok: false, error: err } : done();
}

export async function saveRegistrationCode(code: string): Promise<R> {
  if (!(await sessionUser())) return { ok: false, error: 'You are not signed in.' };
  if (code.trim() && code.trim().length < 8) return { ok: false, error: 'The registration code needs at least 8 characters (or leave it empty to close registration).' };
  await setRegCode(code);
  return done();
}
