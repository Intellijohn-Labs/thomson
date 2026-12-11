'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { logout } from './login/actions';

type Item = { label: string; href: string; hint?: string; action?: 'print' | 'logout' } | 'sep';
const MENUS: { label: string; items: Item[] }[] = [
  { label: 'File', items: [
    { label: 'New Credit Sales Bill', href: '/billing', hint: 'F4' },
    { label: 'Bills', href: '/bills' },
    'sep',
    { label: 'Log out', href: '/login', action: 'logout' },
  ] },
  { label: 'Entry Forms', items: [
    { label: 'Credit Sales', href: '/billing', hint: 'F4' },
    { label: 'Receipts', href: '/receipts' },
    'sep',
    { label: 'Customer Master', href: '/admin?tab=customers' },
    { label: 'Branch Master', href: '/admin?tab=branches', hint: 'F3' },
    { label: 'Feed Items', href: '/admin?tab=feeds' },
  ] },
  { label: 'Report', items: [
    { label: 'Bills', href: '/bills' },
  ] },
  { label: 'Tools', items: [
    { label: 'Print Bill (other paper sizes)...', href: '/billing', action: 'print' },
    'sep',
    { label: 'Send to Tally (Bills)', href: '/bills' },
    { label: 'Send to Tally (Receipts)', href: '/receipts' },
    { label: 'Tally Settings', href: '/admin?tab=tally' },
  ] },
];

export default function MenuBar({ company }: { company: string }) {
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const [drawer, setDrawer] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const run = (it: { href: string; action?: 'print' | 'logout' }) => {
    if (it.action === 'logout') { setOpen(null); setDrawer(false); logout(); return; }
    if (it.action === 'print') {
      setOpen(null); setDrawer(false);
      if (path.startsWith('/billing')) window.dispatchEvent(new Event('thomson:print-window'));
      else alert('Open a bill on the Credit Sales screen first, then choose this again.');
      return;
    }
    go(it.href);
  };

  const go = useCallback((href: string) => {
    setOpen(null); setDrawer(false);
    // an unsaved new bill on the billing screen: ask before leaving
    if (path.startsWith('/billing') && document.body.dataset.billDirty === '1' &&
      !confirm('This bill has not been saved.\n\nLeave this page and lose it?')) return;
    router.push(href);
  }, [path, router]);

  // warm up every menu destination so page changes feel instant
  useEffect(() => {
    MENUS.forEach(m => m.items.forEach(it => { if (it !== 'sep' && !it.action) router.prefetch(it.href); }));
  }, [router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOpen(null); setDrawer(false); }
      if (e.key !== 'F3' && e.key !== 'F4') return;
      e.preventDefault(); // stop the browser's own F3 / F4
      if (document.body.dataset.printOpen === '1') return; // print window open: do nothing
      go(e.key === 'F3' ? '/admin?tab=branches' : '/billing');
    };
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null); };
    window.addEventListener('keydown', onKey); window.addEventListener('mousedown', down);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', down); };
  }, [go]);

  if (path === '/login') return null; // nothing to open before logging in
  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white print:hidden">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-6 px-4">
        <span className="min-w-0 flex-1 truncate text-sm font-bold tracking-tight text-brand md:flex-none md:whitespace-nowrap md:text-[15px]">{company}</span>
        <button type="button" aria-label="Menu" aria-expanded={drawer} onClick={() => setDrawer(d => !d)}
          className="flex h-11 w-11 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 md:hidden">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="h-6 w-6">
            {drawer ? <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></> : <><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" /></>}
          </svg>
        </button>
        <nav className="hidden items-center gap-1 md:flex" ref={ref}>
          {MENUS.map(m => (
            <div key={m.label} className="relative">
              <button
                className={`flex h-9 items-center gap-1 rounded-md px-3 text-sm font-medium transition-colors ${open === m.label ? 'bg-brand-50 text-brand' : 'text-slate-700 hover:bg-slate-100'}`}
                onClick={() => setOpen(o => (o === m.label ? null : m.label))}
                onMouseEnter={() => open && setOpen(m.label)}>
                {m.label}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 opacity-60"><polyline points="6 9 12 15 18 9" /></svg>
              </button>
              {open === m.label && (
                <div className="absolute left-0 top-full z-50 mt-1 min-w-[230px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                  {m.items.map((it, i) => it === 'sep' ? <hr key={i} className="my-1 border-slate-100" /> : (
                    <button key={it.label} onClick={() => run(it)}
                      className="flex w-full items-center justify-between gap-6 px-3 py-2 text-left text-sm text-slate-700 hover:bg-brand-50 hover:text-brand">
                      <span>{it.label}</span>{it.hint && <kbd>{it.hint}</kbd>}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </nav>
      </div>
      {drawer && (
        <div className="fixed inset-x-0 bottom-0 top-14 z-50 md:hidden" role="dialog" aria-label="Menu">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[85vw] max-w-xs overflow-y-auto bg-white py-2 shadow-xl">
            {MENUS.map(m => (
              <div key={m.label} className="py-1">
                <div className="px-4 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{m.label}</div>
                {m.items.map((it, i) => it === 'sep' ? <hr key={i} className="my-1 border-slate-100" /> : (
                  <button key={it.label} onClick={() => run(it)}
                    className="flex min-h-[44px] w-full items-center px-4 text-left text-sm text-slate-700 active:bg-brand-50">{it.label}</button>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
