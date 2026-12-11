'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect } from 'react';

const TABS = [
  { label: 'New Bill', href: '/billing', match: '/billing', hint: 'F4' },
  { label: 'Bills', href: '/bills', match: '/bills' },
  { label: 'Receipts', href: '/receipts', match: '/receipts' },
  { label: 'Settings', href: '/admin', match: '/admin', hint: 'F3 = branches' },
];

export default function MenuBar({ company }: { company: string }) {
  const router = useRouter();
  const path = usePathname();

  const go = useCallback((href: string) => {
    // an unsaved new bill on the billing screen: ask before leaving
    if (path.startsWith('/billing') && document.body.dataset.billDirty === '1' &&
      !confirm('This bill has not been saved.\n\nLeave this page and lose it?')) return;
    router.push(href);
  }, [path, router]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'F3' && e.key !== 'F4') return;
      e.preventDefault(); // stop the browser's own F3 / F4
      if (document.body.dataset.printOpen === '1') return; // print window open: do nothing
      go(e.key === 'F3' ? '/admin?tab=branches' : '/billing');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  return (
    <header className="print:hidden border-b border-slate-300 bg-white">
      <nav className="mx-auto flex h-14 max-w-[1400px] items-end gap-1 px-4">
        <span className="mb-3 mr-6 hidden whitespace-nowrap text-[15px] font-bold text-brand lg:block">{company}</span>
        {TABS.map(t => {
          const active = path.startsWith(t.match);
          return (
            <button key={t.label} onClick={() => go(t.href)} title={t.hint}
              className={`h-11 rounded-t-md border-x border-t px-6 text-base font-semibold ${active
                ? 'border-slate-300 bg-page text-brand'
                : 'border-transparent text-slate-600 hover:bg-slate-100'}`}
              style={active ? { marginBottom: -1 } : undefined}>{t.label}</button>
          );
        })}
      </nav>
    </header>
  );
}
