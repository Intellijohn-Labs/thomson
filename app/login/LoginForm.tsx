'use client';
import { useActionState } from 'react';
import { Icon, Toast } from '../ui/kit';
import { login } from './actions';

/** Sign-in window: agency name, login name and password. Works on a phone (full width, big touch targets). */
export default function LoginForm({ next, company }: { next: string; company: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-8">
      <form action={action} className="w-full max-w-sm overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
        <div className="bg-brand px-5 py-4 text-white">
          <div className="text-lg font-bold tracking-tight">{company}</div>
          <div className="text-sm text-white/80">Billing &amp; ERP - please sign in</div>
        </div>
        <div className="space-y-4 p-5">
          <input type="hidden" name="next" value={next} />
          <label className="block"><span className="mb-1 block text-sm font-medium text-slate-700">Login name</span>
            <input className="inp" name="name" defaultValue={state?.name ?? ''} key={state?.name ?? ''} aria-label="Login name" autoFocus autoComplete="username" autoCapitalize="none" /></label>
          <label className="block"><span className="mb-1 block text-sm font-medium text-slate-700">Password</span>
            <input className="inp" name="password" type="password" aria-label="Password" autoComplete="current-password" /></label>
          <button type="submit" disabled={pending} className="btn btn-primary w-full"><Icon name="check" />{pending ? 'Checking...' : 'Login'}</button>
        </div>
      </form>
      {state?.error && <Toast type="err">{state.error}</Toast>}
    </main>
  );
}
