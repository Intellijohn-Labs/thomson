'use client';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { logout } from './login/actions';
import { useStatus } from './ui/kit';

type Item = { label: string; href?: string; hint?: string; action?: 'print' | 'logout' | 'refresh' | 'backup'; disabled?: boolean; needsClosedDay?: boolean; children?: Item[] } | 'sep';

// Screens that are already built. Any other menu target opens the "not built yet" window instead of failing.
const BUILT = new Set(['/billing', '/bills', '/receipts', '/admin', '/cash-sales', '/purchase', '/agency', '/day', '/rates', '/password', '/golive', '/import', '/users']);
const target = (it: { label: string; href?: string }) => {
  const h = it.href ?? '';
  const base = h.split('?')[0];
  return BUILT.has(base) || BUILT_PREFIX.some(p => base.startsWith(p)) ? h : `/soon?name=${encodeURIComponent(it.label)}`;
};
const BUILT_PREFIX: string[] = ['/reports/'];

const SPLIT = (group: string, kind: 'cash' | 'credit'): Item => ({
  label: `${group} ${kind === 'cash' ? 'Cash' : 'Credit'}`, href: `/reports/splitup-${group.toLowerCase().replace(/[^a-z]/g, '')}-${kind}`,
});
const MENUS: { label: string; items: Item[] }[] = [
  { label: 'File', items: [
    { label: 'Agency Address', href: '/agency' },
    { label: 'Rates & Bags', href: '/rates' },
    { label: 'Manage Users', href: '/users' },
    { label: 'Change My Password', href: '/password' },
    { label: 'Backup', href: '/api/backup', action: 'backup' },
    { label: 'Go-live Check', href: '/golive' },
    { label: 'Import (CSV / Excel)', href: '/import' },
    { label: 'Refresh', action: 'refresh' },
    'sep',
    { label: 'Rebuild Index', disabled: true },
    'sep',
    { label: 'Day Sales Closing', href: '/day?mode=close' },
    { label: 'Day Sales Opening', href: '/day?mode=open', needsClosedDay: true },
    'sep',
    { label: 'User Login...', href: '/login', action: 'logout' },
    { label: 'Exit', href: '/login', action: 'logout' },
  ] },
  { label: 'Entry Forms', items: [
    { label: 'Purchase', href: '/purchase' },
    'sep',
    { label: 'Credit Bill Customer Master', href: '/admin?tab=customers' },
    { label: 'Cash Bill Customer Master', href: '/admin?tab=cashcustomers', hint: 'F2' },
    { label: 'Branch Master', href: '/admin?tab=branches', hint: 'F3' },
    'sep',
    { label: 'Credit Sales', href: '/billing', hint: 'F4' },
    { label: 'Cash Sales', href: '/cash-sales', hint: 'F5' },
    'sep',
    { label: 'Receipts', href: '/receipts' },
    { label: 'Feed Items', href: '/admin?tab=feeds' },
  ] },
  { label: 'Report', items: [
    { label: 'Credit Sales Statement', href: '/reports/credit-statement', hint: 'F6' },
    { label: 'Cash Sales Statement', href: '/reports/cash-statement', hint: 'F7' },
    { label: 'Sales Splitup', children: [
      SPLIT('Pre-starter', 'cash'), SPLIT('Pre-starter', 'credit'), SPLIT('Starter', 'cash'), SPLIT('Starter', 'credit'), SPLIT('Finisher', 'cash'), SPLIT('Finisher', 'credit'),
    ] },
    'sep',
    { label: 'Credit Bill wise Statement', href: '/reports/credit-billwise', hint: 'F8' },
    { label: 'Cash Bill wise Statement', href: '/reports/cash-billwise', hint: 'F9' },
    'sep',
    { label: 'Customer wise Report', href: '/reports/customer-wise', hint: 'F11' },
    { label: 'Sales Summary', href: '/reports/summary', hint: 'F12' },
    'sep',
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
// function-key shortcuts (Alt+F11 / Alt+F12 as well, because browsers keep F11 for full screen and F12 for developer tools)
const FKEYS: Record<string, [string, string]> = {
  F2: ['/admin?tab=cashcustomers', 'Cash Bill Customer Master'], F3: ['/admin?tab=branches', 'Branch Master'], F4: ['/billing', 'Credit Sales'], F5: ['/cash-sales', 'Cash Sales'],
  F6: ['/reports/credit-statement', 'Credit Sales Statement'], F7: ['/reports/cash-statement', 'Cash Sales Statement'],
  F8: ['/reports/credit-billwise', 'Credit Bill wise Statement'], F9: ['/reports/cash-billwise', 'Cash Bill wise Statement'],
  F11: ['/reports/customer-wise', 'Customer wise Report'], F12: ['/reports/summary', 'Sales Summary'],
};
const ALL_ITEMS = (items: Item[]): Item[] => items.flatMap(i => (i === 'sep' ? [] : i.children ? [i, ...ALL_ITEMS(i.children)] : [i]));

export default function MenuBar({ company, authOn = true }: { company: string; authOn?: boolean }) {
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState<string | null>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [focusMenu, setFocusMenu] = useState<string | null>(null); // open a menu from the keyboard and focus its first item
  const [focusSub, setFocusSub] = useState<string | null>(null); // open a submenu from the keyboard and focus its first item
  const [drawer, setDrawer] = useState(false);
  const [hasClosed, setHasClosed] = useState(false);
  const first = useRef(true); // also look once when the page opens, so the File menu can show the backup reminder
  const [backupToday, setBackupToday] = useState(true); // false = remind: no backup downloaded today
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!focusMenu || open !== focusMenu) return;
    document.querySelector<HTMLElement>(`[data-menu="${focusMenu}"] > button:not(:disabled), [data-menu="${focusMenu}"] > div > button:not(:disabled)`)?.focus();
    setFocusMenu(null);
  }, [focusMenu, open]);
  useEffect(() => {
    if (!focusSub) return;
    document.querySelector<HTMLElement>(`[data-sub-menu="${focusSub}"] > button:not(:disabled)`)?.focus();
    setFocusSub(null);
  }, [focusSub, sub]);

  // Up / Down move between the items of an open menu; Right opens a submenu, Left closes it
  const moveFocus = (e: React.KeyboardEvent<HTMLElement>, sel: string) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(sel));
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (!items.length) return;
    e.preventDefault(); e.stopPropagation();
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
  };

  const st = useStatus(); // Yes (Y) / No (N) question in the black status bar
  const ask = st.ask;
  const closeAll = () => { setOpen(null); setSub(null); setDrawer(false); };

  const go = useCallback(async (href: string) => {
    closeAll();
    // an unsaved new bill on a sales screen: ask before leaving
    if (document.body.dataset.billDirty === '1' && !(await ask('This bill has not been saved. Leave this page and lose it?'))) return;
    // Credit Sales / Cash Sales chosen while that screen is already open: give a blank bill (the page itself would not change)
    const base = href.split('?')[0];
    if ((base === '/billing' || base === '/cash-sales') && base === path && !href.includes('?')) {
      window.dispatchEvent(new Event('thomson:new-bill'));
      window.history.replaceState(null, '', base);
      return;
    }
    router.push(href);
  }, [router, path, ask]);

  const run = (it: Exclude<Item, 'sep'>) => {
    if (it.disabled || (it.needsClosedDay && !hasClosed)) return;
    if (it.action === 'logout') { closeAll(); logout(); return; }
    if (it.action === 'refresh') { closeAll(); router.refresh(); return; }
    if (it.action === 'backup') { closeAll(); window.location.href = '/api/backup'; return; }
    if (it.action === 'print') {
      closeAll();
      if (path.startsWith('/billing') || path.startsWith('/cash-sales')) window.dispatchEvent(new Event('thomson:print-window'));
      else alert('Open a bill on the Credit Sales screen first, then choose this again.');
      return;
    }
    go(target(it));
  };

  // which days are closed (decides whether "Day Sales Opening" is available); read when the File menu opens
  useEffect(() => {
    if (open !== 'File' && !drawer && !first.current) return;
    first.current = false;
    fetch('/api/day/closed').then(r => (r.ok ? r.json() : { days: [] })).then(j => { setHasClosed((j.days ?? []).length > 0); setBackupToday(j.backupToday !== false); }).catch(() => setHasClosed(false));
  }, [open, drawer]);

  // Warm up only the item the pointer is on. (Warming every menu page on every screen made each screen run ~15 other pages' database queries.)
  const warm = (it: { href?: string; action?: string }) => {
    if (it.href && !it.action) { const t = target(it as { label: string; href?: string }); if (!t.startsWith('/soon')) router.prefetch(t); }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
      const mapped = FKEYS[e.key];
      const isF = /^F(2|3|4|5|6|7|8|9|11|12)$/.test(e.key);
      if (e.key === 'F3' && document.body.dataset.f3Local === '1') return; // a screen (Purchase) uses F3 itself
      if (!isF || e.ctrlKey || e.metaKey || e.shiftKey) return; // Ctrl+F5 etc. keep their browser meaning
      if (e.altKey && e.key !== 'F11' && e.key !== 'F12') return; // Alt+F4 belongs to the system
      e.preventDefault(); // stop the browser's own function-key action where it allows that
      if (document.body.dataset.printOpen === '1') return; // print window open: do nothing
      if (mapped) go(target({ label: mapped[1], href: mapped[0] }));
    };
    const down = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) { setOpen(null); setSub(null); } };
    window.addEventListener('keydown', onKey); window.addEventListener('mousedown', down);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('mousedown', down); };
  }, [go]);

  if (path === '/login') return null; // nothing to open before logging in

  const off = (it: Exclude<Item, 'sep'>) => !!it.disabled || (!!it.needsClosedDay && !hasClosed);
  const rowCls = (it: Exclude<Item, 'sep'>) => off(it) ? 'cursor-not-allowed text-slate-300' : 'text-slate-700 hover:bg-brand-50 hover:text-brand';

  const renderItems = (items: Item[], menu: string) => items.map((it, i) => {
    if (it === 'sep') return <hr key={i} className="my-1 border-slate-100" />;
    if (it.children) {
      return (
        <div key={it.label} className="relative" onMouseEnter={() => setSub(it.label)}>
          <button data-sub-parent={it.label} aria-haspopup="menu" aria-expanded={sub === it.label}
            className={`flex w-full items-center justify-between gap-6 px-3 py-2 text-left text-sm ${sub === it.label ? 'bg-brand-50 text-brand' : 'text-slate-700 hover:bg-brand-50 hover:text-brand'}`}
            onClick={() => { setSub(it.label); setFocusSub(it.label); }}
            onKeyDown={e => { if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setSub(it.label); setFocusSub(it.label); } }}>
            <span>{it.label}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-3.5 w-3.5"><polyline points="9 18 15 12 9 6" /></svg>
          </button>
          {sub === it.label && (
            <div data-sub-menu={it.label} className="absolute left-full top-0 z-50 ml-0.5 min-w-[200px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
              onKeyDown={e => {
                if (e.key === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); setSub(null); document.querySelector<HTMLElement>(`[data-sub-parent="${it.label}"]`)?.focus(); }
                else moveFocus(e, ':scope > button:not(:disabled)');
              }}>
              {renderItems(it.children, menu)}
            </div>
          )}
        </div>
      );
    }
    return (
      <button key={it.label} disabled={off(it)} onClick={() => run(it)} onMouseEnter={() => { setSub(null); warm(it); }}
        className={`flex w-full items-center justify-between gap-6 px-3 py-2 text-left text-sm ${rowCls(it)}`}>
        <span>{it.label}{it.action === 'backup' && !backupToday && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">not done today - click to backup</span>}</span>{it.hint && <kbd>{it.hint}</kbd>}
      </button>
    );
  });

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
                onClick={() => { setSub(null); setOpen(o => (o === m.label ? null : m.label)); }}
                onKeyDown={e => {
                  const i = MENUS.findIndex(x => x.label === m.label);
                  if (e.key === 'ArrowDown') { e.preventDefault(); setSub(null); setOpen(m.label); setFocusMenu(m.label); }
                  else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && open) {
                    e.preventDefault(); const nx = MENUS[(i + (e.key === 'ArrowRight' ? 1 : -1) + MENUS.length) % MENUS.length].label;
                    setSub(null); setOpen(nx); document.querySelector<HTMLElement>(`header nav [data-top="${nx}"]`)?.focus();
                  }
                }} data-top={m.label}
                onMouseEnter={() => { if (open) { setSub(null); setOpen(m.label); } }}>
                {m.label}{m.label === 'File' && !backupToday && <span className="h-2 w-2 rounded-full bg-amber-500" title="No backup downloaded today" />}
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 opacity-60"><polyline points="6 9 12 15 18 9" /></svg>
              </button>
              {open === m.label && (
                <div data-menu={m.label} className="absolute left-0 top-full z-50 mt-1 min-w-[250px] rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
                  onKeyDown={e => moveFocus(e, ':scope > button:not(:disabled), :scope > div > button:not(:disabled)')}>
                  {renderItems(m.items, m.label)}
                </div>
              )}
            </div>
          ))}
          <button type="button" data-top="Rates" onClick={() => { closeAll(); run({ label: 'Rates & Bags', href: '/rates' }); }}
            className="flex h-9 items-center rounded-md px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100">Rates</button>
        </nav>
        {authOn && <button type="button" onClick={() => run({ label: 'Logout', action: 'logout' })} aria-label="Log out"
          className="ml-auto hidden h-9 items-center gap-1.5 rounded-md border border-slate-300 px-3 text-sm font-medium text-slate-700 hover:bg-slate-100 md:flex">Logout</button>}
      </div>
      {drawer && (
        <div className="fixed inset-x-0 bottom-0 top-14 z-50 md:hidden" role="dialog" aria-label="Menu">
          <div className="absolute inset-0 bg-slate-900/40" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-[85vw] max-w-xs overflow-y-auto bg-white py-2 shadow-xl">
            {MENUS.map(m => (
              <div key={m.label} className="py-1">
                <div className="px-4 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{m.label}</div>
                {m.items.flatMap((it, i) => it === 'sep' ? [<hr key={`s${i}`} className="my-1 border-slate-100" />]
                  : it.children ? it.children.map(c => c === 'sep' ? null : <button key={c.label} onClick={() => run(c)} className="flex min-h-[44px] w-full items-center px-4 text-left text-sm text-slate-700 active:bg-brand-50">{it.label}: {c.label}</button>)
                  : [<button key={it.label} disabled={off(it)} onClick={() => run(it)}
                      className={`flex min-h-[44px] w-full items-center px-4 text-left text-sm ${off(it) ? 'text-slate-300' : 'text-slate-700 active:bg-brand-50'}`}>{it.label}</button>])}
              </div>
            ))}
            {authOn && <div className="border-t border-slate-100 px-2 pt-2"><button type="button" onClick={() => run({ label: 'Logout', action: 'logout' })}
              className="flex min-h-[44px] w-full items-center px-2 text-left text-sm font-medium text-red-700 active:bg-red-50">Logout</button></div>}
          </div>
        </div>
      )}
      {st.bar}
    </header>
  );
}
