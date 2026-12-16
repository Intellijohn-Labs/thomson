'use client';
import { useActionState, useState } from 'react';
import { Icon, Spinner, Toast } from '../ui/kit';
import { login, register } from './actions';

const lab = 'mb-1 block text-sm font-medium text-slate-700';

/** Sign-in window with a "Create Account" tab. Works on a phone (full width, big touch targets). */
export default function LoginForm({ next, company, canRegister, noAccounts }: { next: string; company: string; canRegister: boolean; noAccounts: boolean }) {
  const [tab, setTab] = useState<'login' | 'create'>(noAccounts ? 'create' : 'login');
  const [ls, lAction, lPending] = useActionState(login, null);
  const [rs, rAction, rPending] = useActionState(register, null);
  const state = tab === 'login' ? ls : rs;
  const tabCls = (t: string) => `flex-1 px-3 py-3 text-sm font-bold transition-colors ${tab === t ? 'text-[#14532D]' : 'text-slate-500 hover:text-slate-700'}`;
  const [focus, setFocus] = useState(false);
  const busy = lPending || rPending;
  return (
    <main className="lg-bg flex min-h-screen items-center justify-center px-4 py-8" onFocusCapture={() => setFocus(true)} onBlurCapture={() => setFocus(false)}>
      <div className="lg-grain" aria-hidden>{Array.from({ length: 12 }, (_, i) => <span key={i} style={{ left: `${(i * 8.3 + 4) % 100}%`, animationDelay: `${(i * 1.3) % 9}s`, animationDuration: `${9 + (i % 4) * 2}s` }} className={i % 3 === 0 ? 'lg-feather' : ''} />)}</div>
      <svg className="lg-field" viewBox="0 0 1200 160" preserveAspectRatio="none" aria-hidden>
        <path d="M0 90 Q200 40 420 85 T840 75 T1200 60 V160 H0Z" fill="#166534" opacity=".35" />
        <path d="M0 115 Q260 70 520 112 T1200 100 V160 H0Z" fill="#14532D" opacity=".55" />
        <g stroke="#F59E0B" strokeWidth="2" fill="none" opacity=".7">{Array.from({ length: 22 }, (_, i) => <path key={i} d={`M${40 + i * 54} 160 q-3 -30 ${i % 2 ? 6 : -6} -52 m0 12 q-8 -6 -10 -14 m10 14 q8 -6 10 -14`} />)}</g>
      </svg>
      <div className={`lg-card relative w-full max-w-sm overflow-hidden rounded-2xl border border-amber-200/70 shadow-2xl ${focus ? 'lg-watch' : ''} ${busy ? 'lg-busy' : ''}`}>
        <div className="lg-head flex items-center gap-4 px-5 py-4 text-white">
          <svg className="lg-mascot shrink-0" viewBox="0 0 120 80" width="104" height="70" aria-hidden>
            <g className="lg-sack"><path d="M72 30 q-6 -8 6 -10 h22 q12 2 6 10 l4 40 q0 6 -8 6 h-26 q-8 0 -8 -6Z" fill="#D6B07A" stroke="#92602A" strokeWidth="2" /><path d="M78 22 q10 6 22 0" fill="none" stroke="#92602A" strokeWidth="2" /><rect x="76" y="40" width="28" height="18" rx="3" fill="#FFFBEB" /><text x="90" y="53" textAnchor="middle" fontSize="10" fontWeight="800" fill="#14532D">FEED</text></g>
            <g className="lg-rooster">
              <path d="M18 40 q-14 -6 -12 -22 q10 6 14 16Z" fill="#DC2626" /><path d="M20 42 q-16 0 -16 -14 q12 2 16 12Z" fill="#F59E0B" /><path d="M22 44 q-14 6 -18 -6 q12 -2 18 6Z" fill="#166534" />
              <ellipse cx="34" cy="50" rx="19" ry="16" fill="#F59E0B" /><path d="M30 52 q8 10 18 -2 q-4 -6 -18 2Z" fill="#B45309" opacity=".5" />
              <circle cx="48" cy="30" r="12" fill="#FDBA74" /><path d="M42 20 q2 -9 7 -3 q3 -8 8 0 q6 -3 4 5 q-8 4 -19 -2Z" fill="#DC2626" />
              <path d="M58 30 l11 4 l-11 4Z" fill="#EA580C" /><path d="M56 40 q4 8 -2 10 q-6 -4 2 -10Z" fill="#DC2626" />
              <circle cx="51" cy="28" r="3.4" fill="#fff" /><circle className="lg-pupil" cx="52" cy="28" r="1.7" fill="#1c1917" />
              <path d="M28 66 v8 m0 0 l-5 2 m5 -2 l5 2 M40 66 v8 m0 0 l-5 2 m5 -2 l5 2" stroke="#EA580C" strokeWidth="2.5" strokeLinecap="round" fill="none" />
            </g>
          </svg>
          <div><div className="text-lg font-extrabold leading-tight tracking-tight">{company}</div><div className="text-sm text-amber-100/90">Poultry feed billing &amp; ERP</div></div>
        </div>
        <div className="relative flex border-b border-amber-200 bg-amber-50/70" role="tablist">
          <button type="button" role="tab" aria-selected={tab === 'login'} className={tabCls('login')} onClick={() => setTab('login')}>Sign In</button>
          <button type="button" role="tab" aria-selected={tab === 'create'} className={tabCls('create')} onClick={() => setTab('create')}>Create Account</button>
          <span className="lg-ink" style={{ transform: tab === 'login' ? 'translateX(0)' : 'translateX(100%)' }} />
        </div>
        <div key={tab} className="lg-panel bg-[#FFFDF5]">
        {tab === 'login' ? (
          <form action={lAction} className="space-y-4 p-5">
            <input type="hidden" name="next" value={next} />
            <label className="block"><span className={lab}>Login name</span>
              <input className="inp" name="name" defaultValue={ls?.name ?? ''} key={ls?.name ?? ''} aria-label="Login name" autoFocus autoComplete="username" autoCapitalize="none" /></label>
            <label className="block"><span className={lab}>Password</span>
              <input className="inp" name="password" type="password" aria-label="Password" autoComplete="current-password" /></label>
            <button type="submit" disabled={lPending} className="lg-btn"><span className="inline-flex items-center justify-center gap-2">{lPending ? <><Spinner />Checking...</> : <><Icon name="check" />Sign In</>}</span></button>
          </form>
        ) : !canRegister ? (
          <div className="p-5 text-sm text-slate-700">Creating accounts is closed. Ask the owner to set a registration code (File &gt; Manage Users), then come back here.</div>
        ) : (
          <form action={rAction} className="space-y-3 p-5">
            {noAccounts && <p className="rounded-md bg-amber-100 px-3 py-2 text-sm text-amber-900">No account exists yet. Create the first account to start.</p>}
            <label className="block"><span className={lab}>Login name</span>
              <input className="inp" name="name" defaultValue={rs?.name ?? ''} key={rs?.name ?? ''} aria-label="New login name" autoComplete="username" autoCapitalize="none" /></label>
            <label className="block"><span className={lab}>Password</span>
              <input className="inp" name="password" type="password" aria-label="New password" autoComplete="new-password" /></label>
            <label className="block"><span className={lab}>Confirm password</span>
              <input className="inp" name="again" type="password" aria-label="Confirm password" autoComplete="new-password" /></label>
            <label className="block"><span className={lab}>Admin Registration Code</span>
              <input className="inp" name="code" type="password" aria-label="Admin Registration Code" autoComplete="off" /></label>
            <button type="submit" disabled={rPending} className="lg-btn"><span className="inline-flex items-center justify-center gap-2">{rPending ? <><Spinner />Creating...</> : 'Create Account'}</span></button>
          </form>
        )}
        </div>
      </div>
      {state?.error && <Toast type="err">{state.error}</Toast>}
    </main>
  );
}
