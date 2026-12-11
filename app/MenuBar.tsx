'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';

type Item = { label: string; href: string; key?: string; note?: string };
const MENUS: { id: string; label: string; items: Item[] }[] = [
  { id: 'entry', label: 'Entry Forms', items: [
    { label: 'Credit Sales', href: '/billing', key: 'F4' },
    { label: 'Receipts', href: '/receipts' },
    { label: 'Customer Master', href: '/admin?tab=customers' },
    { label: 'Branch Master', href: '/admin?tab=branches', key: 'F3' },
  ] },
  { id: 'report', label: 'Report', items: [{ label: 'Bills', href: '/bills' }] },
  { id: 'tools', label: 'Tools', items: [
    { label: 'Bills: Tally XML export / push', href: '/bills' },
    { label: 'Bills: Tally JSON export / sync', href: '/bills' },
    { label: 'Receipts: Tally JSON export / sync', href: '/receipts' },
    { label: 'Tally Settings', href: '/admin?tab=tally' },
  ] },
];

export default function MenuBar({ company }: { company: string }) {
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);

  const go = useCallback((href: string) => {
    setOpen(null);
    // an unsaved new bill on the billing screen: ask before leaving
    if (path.startsWith('/billing') && document.body.dataset.billDirty === '1' &&
      !confirm('This bill is not saved. Leave and lose it?')) return;
    router.push(href);
  }, [path, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null);
      if (e.key !== 'F3' && e.key !== 'F4') return;
      e.preventDefault(); // stop the browser's own F3 / F4
      if (document.body.dataset.printOpen === '1') return; // print modal open: do nothing
      go(e.key === 'F3' ? '/admin?tab=branches' : '/billing');
    };
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(null); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', onDown); };
  }, [go]);

  return (
    <header className="print:hidden border-b border-slate-300 bg-white">
      <nav ref={ref} className="mx-auto flex h-11 max-w-[1400px] items-center gap-1 px-4">
        <span className="mr-4 whitespace-nowrap text-[15px] font-bold text-brand">{company}</span>
        {MENUS.map(m => (
          <div key={m.id} className="relative">
            <button onClick={() => setOpen(open === m.id ? null : m.id)}
              className={`h-8 rounded-md px-3 text-sm font-medium hover:bg-slate-100 ${open === m.id ? 'bg-slate-100' : ''}`}>{m.label} ▾</button>
            {open === m.id && (
              <div className="absolute left-0 top-9 z-50 min-w-[250px] rounded-md border border-slate-300 bg-white py-1 shadow-md">
                {m.items.map(it => (
                  <button key={it.label} onClick={() => go(it.href)}
                    className="flex w-full items-center justify-between gap-6 px-3 py-1.5 text-left text-sm hover:bg-brand-50">
                    <span>{it.label}</span>{it.key && <kbd>{it.key}</kbd>}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </nav>
    </header>
  );
}
