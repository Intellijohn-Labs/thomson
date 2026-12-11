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
  const ref = useRef<HTMLDivElement>(null);

  const run = (it: { href: string; action?: 'print' | 'logout' }) => {
    if (it.action === 'logout') { setOpen(null); logout(); return; }
    if (it.action === 'print') {
      setOpen(null);
      if (path.startsWith('/billing')) window.dispatchEvent(new Event('thomson:print-window'));
      else alert('Open a bill on the Credit Sales screen first, then choose this again.');
      return;
    }
    go(it.href);
  };

  const go = useCallback((href: string) => {
    setOpen(null);
    // an unsaved new bill on the billing screen: ask before leaving
    if (path.startsWith('/billing') && document.body.dataset.billDirty === '1' &&
      !confirm('This bill has not been saved.\n\nLeave this page and lose it?')) return;
    router.push(href);
  }, [path, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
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
        <span className="whitespace-nowrap text-[15px] font-bold tracking-tight text-brand">{company}</span>
        <nav className="flex items-center gap-1" ref={ref}>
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
    </header>
  );
}
