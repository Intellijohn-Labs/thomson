'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate, money, num } from '../../lib/format';
import { setTallyStatus } from '../actions';
import { downloadTallyJson } from '../../lib/clientDownload';
import { ALL_STATUSES, TS, isPushBlocked, statusClass } from '../../lib/tallyStatus';

type B = { id: number; billNo: number; date: string; customer: string; branches: string; totalQty: number; grandTotal: number; tallyStatus: string };

export default function BillsTable({ bills, initial }: { bills: B[]; initial: { q: string; from: string; to: string; status: string } }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<'sale' | 'purchase' | 'transfer'>('sale');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [force, setForce] = useState(false);
  const syncedSel = bills.filter(b => sel.has(b.id) && isPushBlocked(b.tallyStatus)).length;
  const confirmForce = () => !force || confirm('Force send? Bills already in Tally (or edited / needing a check) may be created AGAIN as duplicate vouchers. Continue?');

  const apply = (e?: React.FormEvent) => {
    e?.preventDefault();
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    router.push('/bills?' + p.toString());
  };
  const toggle = (id: number) => setSel(s => { const c = new Set(s); c.has(id) ? c.delete(id) : c.add(id); return c; });
  const allOn = bills.length > 0 && bills.every(b => sel.has(b.id));
  const ids = [...sel];

  const push = async () => {
    if (!confirmForce()) return;
    setMsg({ ok: true, text: 'Pushing to Tally…' });
    const res = await fetch('/api/tally', { method: 'POST', body: JSON.stringify({ ids, mode, force }), headers: { 'Content-Type': 'application/json' } });
    const j = await res.json();
    const sk = j.skipped?.length ? ` (skipped already-synced: ${j.skipped.join(', ')})` : '';
    setMsg(j.ok ? { ok: true, text: `Tally created ${j.created} of ${j.sent} voucher(s).${sk}` } : { ok: false, text: j.error + sk });
    if (j.ok || j.partial) { setSel(new Set()); router.refresh(); }
  };

  const jsonSync = async () => {
    if (!confirmForce()) return;
    setMsg({ ok: true, text: 'Sending JSON to Tally…' });
    const res = await fetch('/api/tally/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'sales', ids, force }) });
    const j = await res.json();
    const sk = j.skipped?.length ? ` (skipped already-synced: ${j.skipped.join(', ')})` : '';
    setMsg(j.ok ? { ok: true, text: `JSON sent for ${j.sent} bill(s).${sk}` } : { ok: false, text: j.error + sk });
    if (j.ok) { setSel(new Set()); router.refresh(); }
  };

  return (
    <main className="mx-auto max-w-[1500px] space-y-3 p-3">
      <form onSubmit={apply} className="card flex flex-wrap items-end gap-3 p-3">
        <div className="min-w-64 flex-1"><label className="block text-xs font-semibold text-slate-500">SEARCH (Bill No / Customer / Branch)</label>
          <input className="inp" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} autoFocus /></div>
        <div><label className="block text-xs font-semibold text-slate-500">FROM</label>
          <input type="date" className="inp" value={f.from} onChange={e => setF({ ...f, from: e.target.value })} /></div>
        <div><label className="block text-xs font-semibold text-slate-500">TO</label>
          <input type="date" className="inp" value={f.to} onChange={e => setF({ ...f, to: e.target.value })} /></div>
        <div><label className="block text-xs font-semibold text-slate-500">TALLY</label>
          <select className="inp" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>
            <option value="">All</option>{ALL_STATUSES.map(x => <option key={x}>{x}</option>)}</select></div>
        <button className="btn btn-primary">Filter</button>
        <button type="button" className="btn" onClick={() => { setF({ q: '', from: '', to: '', status: '' }); router.push('/bills'); }}>Reset</button>
      </form>

      <div className="card flex flex-wrap items-center gap-2 p-3">
        <span className="font-semibold">{ids.length} selected</span>
        <select className="inp w-56" value={mode} onChange={e => setMode(e.target.value as any)}>
          <option value="sale">Sale voucher (Credit Sales)</option>
          <option value="purchase">Purchase voucher</option>
          <option value="transfer">Transfer (Stock Journal)</option>
        </select>
        <a className={`btn btn-primary ${!ids.length ? 'pointer-events-none opacity-50' : ''}`}
          href={`/api/tally?ids=${ids.join(',')}&mode=${mode}`}>⬇ Export Tally XML</a>
        <button className="btn" disabled={!ids.length} onClick={push}>Push to Tally (localhost:9000)</button>
        <button className="btn" disabled={!ids.length || pending}
          onClick={() => start(async () => { await setTallyStatus(ids, 'Synced'); setSel(new Set()); })}>Mark Synced</button>
        <button className="btn" disabled={!ids.length || pending}
          onClick={() => start(async () => { await setTallyStatus(ids, 'Pending'); setSel(new Set()); })}>Mark Pending</button>
        <span className="mx-1 h-6 border-l border-slate-300" />
        <button className="btn" disabled={!ids.length} onClick={async () => { const r = await downloadTallyJson('sales', ids); setMsg(r.ok ? { ok: true, text: 'Sales.json downloaded.' } : { ok: false, text: r.error ?? 'Export failed' }); }}>⬇ Download Tally JSON</button>
        <button className="btn" disabled={!ids.length} onClick={jsonSync}>Sync JSON to Tally</button>
        {syncedSel > 0 && (
          <label className="flex items-center gap-1.5 rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
            ⚠ {syncedSel} selected already sent / edited / need check — skipped unless forced
            <input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} /> force (may create duplicates in Tally)
          </label>
        )}
        {msg && <span className={`ml-2 font-medium ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</span>}
      </div>

      <div className="card overflow-auto">
        <table className="w-full min-w-[900px]">
          <thead><tr>
            <th className="th w-8"><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(bills.map(b => b.id)))} /></th>
            <th className="th">Bill No</th><th className="th">Date</th><th className="th">Customer</th><th className="th">Branches</th>
            <th className="th text-right">Qty</th><th className="th text-right">Grand Total</th><th className="th">Tally Sync</th><th className="th" />
          </tr></thead>
          <tbody>
            {bills.map(b => (
              <tr key={b.id} className="border-t border-slate-100 hover:bg-slate-50">
                <td className="px-2"><input type="checkbox" checked={sel.has(b.id)} onChange={() => toggle(b.id)} /></td>
                <td className="px-2 py-1.5 font-bold tabular-nums">{b.billNo}</td>
                <td className="px-2">{fmtDate(b.date)}</td>
                <td className="px-2">{b.customer}</td>
                <td className="max-w-xs truncate px-2 text-xs text-slate-600" title={b.branches}>{b.branches}</td>
                <td className="px-2 num">{num(b.totalQty)}</td>
                <td className="px-2 num font-semibold">{money(b.grandTotal)}</td>
                <td className="px-2"><span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${statusClass(b.tallyStatus)}`}>{b.tallyStatus}</span></td>
                <td className="space-x-2 px-2 text-xs">
                  <Link className="text-brand underline" href={`/billing?bill=${b.billNo}`}>Open</Link>
                  <Link className="text-brand underline" href={`/print/${b.billNo}/a5`} target="_blank">A5</Link>
                  <Link className="text-brand underline" href={`/print/${b.billNo}/dot`} target="_blank">Dot</Link>
                </td>
              </tr>
            ))}
            {!bills.length && <tr><td colSpan={9} className="p-6 text-center text-slate-400">No bills found</td></tr>}
          </tbody>
        </table>
      </div>
    </main>
  );
}
