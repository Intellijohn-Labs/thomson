'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { fmtDate, money, r2, todayInput } from '../../lib/format';
import { downloadTallyJson } from '../../lib/clientDownload';
import { isPushBlocked, statusClass, statusLabel } from '../../lib/tallyStatus';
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
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const d = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    window.addEventListener('mousedown', d); window.addEventListener('keydown', k);
    return () => { window.removeEventListener('mousedown', d); window.removeEventListener('keydown', k); };
  }, []);
  const mi = 'block w-full px-4 py-2 text-left text-[15px] hover:bg-brand-50';

  const custBills = p.bills.filter(b => b.customerId === Number(f.customerId));
  const set = (k: keyof typeof blank, v: string) => setF(x => ({ ...x, [k]: v }));
  const ids = [...sel];
  const blockedSel = p.receipts.filter(r => sel.has(r.id) && isPushBlocked(r.tallyStatus)).length;
  const lab = 'mb-1 block text-sm font-medium text-slate-600';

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
    setMsg(r.ok ? { ok: true, text: 'File downloaded.' } : { ok: false, text: r.error ?? 'Could not create the file.' }); setMenu(false);
  };
  const sync = async () => {
    if (force && !confirm('Send again anyway?\n\nReceipts that are already in Tally may be entered a SECOND time.\n\nContinue?')) return;
    setMsg({ ok: true, text: 'Sending to Tally…' }); setMenu(false);
    const res = await fetch('/api/tally/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'receipt', ids, force }) });
    const j = await res.json();
    const sk = j.skipped?.length ? ` Skipped (already sent): ${j.skipped.join(', ')}.` : '';
    setMsg(j.ok ? { ok: true, text: `Sent ${j.sent} receipt(s) to Tally.${sk}` } : { ok: false, text: j.error + sk });
    if (j.ok) { setSel(new Set()); router.refresh(); }
  };

  return (
    <main className="mx-auto max-w-[1400px] space-y-4 p-4">
      <section className="card p-4">
        <h1 className="mb-3 text-lg font-bold">Record a payment</h1>
        <div className="grid gap-3 md:grid-cols-4">
          <div><label className={lab}>Date</label><input type="date" className="inp" value={f.date} onChange={e => set('date', e.target.value)} /></div>
          <div><label className={lab}>Type</label>
            <select className="inp" value={f.voucherType} onChange={e => { set('voucherType', e.target.value); set('bankLedger', e.target.value === 'Cash Receipt' ? 'Cash' : 'Bank'); }}>
              <option value="Bank Receipt">Bank</option><option value="Cash Receipt">Cash</option></select></div>
          <div><label className={lab}>Bank or cash account</label><input className="inp" value={f.bankLedger} onChange={e => set('bankLedger', e.target.value)} /></div>
          <div><label className={lab}>Receipt number <span className="font-normal">(leave blank for automatic)</span></label><input className="inp" value={f.voucherNum} onChange={e => set('voucherNum', e.target.value)} /></div>
          <div className="md:col-span-2"><label className={lab}>Customer</label>
            <select className="inp" value={f.customerId} onChange={e => set('customerId', e.target.value)}>
              <option value="">— select —</option>{p.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className={lab}>Amount received</label><input className="inp num" inputMode="decimal" value={f.amount} onChange={e => set('amount', e.target.value.replace(/[^\d.]/g, ''))} /></div>
          <div><label className={lab}>Cheque or transaction number</label><input className="inp" value={f.instrumentNo} onChange={e => set('instrumentNo', e.target.value)} /></div>
          <div><label className={lab}>Cheque date</label><input type="date" className="inp" value={f.instrumentDate} onChange={e => set('instrumentDate', e.target.value)} /></div>
          <div className="md:col-span-3"><label className={lab}>Narration</label><input className="inp" value={f.narration} onChange={e => set('narration', e.target.value)} /></div>
        </div>

        <div className="mt-4 rounded-md border border-slate-200 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Paid against these bills</span>
            <button className="text-xs font-medium text-brand hover:underline" onClick={addAlloc}>+ Add another bill</button>
          </div>
          <datalist id="custbills">{custBills.map(b => <option key={b.billNo} value={String(b.billNo)}>₹ {money(b.grandTotal)}</option>)}</datalist>
          {allocs.map((a, i) => (
            <div key={i} className="mb-1.5 flex items-center gap-2">
              <input className="inp !w-56" list="custbills" placeholder="Bill number" value={a.ref} onChange={e => setAlloc(i, { ref: e.target.value })} />
              <input className="inp num !w-40" inputMode="decimal" placeholder="Amount" value={a.amount} onChange={e => setAlloc(i, { amount: e.target.value.replace(/[^\d.]/g, '') })} />
              {allocs.length > 1 && <button className="px-1 text-lg text-slate-400 hover:text-red-600" title="Remove" onClick={() => setAllocs(x => x.filter((_, j) => j !== i))}>×</button>}
            </div>
          ))}
          {(amount > 0 || allocated > 0) && <div className={`mt-2 inline-block rounded px-2 py-0.5 text-sm font-semibold ${balanced ? 'bg-brand-100 text-brand' : 'bg-amber-100 text-amber-800'}`}>
            {balanced ? `✓ Bills add up to ${money(allocated)} — matches the amount` : `Bills add up to ${money(allocated)} of ${money(amount)} — ${remaining > 0 ? `${money(remaining)} still to place` : `${money(-remaining)} too much`}`}
          </div>}
        </div>

        <div className="mt-3 flex items-center gap-3">
          <button className="btn btn-primary" onClick={add}>Save receipt</button>
          {err && <span className="text-sm font-medium text-red-700">{err}</span>}
        </div>
      </section>

      <section className="card p-4">
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <span className="text-base font-semibold">{ids.length ? `${ids.length} receipt(s) selected` : 'Tick receipts to send them to Tally'}</span>
          <div ref={menuRef} className="relative">
            <button className="btn btn-primary" disabled={!ids.length} onClick={() => setMenu(m => !m)}>Tally ▾</button>
            {menu && (
              <div className="absolute left-0 top-10 z-50 w-80 rounded-md border border-slate-300 bg-white py-1 shadow-md">
                <button className={mi} onClick={sync}>Send to Tally</button>
                <button className={mi} onClick={download}>Save a file for Tally</button>
                <div className="my-1 border-t border-slate-100" />
                <button className={mi} onClick={() => start(async () => { await setReceiptStatus(ids, 'Synced'); setSel(new Set()); setMenu(false); })}>Mark as sent</button>
                <button className={mi} onClick={() => start(async () => { await setReceiptStatus(ids, 'Pending'); setSel(new Set()); setMenu(false); })}>Mark as not sent</button>
                {blockedSel > 0 && (
                  <label className="mx-3 mt-1 flex items-start gap-2 rounded bg-amber-50 p-2 text-sm text-amber-800">
                    <input type="checkbox" className="mt-0.5" checked={force} onChange={e => setForce(e.target.checked)} />
                    <span>Send again even if already sent (may create a second entry in Tally)</span>
                  </label>
                )}
              </div>
            )}
          </div>
          {blockedSel > 0 && <span className="rounded bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-800">{blockedSel} selected receipt(s) were already sent — skipped unless you allow it in the Tally menu.</span>}
          {msg && <span className={`text-base font-semibold ${msg.ok ? 'text-brand' : 'text-red-700'}`}>{msg.text}</span>}
        </div>
        <div className="overflow-auto rounded-md border border-slate-200">
          <table className="w-full min-w-[800px]">
            <thead><tr><th className="th w-8" /><th className="th">Receipt</th><th className="th">Date</th><th className="th">Type</th><th className="th">Customer</th>
              <th className="th">For bills</th><th className="th text-right">Amount</th><th className="th">Tally</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {p.receipts.map(r => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-2"><input type="checkbox" checked={sel.has(r.id)} onChange={() => setSel(s => { const c = new Set(s); c.has(r.id) ? c.delete(r.id) : c.add(r.id); return c; })} /></td>
                  <td className="px-2 py-1.5 font-semibold">{r.voucherNum}</td><td className="px-2">{fmtDate(r.date)}</td>
                  <td className="px-2">{r.voucherType}<div className="text-xs text-slate-500">{r.bankLedger}{r.instrumentNo && ` · ${r.instrumentNo}`}</div></td>
                  <td className="px-2">{r.customer}</td>
                  <td className="px-2 text-xs">{r.allocations.length ? r.allocations.map(a => `${a.billReference} (${money(a.amount)})`).join(', ') : <span className="font-medium text-orange-700">none — add a bill number before sending to Tally</span>}</td>
                  <td className="num px-2 font-semibold">{money(r.amount)}</td>
                  <td className="px-2"><span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs font-semibold ${statusClass(r.tallyStatus)}`}>{statusLabel(r.tallyStatus)}</span></td>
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
