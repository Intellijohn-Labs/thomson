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
    <header className="print:hidden">
      <div className="cs-title">{company}</div>
      <div className="cs-menu" ref={ref}>
        {MENUS.map(m => (
          <div key={m.label}>
            <button className={`top ${open === m.label ? 'on' : ''}`}
              onClick={() => setOpen(o => (o === m.label ? null : m.label))}
              onMouseEnter={() => open && setOpen(m.label)}>{m.label}</button>
            {open === m.label && (
              <div className="drop">
                {m.items.map((it, i) => it === 'sep' ? <hr key={i} /> : (
                  <button key={it.label} onClick={() => run(it)}><span>{it.label}</span><span>{it.hint ?? ''}</span></button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </header>
  );
}
