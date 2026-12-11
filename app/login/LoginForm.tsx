'use client';
import { useActionState } from 'react';
import { Icon, Toast } from '../ui/kit';
import { login } from './actions';

export default function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <form action={action} className="w-full max-w-sm rounded-lg border border-slate-200 bg-white p-6 shadow-sm">
        <h1 className="mb-1 text-xl font-semibold text-slate-900">Sign in</h1>
        <p className="mb-4 text-sm text-slate-600">Please enter the password to continue.</p>
        <input type="hidden" name="next" value={next} />
        <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Password</span>
          <input className="inp" name="password" type="password" aria-label="Password" autoFocus autoComplete="current-password" /></label>
        <button type="submit" disabled={pending} className="btn btn-primary mt-4 w-full"><Icon name="check" />Login</button>
      </form>
      {state?.error && <Toast type="err">{state.error}</Toast>}
    </main>
  );
}
