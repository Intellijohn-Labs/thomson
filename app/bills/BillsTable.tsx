'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { fmtDate, money, num } from '../../lib/format';
import { setTallyStatus } from '../actions';
import { downloadTallyJson } from '../../lib/clientDownload';
import { ALL_STATUSES, isPushBlocked, statusClass, statusHelp, statusLabel } from '../../lib/tallyStatus';

type B = { id: number; billNo: number; date: string; customer: string; branches: string; totalQty: number; grandTotal: number; tallyStatus: string };

export default function BillsTable({ bills, initial }: { bills: B[]; initial: { q: string; from: string; to: string; status: string } }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<'sale' | 'purchase' | 'transfer'>('sale');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [menu, setMenu] = useState(false);
  const [force, setForce] = useState(false);
  const [pending, start] = useTransition();
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const d = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('mousedown', d); window.addEventListener('keydown', k);
    return () => { window.removeEventListener('mousedown', d); window.removeEventListener('keydown', k); };
  }, []);

  const apply = (e?: React.FormEvent) => {
    e?.preventDefault();
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    router.push('/bills?' + p.toString());
  };
  const toggle = (id: number) => setSel(s => { const c = new Set(s); c.has(id) ? c.delete(id) : c.add(id); return c; });
  const allOn = bills.length > 0 && bills.every(b => sel.has(b.id));
  const ids = [...sel];
  const blockedSel = bills.filter(b => sel.has(b.id) && isPushBlocked(b.tallyStatus)).length;
  const confirmForce = () => !force || confirm('Send again anyway?\n\nBills that are already in Tally (or were changed after sending) may be entered a SECOND time in Tally.\n\nContinue?');
  const after = (ok: boolean, text: string, clear = false) => { setMsg({ ok, text }); setMenu(false); if (clear) { setSel(new Set()); router.refresh(); } };

  const sendXml = async () => {
    if (!confirmForce()) return;
    setMsg({ ok: true, text: 'Sending to Tally…' }); setMenu(false);
    const res = await fetch('/api/tally', { method: 'POST', body: JSON.stringify({ ids, mode, force }), headers: { 'Content-Type': 'application/json' } });
    const j = await res.json();
    const sk = j.skipped?.length ? ` Skipped (already sent): ${j.skipped.join(', ')}.` : '';
    after(!!j.ok, j.ok ? `Tally accepted ${j.created} of ${j.sent} bill(s).${sk}` : `${j.error}${sk}`, !!(j.ok || j.partial));
  };
  const sendJson = async () => {
    if (!confirmForce()) return;
    setMsg({ ok: true, text: 'Sending to Tally…' }); setMenu(false);
    const res = await fetch('/api/tally/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'sales', ids, force }) });
    const j = await res.json();
    const sk = j.skipped?.length ? ` Skipped (already sent): ${j.skipped.join(', ')}.` : '';
    after(!!j.ok, j.ok ? `Sent ${j.sent} bill(s) to Tally.${sk}` : `${j.error}${sk}`, !!j.ok);
  };
  const downloadJson = async () => { const r = await downloadTallyJson('sales', ids); after(r.ok, r.ok ? 'File downloaded.' : r.error ?? 'Could not create the file.'); };
  const mark = (s: 'Pending' | 'Synced') => start(async () => { await setTallyStatus(ids, s); setSel(new Set()); setMenu(false); });
  const mi = 'block w-full px-4 py-2 text-left text-[15px] hover:bg-brand-50';

  return (
    <main className="mx-auto max-w-[1400px] space-y-4 p-4">
      <form onSubmit={apply} className="card flex flex-wrap items-end gap-3 p-4">
        <div className="min-w-64 flex-1"><label className="mb-1 block text-sm font-medium text-slate-600">Search</label>
          <input className="inp" placeholder="Bill number, customer or branch" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} autoFocus /></div>
        <div><label className="mb-1 block text-sm font-medium text-slate-600">From</label>
          <input type="date" className="inp" value={f.from} onChange={e => setF({ ...f, from: e.target.value })} /></div>
        <div><label className="mb-1 block text-sm font-medium text-slate-600">To</label>
          <input type="date" className="inp" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} /></div>
        <div><label className="mb-1 block text-sm font-medium text-slate-600">Tally</label>
          <select className="inp" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>
            <option value="">All bills</option>{ALL_STATUSES.map(x => <option key={x} value={x}>{statusLabel(x)}</option>)}</select></div>
        <button className="btn btn-primary">Search</button>
        <button type="button" className="btn" onClick={() => { setF({ q: '', from: '', to: '', status: '' }); router.push('/bills'); }}>Clear</button>
      </form>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-base font-semibold">{ids.length ? `${ids.length} bill(s) selected` : 'Tick bills to send them to Tally'}</span>
        <div ref={menuRef} className="relative">
          <button className="btn btn-primary" disabled={!ids.length} onClick={() => setMenu(m => !m)}>Tally ▾</button>
          {menu && (
            <div className="absolute left-0 top-10 z-50 w-80 rounded-md border border-slate-300 bg-white py-1 shadow-md">
              <button className={mi} onClick={sendJson}>Send to Tally</button>
              <button className={mi} onClick={downloadJson}>Save a file for Tally</button>
              <div className="my-1 border-t border-slate-100" />
              <div className="px-4 py-1 text-xs font-semibold uppercase tracking-wide text-slate-500">Older method (XML)</div>
              <div className="px-4 pb-1">
                <select className="inp !h-9" value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
                  <option value="sale">Sales entry</option><option value="purchase">Purchase entry</option><option value="transfer">Stock transfer</option></select>
              </div>
              <button className={mi} onClick={sendXml}>Send to Tally (XML)</button>
              <a className={mi} href={`/api/tally?ids=${ids.join(',')}&mode=${mode}`} onClick={() => setMenu(false)}>Save an XML file</a>
              <div className="my-1 border-t border-slate-100" />
              <button className={mi} disabled={pending} onClick={() => mark('Synced')}>Mark as sent</button>
              <button className={mi} disabled={pending} onClick={() => mark('Pending')}>Mark as not sent</button>
              {blockedSel > 0 && (
                <label className="mx-3 mt-1 flex items-start gap-2 rounded bg-amber-50 p-2 text-sm text-amber-800">
                  <input type="checkbox" className="mt-0.5" checked={force} onChange={e => setForce(e.target.checked)} />
                  <span>Send again even if already sent (may create a second entry in Tally)</span>
                </label>
              )}
            </div>
          )}
        </div>
        {blockedSel > 0 && <span className="rounded bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800">{blockedSel} selected bill(s) were already sent or changed after sending — they are skipped unless you allow it in the Tally menu.</span>}
        {msg && <span className={`text-base font-semibold ${msg.ok ? 'text-brand' : 'text-red-700'}`}>{msg.text}</span>}
      </div>

      <div className="card overflow-auto">
        <table className="w-full min-w-[900px] text-[15px]">
          <thead><tr>
            <th className="th w-10"><input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(bills.map(b => b.id)))} /></th>
            <th className="th">Bill No</th><th className="th">Date</th><th className="th">Customer</th><th className="th">Branches</th>
            <th className="th text-right">Bags</th><th className="th text-right">Total</th><th className="th">Tally</th><th className="th" />
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {bills.map(b => (
              <tr key={b.id} className="hover:bg-slate-50">
                <td className="px-2"><input type="checkbox" aria-label={`Select bill ${b.billNo}`} checked={sel.has(b.id)} onChange={() => toggle(b.id)} /></td>
                <td className="px-2 py-2 font-bold tabular-nums">{b.billNo}</td>
                <td className="px-2">{fmtDate(b.date)}</td>
                <td className="px-2">{b.customer}</td>
                <td className="max-w-xs truncate px-2 text-sm text-slate-600" title={b.branches}>{b.branches}</td>
                <td className="num px-2">{num(b.totalQty)}</td>
                <td className="num px-2 font-semibold">{money(b.grandTotal)}</td>
                <td className="px-2"><span title={statusHelp(b.tallyStatus)} className={`whitespace-nowrap rounded px-2 py-0.5 text-sm font-semibold ${statusClass(b.tallyStatus)}`}>{statusLabel(b.tallyStatus)}</span></td>
                <td className="space-x-3 whitespace-nowrap px-2 text-sm">
                  <Link className="font-medium text-brand underline" href={`/billing?bill=${b.billNo}`}>Open</Link>
                  <Link className="font-medium text-brand underline" href={`/print/${b.billNo}/a5`} target="_blank">View</Link>
                </td>
              </tr>
            ))}
            {!bills.length && <tr><td colSpan={9} className="p-8 text-center text-slate-500">No bills found.</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
