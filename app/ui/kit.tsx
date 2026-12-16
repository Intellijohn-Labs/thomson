'use client';
// Shared look for every page: page shell with sticky action bar, cards, fields, buttons with icons, toasts.
// Visual only - no business logic lives here (useStatus / DateInp keep the behaviour the pages already had).
import React, { useCallback, useEffect, useRef, useState } from 'react';

/* ---------- dates typed as dd/mm/yyyy ---------- */
export const dmy = (iso: string) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
export const parseDmy = (t: string) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3]; const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/* ---------- icons (Lucide-style, inline so no extra package is needed) ---------- */
const PATHS: Record<string, React.ReactNode> = {
  save: <><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z" /><polyline points="17 21 17 13 7 13 7 21" /><polyline points="7 3 7 8 15 8" /></>,
  trash: <><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6M14 11v6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /></>,
  left: <polyline points="15 18 9 12 15 6" />,
  right: <polyline points="9 18 15 12 9 6" />,
  printer: <><polyline points="6 9 6 2 18 2 18 9" /><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" /><rect x="6" y="14" width="12" height="8" /></>,
  eye: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /></>,
  x: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
  plus: <><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></>,
  search: <><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>,
  send: <><line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" /></>,
  download: <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></>,
  check: <polyline points="20 6 9 17 4 12" />,
  chevron: <polyline points="6 9 12 15 18 9" />,
  undo: <><polyline points="1 4 1 10 7 10" /><path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" /></>,
};
export const Icon = ({ name, className = 'h-4 w-4' }: { name: keyof typeof PATHS | string; className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">{PATHS[name]}</svg>
);

/* ---------- buttons ---------- */
export const Spinner = ({ className = 'h-4 w-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" className={`animate-spin ${className}`} aria-hidden="true">
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
    <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
type BtnProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { icon?: string; variant?: 'default' | 'primary' | 'danger'; loading?: boolean };
/** Shows a spinner and is disabled while `loading` is true, or while its async onClick is still running (instant tap feedback). */
export const Btn = React.forwardRef<HTMLButtonElement, BtnProps>(function Btn({ icon, variant = 'default', loading, disabled, onClick, className = '', children, ...rest }, ref) {
  const [running, setRunning] = useState(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const v = variant === 'primary' ? 'btn-primary' : variant === 'danger' ? 'btn-danger' : '';
  const busy = !!loading || running;
  const click = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (busy) return;
    const r: unknown = onClick?.(e);
    if (r && typeof (r as Promise<unknown>).then === 'function') {
      setRunning(true);
      const done = () => { if (mounted.current) setRunning(false); };
      (r as Promise<unknown>).then(done, done);
    }
  };
  return (
    <button ref={ref} type="button" className={`btn ${v} ${className}`} disabled={disabled || busy} aria-busy={busy || undefined} onClick={click} {...rest}>
      {busy ? <Spinner /> : icon && <Icon name={icon} />}{children}
    </button>
  );
});

/* ---------- layout ---------- */
export const Card = ({ title, aside, children, className = '' }: { title?: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={`rounded-lg border border-slate-200 bg-white shadow-sm ${className}`}>
    {(title || aside) && (
      <div className="card-hd flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
        <h2 className="text-sm font-semibold text-slate-800">{title}</h2>{aside}
      </div>
    )}
    <div className="card-bd p-4">{children}</div>
  </section>
);

export const Field = ({ label, hint, className = '', children }: { label: React.ReactNode; hint?: React.ReactNode; className?: string; children: React.ReactNode }) => (
  <label className={`block ${className}`}>
    <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
    {children}
    {hint && <span className="mt-0.5 block text-xs text-slate-500">{hint}</span>}
  </label>
);

/** Input that takes part in "Enter = next field". */
export const TextIn = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement> & { num?: boolean }>(function TextIn({ num, className = '', ...rest }, ref) {
  return <input ref={ref} data-f="" autoComplete="off" className={`inp ${num ? 'num' : ''} ${className}`} onFocus={e => e.currentTarget.select()} {...rest} />;
});
/** Password box with a Show/Hide eye button inside its right edge (the button never submits the form). */
export const PassIn = React.forwardRef<HTMLInputElement, Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'>>(function PassIn({ className = '', ...rest }, ref) {
  const [show, setShow] = React.useState(false);
  return (
    <span className="pw-wrap">
      <input ref={ref} data-f="" autoComplete="off" className={`inp pw-in ${className}`} onFocus={e => e.currentTarget.select()} {...rest} type={show ? 'text' : 'password'} />
      <button type="button" className="pw-eye" aria-label={show ? 'Hide password' : 'Show password'} aria-pressed={show} title={show ? 'Hide password' : 'Show password'} onClick={() => setShow(v => !v)}>
        {show ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5" aria-hidden="true"><path d="M17.94 17.94A10.5 10.5 0 0 1 12 20C5 20 1 12 1 12a18.6 18.6 0 0 1 5.06-5.94M9.9 4.24A9.8 9.8 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19M14.12 14.12A3 3 0 1 1 9.88 9.88M1 1l22 22" /></svg> : <Icon name="eye" className="h-5 w-5" />}
      </button>
    </span>
  );
});
export const SelectIn = ({ className = '', children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <select data-f="" className={`inp ${className}`} {...rest}>{children}</select>
);

export function DateIn({ value, onChange, className = '', ...rest }: { value: string; onChange: (iso: string) => void; className?: string; 'aria-label'?: string; onKeyDown?: React.KeyboardEventHandler<HTMLInputElement> }) {
  const [text, setText] = useState(dmy(value));
  useEffect(() => { setText(dmy(value)); }, [value]);
  return <TextIn {...rest} className={className} placeholder="dd/mm/yyyy" value={text}
    onChange={e => { setText(e.target.value); if (e.target.value.trim() === '') onChange(''); else { const iso = parseDmy(e.target.value); if (iso) onChange(iso); } }}
    onBlur={() => setText(dmy(value))} />;
}

/** Table styling used by every list. */
export const tableWrap = 'overflow-auto rounded-lg border border-slate-200 bg-white shadow-sm';
export const tbl = 'w-full min-w-max text-sm';
export const thc = 'sticky top-0 z-10 whitespace-nowrap border-b border-slate-200 bg-slate-50 px-3 py-2 text-left text-[13px] font-semibold uppercase tracking-wide text-slate-500';
export const tdc = 'whitespace-nowrap px-3 py-2';

/** Page shell: title, content, sticky action bar. Enter moves to the next [data-f] field; Esc leaves a field. */
export function Page({ title, badge, onLastEnter, actions, children, wide, status }: {
  status?: string; title: string; badge?: React.ReactNode; onLastEnter?: () => void; actions: React.ReactNode; children: React.ReactNode; wide?: boolean;
}) {
  const onKey = (e: React.KeyboardEvent<HTMLElement>) => {
    const t = e.target as HTMLElement;
    if (!t.matches?.('[data-f]')) return;
    if (e.key === 'Escape') { t.blur(); return; }
    if (e.key !== 'Enter' || e.defaultPrevented || t.tagName === 'TEXTAREA' || (t as HTMLInputElement).type === 'checkbox') return;
    e.preventDefault();
    const all = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('[data-f]')).filter(x => !(x as HTMLInputElement).disabled);
    const i = all.indexOf(t);
    if (i >= 0 && i < all.length - 1) { all[i + 1].focus(); (all[i + 1] as HTMLInputElement).select?.(); }
    else onLastEnter?.();
  };
  return (
    <main className="min-h-[calc(100vh-57px)] bg-slate-50 pb-6 text-slate-800 sm:pb-28" onKeyDown={onKey}>
      <div className={`pg mx-auto px-4 py-4 ${wide ? 'max-w-[1400px]' : 'max-w-[1280px]'}`}>
        <div className="pg-title mb-3 flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold text-slate-900">{title}</h1>{badge}
        </div>
        {children}
      </div>
      <div className="border-t border-slate-200 bg-white sm:fixed sm:inset-x-0 sm:bottom-0 sm:z-40 sm:border-t sm:bg-white/95 sm:backdrop-blur print:hidden">
        <div className={`mx-auto grid grid-cols-2 gap-2 px-4 py-3 sm:flex sm:flex-wrap sm:items-center sm:pl-16 ${wide ? 'max-w-[1400px]' : 'max-w-[1280px]'}`}>{actions}</div>
        {status && <div className={`mx-auto px-4 pb-2 font-mono text-[11px] uppercase tracking-wide text-slate-500 sm:pl-16 ${wide ? 'max-w-[1400px]' : 'max-w-[1280px]'}`}>{status}</div>}
      </div>
    </main>
  );
}

/* ---------- messages and yes/no questions (shown as a toast above the action bar) ---------- */
export const Toast = ({ type, children }: { type?: 'ok' | 'err' | 'warn'; children: React.ReactNode }) => (
  <div role="status" className={`fixed bottom-4 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-md px-4 sm:bottom-[72px] py-2 text-sm font-medium shadow-lg ${type === 'err' ? 'bg-red-600 text-white' : type === 'warn' ? 'bg-amber-100 text-amber-900 ring-1 ring-amber-300' : 'bg-slate-900 text-white'}`}>{children}</div>
);

export function useStatus(hint?: { type: 'ok' | 'err' | 'warn'; text: string } | null) {
  const [msg, setMsgState] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [q, setQ] = useState<{ text: string; done: (v: boolean) => void } | null>(null);
  useEffect(() => {
    if (!msg || msg.type === 'err') return;
    const t = setTimeout(() => setMsgState(null), 6000);
    return () => clearTimeout(t);
  }, [msg]);
  const say = useCallback((type: 'ok' | 'err', text: string) => setMsgState({ type, text }), []);
  const ask = useCallback((text: string) => new Promise<boolean>(res => setQ({ text, done: res })), []);
  const answer = useCallback((v: boolean) => { setQ(cur => { cur?.done(v); return null; }); }, []);
  useEffect(() => {
    if (!q) return;
    const h = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === 'y' || k === 'enter') { e.preventDefault(); e.stopPropagation(); answer(true); }
      else if (k === 'n' || k === 'escape') { e.preventDefault(); e.stopPropagation(); answer(false); }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, [q, answer]);
  const bar = q
    ? <div role="alertdialog" className="bar-in fixed bottom-4 left-1/2 z-50 flex max-w-[92vw] sm:bottom-[72px] -translate-x-1/2 items-center gap-3 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white shadow-lg">
        <span>{q.text}</span>
        <button className="rounded bg-white px-2.5 py-1 text-xs font-semibold text-slate-900" autoFocus onClick={() => answer(true)}>Yes (Y)</button>
        <button className="rounded bg-slate-700 px-2.5 py-1 text-xs font-semibold text-white" onClick={() => answer(false)}>No (N)</button>
      </div>
    : msg ? <Toast type={msg.type}>{msg.text}</Toast>
    : hint ? <Toast type={hint.type}>{hint.text}</Toast> : null;
  return { say, ask, bar, clear: () => setMsgState(null) };
}
