'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate, money, r2, todayInput } from '../../lib/format';
import { downloadTallyJson } from '../../lib/clientDownload';
import { statusClass } from '../../lib/tallyStatus';
import { isPushBlocked } from '../../lib/tallyStatus';
import { deleteReceipt, saveReceipt, setReceiptStatus } from '../receipt-actions';

type R = { id: number; voucherNum: string; date: string; voucherType: string; bankLedger: string; customer: string; amount: number;
  instrumentNo: string; tallyStatus: string; allocations: { billReference: string; amount: number }[] };
type Alloc = { ref: string; amount: string };

export default function ReceiptsClient(p: {
  receipts: R[]; customers: { id: number; name: string }[]; bills: { billNo: number; customerId: number; grandTotal: number }[];
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const blank = { voucherNum: '', date: todayInput(), voucherType: 'Bank Receipt', bankLedger: 'Bank', customerId: '', amount: '',
    instrumentNo: '', instrumentDate: '', narration: '' };
  const [f, setF] = useState(blank);
  const [allocs, setAllocs] = useState<Alloc[]>([{ ref: '', amount: '' }]);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [force, setForce] = useState(false);

  const custBills = p.bills.filter(b => b.customerId === Number(f.customerId));
  const set = (k: keyof typeof blank, v: string) => setF(x => ({ ...x, [k]: v }));
  const ids = [...sel];
  const blockedSel = p.receipts.filter(r => sel.has(r.id) && isPushBlocked(r.tallyStatus)).length;
  const lab = 'mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-500';

  const amount = Number(f.amount) || 0;
  const allocated = r2(allocs.reduce((s, a) => s + (Number(a.amount) || 0), 0));
  const remaining = r2(amount - allocated);
  const balanced = amount > 0 && remaining === 0;
  const setAlloc = (i: number, patch: Partial<Alloc>) => setAllocs(a => a.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const addAlloc = () => setAllocs(a => [...a, { ref: '', amount: remaining > 0 ? String(remaining) : '' }]);

  const add = () => start(async () => {
    const res = await saveReceipt({
      ...f, customerId: Number(f.customerId), amount,
      allocations: allocs.map(a => ({ billReference: a.ref, amount: Number(a.amount) || 0 })),
    });
    if (!res.ok) return setErr(res.error ?? 'Failed');
    setErr(''); setF({ ...blank, date: f.date, voucherType: f.voucherType, bankLedger: f.bankLedger });
    setAllocs([{ ref: '', amount: '' }]); router.refresh();
  });

  const download = async () => {
    const r = await downloadTallyJson('receipt', ids);
    setMsg(r.ok ? { ok: true, text: 'receipt.json downloaded.' } : { ok: false, text: r.error ?? 'Export failed' });
  };
  const sync = async () => {
    if (force && !confirm('Force send? Receipts already in Tally may be created AGAIN as duplicates. Continue?')) return;
    setMsg({ ok: true, text: 'Sending JSON to Tally…' });
    const res = await fetch('/api/tally/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'receipt', ids, force }) });
    const j = await res.json();
    const sk = j.skipped?.length ? ` (skipped: ${j.skipped.join(', ')})` : '';
    setMsg(j.ok ? { ok: true, text: `JSON sent for ${j.sent} receipt(s).${sk}` } : { ok: false, text: j.error + sk });
    if (j.ok) { setSel(new Set()); router.refresh(); }
  };

  return (
    <main className="mx-auto max-w-[1400px] space-y-4 p-4">
      <section className="card p-4">
        <h1 className="mb-3 text-sm font-bold">New Receipt (customer payment)</h1>
        <div className="grid gap-3 md:grid-cols-4">
          <div><label className={lab}>Date</label><input type="date" className="inp" value={f.date} onChange={e => set('date', e.target.value)} /></div>
          <div><label className={lab}>Type</label>
            <select className="inp" value={f.voucherType} onChange={e => { set('voucherType', e.target.value); set('bankLedger', e.target.value === 'Cash Receipt' ? 'Cash' : 'Bank'); }}>
              <option>Bank Receipt</option><option>Cash Receipt</option></select></div>
          <div><label className={lab}>Bank / Cash ledger</label><input className="inp" value={f.bankLedger} onChange={e => set('bankLedger', e.target.value)} /></div>
          <div><label className={lab}>Voucher No <span className="font-normal normal-case">(blank = auto)</span></label><input className="inp" value={f.voucherNum} onChange={e => set('voucherNum', e.target.value)} /></div>
          <div className="md:col-span-2"><label className={lab}>Customer</label>
            <select className="inp" value={f.customerId} onChange={e => set('customerId', e.target.value)}>
              <option value="">— select —</option>{p.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className={lab}>Receipt amount</label><input className="inp num" inputMode="decimal" value={f.amount} onChange={e => set('amount', e.target.value.replace(/[^\d.]/g, ''))} /></div>
          <div><label className={lab}>Cheque / UTR No</label><input className="inp" value={f.instrumentNo} onChange={e => set('instrumentNo', e.target.value)} /></div>
          <div><label className={lab}>Instrument Date</label><input type="date" className="inp" value={f.instrumentDate} onChange={e => set('instrumentDate', e.target.value)} /></div>
          <div className="md:col-span-3"><label className={lab}>Narration</label><input className="inp" value={f.narration} onChange={e => set('narration', e.target.value)} /></div>
        </div>

        <div className="mt-4 rounded-md border border-slate-200 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Against bills (Agst Ref)</span>
            <button className="text-xs font-medium text-brand hover:underline" onClick={addAlloc}>+ Add bill</button>
          </div>
          <datalist id="custbills">{custBills.map(b => <option key={b.billNo} value={String(b.billNo)}>₹ {money(b.grandTotal)}</option>)}</datalist>
          {allocs.map((a, i) => (
            <div key={i} className="mb-1.5 flex items-center gap-2">
              <input className="inp !w-56" list="custbills" placeholder="Bill number" value={a.ref} onChange={e => setAlloc(i, { ref: e.target.value })} />
              <input className="inp num !w-40" inputMode="decimal" placeholder="Amount" value={a.amount} onChange={e => setAlloc(i, { amount: e.target.value.replace(/[^\d.]/g, '') })} />
              {allocs.length > 1 && <button className="px-1 text-lg text-slate-400 hover:text-red-600" title="Remove" onClick={() => setAllocs(x => x.filter((_, j) => j !== i))}>×</button>}
            </div>
          ))}
          <div className={`mt-2 inline-block rounded px-2 py-0.5 text-xs font-semibold ${balanced ? 'bg-brand-100 text-brand' : 'bg-amber-100 text-amber-800'}`}>
            {balanced ? `✓ Allocated ${money(allocated)} = receipt amount` : `Allocated ${money(allocated)} of ${money(amount)} — ${remaining > 0 ? `${money(remaining)} left` : `${money(-remaining)} over`}`}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <button className="btn btn-primary" onClick={add}>Save Receipt</button>
          {err && <span className="text-sm font-medium text-red-700">{err}</span>}
        </div>
      </section>

      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="font-semibold">{ids.length} selected</span>
          <button className="btn" disabled={!ids.length} onClick={download}>⬇ Download Tally JSON</button>
          <button className="btn" disabled={!ids.length} onClick={sync}>Sync JSON to Tally</button>
          <button className="btn" disabled={!ids.length} onClick={() => start(async () => { await setReceiptStatus(ids, 'Synced'); setSel(new Set()); })}>Mark Synced</button>
          <button className="btn" disabled={!ids.length} onClick={() => start(async () => { await setReceiptStatus(ids, 'Pending'); setSel(new Set()); })}>Mark Pending</button>
          {blockedSel > 0 && (
            <label className="flex items-center gap-1.5 rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
              ⚠ {blockedSel} already sent — skipped unless forced <input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} /> force (may create duplicates)
            </label>
          )}
          {msg && <span className={`font-medium ${msg.ok ? 'text-brand' : 'text-red-700'}`}>{msg.text}</span>}
        </div>
        <div className="overflow-auto rounded-md border border-slate-200">
          <table className="w-full min-w-[800px]">
            <thead><tr><th className="th w-8" /><th className="th">Voucher</th><th className="th">Date</th><th className="th">Type</th><th className="th">Customer</th>
              <th className="th">Against bills</th><th className="th text-right">Amount</th><th className="th">Tally</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {p.receipts.map(r => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-2"><input type="checkbox" checked={sel.has(r.id)} onChange={() => setSel(s => { const c = new Set(s); c.has(r.id) ? c.delete(r.id) : c.add(r.id); return c; })} /></td>
                  <td className="px-2 py-1.5 font-semibold">{r.voucherNum}</td><td className="px-2">{fmtDate(r.date)}</td>
                  <td className="px-2">{r.voucherType}<div className="text-xs text-slate-500">{r.bankLedger}{r.instrumentNo && ` · ${r.instrumentNo}`}</div></td>
                  <td className="px-2">{r.customer}</td>
                  <td className="px-2 text-xs">{r.allocations.length ? r.allocations.map(a => `${a.billReference} (${money(a.amount)})`).join(', ') : <span className="font-medium text-orange-700">none — blocked from export</span>}</td>
                  <td className="num px-2 font-semibold">{money(r.amount)}</td>
                  <td className="px-2"><span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${statusClass(r.tallyStatus)}`}>{r.tallyStatus}</span></td>
                  <td className="px-2"><button className="text-red-600" title="Delete" onClick={() => { if (confirm(`Delete receipt ${r.voucherNum}?`)) start(async () => { await deleteReceipt(r.id); router.refresh(); }); }}>✕</button></td>
                </tr>
              ))}
              {!p.receipts.length && <tr><td colSpan={9} className="p-6 text-center text-slate-400">No receipts yet</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}
