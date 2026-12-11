'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate, money, r2, todayInput } from '../../lib/format';
import { downloadTallyJson } from '../../lib/clientDownload';
import { isPushBlocked, statusClass, statusLabel } from '../../lib/tallyStatus';
import { deleteReceipt, saveReceipt, setReceiptStatus } from '../receipt-actions';
import { Btn, Card, DateIn, Field, Page, SelectIn, TextIn, tableWrap, tbl, tdc, thc, useStatus } from '../ui/kit';

type R = { id: number; voucherNum: string; date: string; voucherType: string; bankLedger: string; customer: string; amount: number;
  instrumentNo: string; tallyStatus: string; allocations: { billReference: string; amount: number }[] };
type Alloc = { ref: string; amount: string };

export default function ReceiptsClient(p: {
  receipts: R[]; customers: { id: number; name: string }[]; bills: { billNo: number; customerId: number; grandTotal: number }[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const blank = { voucherNum: '', date: todayInput(), voucherType: 'Bank Receipt', bankLedger: 'Bank', customerId: '', amount: '',
    instrumentNo: '', instrumentDate: '', narration: '' };
  const [f, setF] = useState(blank);
  const [allocs, setAllocs] = useState<Alloc[]>([{ ref: '', amount: '' }]);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [force, setForce] = useState(false);

  const custBills = p.bills.filter(b => b.customerId === Number(f.customerId));
  const set = (k: keyof typeof blank, v: string) => setF(x => ({ ...x, [k]: v }));
  const ids = [...sel];
  const blockedSel = p.receipts.filter(r => sel.has(r.id) && isPushBlocked(r.tallyStatus)).length;
  const st = useStatus(blockedSel > 0 && !force
    ? { type: 'warn', text: `${blockedSel} selected receipt(s) were already sent - skipped unless you tick "Send again".` } : null);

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
    if (!res.ok) return st.say('err', res.error ?? 'Failed');
    st.say('ok', 'Receipt saved.');
    setF({ ...blank, date: f.date, voucherType: f.voucherType, bankLedger: f.bankLedger });
    setAllocs([{ ref: '', amount: '' }]); router.refresh();
  });

  const download = async () => {
    const r = await downloadTallyJson('receipt', ids);
    st.say(r.ok ? 'ok' : 'err', r.ok ? 'File downloaded.' : r.error ?? 'Could not create the file.');
  };
  const sync = async () => {
    if (force && !(await st.ask('Send again anyway? Receipts already in Tally may be entered a SECOND time.'))) return;
    st.say('ok', 'Sending to Tally...');
    const res = await fetch('/api/tally/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'receipt', ids, force }) });
    const j = await res.json();
    const sk = j.skipped?.length ? ` Skipped (already sent): ${j.skipped.join(', ')}.` : '';
    st.say(j.ok ? 'ok' : 'err', j.ok ? `Sent ${j.sent} receipt(s) to Tally.${sk}` : j.error + sk);
    if (j.ok) { setSel(new Set()); router.refresh(); }
  };
  const del = async (r: R) => {
    if (!(await st.ask(`Delete receipt ${r.voucherNum}?`))) return;
    start(async () => { await deleteReceipt(r.id); st.say('ok', 'Receipt deleted.'); router.refresh(); });
  };
  const mark = (s: 'Pending' | 'Synced') => start(async () => { await setReceiptStatus(ids, s); setSel(new Set()); });
  const none = !ids.length;
  const toggle = (id: number) => setSel(s => { const c = new Set(s); c.has(id) ? c.delete(id) : c.add(id); return c; });

  const actions = (
    <>
      <Btn variant="primary" icon="save" loading={pending} onClick={add}>Save Receipt</Btn>
      <Btn icon="plus" onClick={addAlloc}>Add Bill Row</Btn>
      <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <Btn icon="send" disabled={none} onClick={sync}>Send to Tally</Btn>
      <Btn icon="download" disabled={none} onClick={download}>Save Tally File</Btn>
      <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <Btn icon="check" loading={pending} disabled={none} onClick={() => mark('Synced')}>Mark as Sent</Btn>
      <Btn icon="undo" loading={pending} disabled={none} onClick={() => mark('Pending')}>Mark as Not Sent</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn>
    </>
  );
  const matchLine = amount > 0 || allocated > 0
    ? (balanced ? `OK - bills add up to ${money(allocated)}, matches the amount`
      : `Bills add up to ${money(allocated)} of ${money(amount)} - ${remaining > 0 ? `${money(remaining)} still to place` : `${money(-remaining)} too much`}`)
    : '';

  return (
    <Page title="Receipts" onLastEnter={add} wide actions={actions}>
      <div className="mb-4 grid items-start gap-4 lg:grid-cols-2">
        <Card title="Receipt details">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date"><DateIn aria-label="Date" value={f.date} onChange={v => set('date', v)} /></Field>
            <Field label="Type">
              <SelectIn aria-label="Type" value={f.voucherType}
                onChange={e => { set('voucherType', e.target.value); set('bankLedger', e.target.value === 'Cash Receipt' ? 'Cash' : 'Bank'); }}>
                <option value="Bank Receipt">Bank</option><option value="Cash Receipt">Cash</option></SelectIn></Field>
            <Field label="Account"><TextIn aria-label="Bank or cash account" value={f.bankLedger} onChange={e => set('bankLedger', e.target.value)} /></Field>
            <Field label="Receipt No"><TextIn aria-label="Receipt number (blank for automatic)" placeholder="(blank = automatic)" value={f.voucherNum} onChange={e => set('voucherNum', e.target.value)} /></Field>
            <Field label="Customer" className="col-span-2">
              <SelectIn aria-label="Customer" value={f.customerId} onChange={e => set('customerId', e.target.value)}>
                <option value="">- select -</option>{p.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</SelectIn></Field>
            <Field label="Amount"><TextIn num inputMode="decimal" aria-label="Amount received" value={f.amount} onChange={e => set('amount', e.target.value.replace(/[^\d.]/g, ''))} /></Field>
            <Field label="Cheque / Txn No"><TextIn aria-label="Cheque or transaction number" value={f.instrumentNo} onChange={e => set('instrumentNo', e.target.value)} /></Field>
            <Field label="Cheque Date"><DateIn aria-label="Cheque date" value={f.instrumentDate} onChange={v => set('instrumentDate', v)} /></Field>
            <Field label="Narration"><TextIn aria-label="Narration" value={f.narration} onChange={e => set('narration', e.target.value)} /></Field>
          </div>
        </Card>

        <Card title="Paid against bills" aside={<span className={`text-xs font-medium ${balanced ? 'text-brand' : 'text-slate-500'}`}>{matchLine}</span>}>
          <datalist id="custbills">{custBills.map(b => <option key={b.billNo} value={String(b.billNo)}>{`Rs ${money(b.grandTotal)}`}</option>)}</datalist>
          <div className="max-h-[260px] space-y-2 overflow-y-auto pr-1">
            <div className="grid grid-cols-[1fr_7rem_2.25rem] sm:grid-cols-[1fr_9rem_2rem] gap-2 text-xs font-medium text-slate-500"><span>Bill No.</span><span className="text-right">Amount</span><span /></div>
            {allocs.map((a, i) => (
              <div key={i} className="grid grid-cols-[1fr_7rem_2.25rem] sm:grid-cols-[1fr_9rem_2rem] items-center gap-2">
                <TextIn list="custbills" aria-label={`Bill number ${i + 1}`} value={a.ref} onChange={e => setAlloc(i, { ref: e.target.value })} />
                <TextIn num inputMode="decimal" aria-label={`Bill amount ${i + 1}`} value={a.amount} onChange={e => setAlloc(i, { amount: e.target.value.replace(/[^\d.]/g, '') })} />
                {allocs.length > 1
                  ? <button type="button" tabIndex={-1} title="Remove this bill" aria-label={`Remove bill ${i + 1}`} className="h-9 rounded-md text-lg text-slate-400 hover:bg-red-50 hover:text-red-600" onClick={() => setAllocs(x => x.filter((_, j) => j !== i))}>&times;</button>
                  : <span />}
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="mb-2 flex flex-wrap items-center gap-4 text-sm">
        <span className="font-medium text-slate-700">{ids.length ? `${ids.length} receipt(s) selected` : 'Tick receipts to send them to Tally'}</span>
        {blockedSel > 0 && (
          <label className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-1.5 text-amber-900 ring-1 ring-amber-200">
            <input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} />
            <span>Send again even if already sent <span className="text-amber-700">(may create a second entry in Tally)</span></span>
          </label>
        )}
      </div>
      <div className={`${tableWrap} max-h-[40vh]`}>
        <table className={tbl}>
          <thead><tr>
            <th className={`${thc} w-10`} /><th className={thc}>Receipt</th><th className={thc}>Date</th><th className={thc}>Type</th><th className={thc}>Customer</th>
            <th className={thc}>For bills</th><th className={`${thc} text-right`}>Amount</th><th className={thc}>Tally</th><th className={thc}>Delete</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {p.receipts.map(r => (
              <tr key={r.id} className={`cursor-pointer ${sel.has(r.id) ? 'bg-brand-50' : 'hover:bg-slate-50'}`} onClick={() => toggle(r.id)}>
                <td className={tdc}><input type="checkbox" aria-label={`Select receipt ${r.voucherNum}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} onClick={e => e.stopPropagation()} /></td>
                <td className={`${tdc} font-semibold`}>{r.voucherNum}</td><td className={tdc}>{fmtDate(r.date)}</td>
                <td className={tdc}>{r.voucherType} ({r.bankLedger}{r.instrumentNo && ` - ${r.instrumentNo}`})</td>
                <td className={tdc}>{r.customer}</td>
                <td className={tdc}>{r.allocations.length ? r.allocations.map(a => `${a.billReference} (${money(a.amount)})`).join(', ') : 'none - add a bill number before sending to Tally'}</td>
                <td className={`${tdc} text-right font-medium tabular-nums`}>{money(r.amount)}</td>
                <td className={tdc}><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${statusClass(r.tallyStatus)}`}>{statusLabel(r.tallyStatus)}</span></td>
                <td className={tdc}><button className="font-medium text-red-600 hover:underline" aria-label={`Delete receipt ${r.voucherNum}`} onClick={e => { e.stopPropagation(); del(r); }}>Delete</button></td>
              </tr>
            ))}
            {!p.receipts.length && <tr><td colSpan={9} className="p-8 text-center text-slate-500">No receipts yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {st.bar}
    </Page>
  );
}
