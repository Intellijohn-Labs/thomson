'use client';
import { useActionState } from 'react';
import { COMPANY } from '../../lib/company';
import { Icon, Toast } from '../ui/kit';
import { login } from './actions';

/** Small sign-in window, like the old software: "SoftPro - THOMSON AGENCIES" with Name and Password. */
export default function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState(login, null);
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <form action={action} className="w-full max-w-xs overflow-hidden rounded-lg border border-slate-300 bg-white shadow-md">
        <div className="bg-slate-800 px-4 py-2 text-sm font-semibold tracking-wide text-white">SoftPro - {COMPANY.short}</div>
        <div className="space-y-3 p-4">
          <input type="hidden" name="next" value={next} />
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Name</span>
            <input className="inp" name="name" aria-label="Name" autoFocus autoComplete="username" /></label>
          <label className="block"><span className="mb-1 block text-xs font-medium text-slate-600">Password</span>
            <input className="inp" name="password" type="password" aria-label="Password" autoComplete="current-password" /></label>
          <button type="submit" disabled={pending} className="btn btn-primary w-full"><Icon name="check" />Login</button>
        </div>
      </form>
      {state?.error && <Toast type="err">{state.error}</Toast>}
    </main>
  );
}
