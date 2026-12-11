'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate, money, todayInput } from '../../lib/format';
import { deleteReceipt, saveReceipt, setReceiptStatus } from '../receipt-actions';

type R = { id: number; voucherNum: string; date: string; voucherType: string; bankLedger: string; customer: string; amount: number; billReference: string; instrumentNo: string; tallyStatus: string };

export default function ReceiptsClient(p: {
  receipts: R[]; customers: { id: number; name: string }[]; bills: { billNo: number; customerId: number; grandTotal: number }[];
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const blank = { voucherNum: '', date: todayInput(), voucherType: 'Bank Receipt', bankLedger: 'Bank', customerId: '', amount: '',
    billReference: '', instrumentNo: '', instrumentDate: '', narration: '' };
  const [f, setF] = useState(blank);
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [force, setForce] = useState(false);

  const custBills = p.bills.filter(b => b.customerId === Number(f.customerId));
  const set = (k: keyof typeof blank, v: string) => setF(x => ({ ...x, [k]: v }));
  const ids = [...sel];
  const syncedSel = p.receipts.filter(r => sel.has(r.id) && r.tallyStatus === 'Synced').length;
  const lab = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500';

  const add = () => start(async () => {
    const res = await saveReceipt({ ...f, customerId: Number(f.customerId), amount: Number(f.amount) });
    if (!res.ok) return setErr(res.error ?? 'Failed');
    setErr(''); setF({ ...blank, date: f.date, voucherType: f.voucherType, bankLedger: f.bankLedger }); router.refresh();
  });

  const sync = async () => {
    setMsg({ ok: true, text: 'Sending JSON to Tally…' });
    const res = await fetch('/api/tally/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'receipt', ids, force }) });
    const j = await res.json();
    const sk = j.skipped?.length ? ` (skipped already-synced: ${j.skipped.join(', ')})` : '';
    setMsg(j.ok ? { ok: true, text: `JSON sent for ${j.sent} receipt(s).${sk}` } : { ok: false, text: j.error + sk });
    if (j.ok) { setSel(new Set()); router.refresh(); }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-4 p-4">
      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h1 className="mb-4 text-sm font-bold text-slate-800">New Receipt (customer payment)</h1>
        <div className="grid gap-4 md:grid-cols-4">
          <div><label className={lab}>Date</label><input type="date" className="inp" value={f.date} onChange={e => set('date', e.target.value)} /></div>
          <div><label className={lab}>Type</label>
            <select className="inp" value={f.voucherType} onChange={e => { set('voucherType', e.target.value); set('bankLedger', e.target.value === 'Cash Receipt' ? 'Cash' : 'Bank'); }}>
              <option>Bank Receipt</option><option>Cash Receipt</option></select></div>
          <div><label className={lab}>Bank / Cash ledger</label><input className="inp" value={f.bankLedger} onChange={e => set('bankLedger', e.target.value)} /></div>
          <div><label className={lab}>Voucher No <span className="font-normal normal-case">(blank = auto)</span></label><input className="inp" value={f.voucherNum} onChange={e => set('voucherNum', e.target.value)} /></div>
          <div className="md:col-span-2"><label className={lab}>Customer</label>
            <select className="inp" value={f.customerId} onChange={e => { set('customerId', e.target.value); set('billReference', ''); }}>
              <option value="">— select —</option>{p.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className={lab}>Amount</label><input className="inp num" inputMode="decimal" value={f.amount} onChange={e => set('amount', e.target.value.replace(/[^\d.]/g, ''))} /></div>
          <div><label className={lab}>Against Bill No (Agst Ref)</label>
            <input className="inp" list="custbills" value={f.billReference} onChange={e => set('billReference', e.target.value)} placeholder="blank = On Account" />
            <datalist id="custbills">{custBills.map(b => <option key={b.billNo} value={String(b.billNo)}>₹ {money(b.grandTotal)}</option>)}</datalist></div>
          <div><label className={lab}>Cheque / UTR No</label><input className="inp" value={f.instrumentNo} onChange={e => set('instrumentNo', e.target.value)} /></div>
          <div><label className={lab}>Instrument Date</label><input type="date" className="inp" value={f.instrumentDate} onChange={e => set('instrumentDate', e.target.value)} /></div>
          <div className="md:col-span-2"><label className={lab}>Narration</label><input className="inp" value={f.narration} onChange={e => set('narration', e.target.value)} /></div>
        </div>
        <div className="mt-4 flex items-center gap-3">
          <button className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700" onClick={add}>Save Receipt</button>
          {err && <span className="text-sm font-medium text-red-700">{err}</span>}
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className="font-semibold">{ids.length} selected</span>
          <a className={`btn ${!ids.length ? 'pointer-events-none opacity-50' : ''}`} href={`/api/tally/json?type=receipt&ids=${ids.join(',')}`}>⬇ Download Tally JSON</a>
          <button className="btn" disabled={!ids.length} onClick={sync}>Sync JSON to Tally</button>
          <button className="btn" disabled={!ids.length} onClick={() => start(async () => { await setReceiptStatus(ids, 'Synced'); setSel(new Set()); })}>Mark Synced</button>
          <button className="btn" disabled={!ids.length} onClick={() => start(async () => { await setReceiptStatus(ids, 'Pending'); setSel(new Set()); })}>Mark Pending</button>
          {syncedSel > 0 && (
            <label className="flex items-center gap-1.5 rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-800">
              ⚠ {syncedSel} already Synced — skipped unless forced <input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} /> force
            </label>
          )}
          {msg && <span className={`font-medium ${msg.ok ? 'text-emerald-700' : 'text-red-700'}`}>{msg.text}</span>}
        </div>
        <div className="overflow-auto rounded-lg border border-slate-200">
          <table className="w-full min-w-[800px]">
            <thead><tr><th className="th w-8" /><th className="th">Voucher</th><th className="th">Date</th><th className="th">Type</th><th className="th">Customer</th>
              <th className="th">Against</th><th className="th text-right">Amount</th><th className="th">Tally</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {p.receipts.map(r => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-2"><input type="checkbox" checked={sel.has(r.id)} onChange={() => setSel(s => { const c = new Set(s); c.has(r.id) ? c.delete(r.id) : c.add(r.id); return c; })} /></td>
                  <td className="px-2 py-1.5 font-semibold">{r.voucherNum}</td><td className="px-2">{fmtDate(r.date)}</td>
                  <td className="px-2">{r.voucherType}<div className="text-xs text-slate-500">{r.bankLedger}{r.instrumentNo && ` · ${r.instrumentNo}`}</div></td>
                  <td className="px-2">{r.customer}</td><td className="px-2">{r.billReference || <span className="text-slate-400">On Account</span>}</td>
                  <td className="px-2 num font-semibold">{money(r.amount)}</td>
                  <td className="px-2"><span className={`rounded px-2 py-0.5 text-xs font-semibold ${r.tallyStatus === 'Synced' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{r.tallyStatus}</span></td>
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
