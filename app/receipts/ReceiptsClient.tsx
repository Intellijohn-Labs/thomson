'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate, money, r2, todayInput } from '../../lib/format';
import { downloadTallyJson } from '../../lib/clientDownload';
import { isPushBlocked, statusLabel } from '../../lib/tallyStatus';
import { deleteReceipt, saveReceipt, setReceiptStatus } from '../receipt-actions';
import { Btn, DateInp, Desk, Inp, Lbl, Look, Sel, TBtn, Toolbar, useStatus } from '../ui/win';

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

  return (
    <Desk title="RECEIPTS" onClose={() => router.push('/billing')} onLastEnter={add}>
      <Lbl x={8} y={12}>Date</Lbl>
      <DateInp x={100} y={8} w={108} aria-label="Date" value={f.date} onChange={v => set('date', v)} />
      <Lbl x={8} y={36}>Type</Lbl>
      <Sel x={100} y={32} w={108} aria-label="Type" value={f.voucherType}
        onChange={e => { set('voucherType', e.target.value); set('bankLedger', e.target.value === 'Cash Receipt' ? 'Cash' : 'Bank'); }}>
        <option value="Bank Receipt">Bank</option><option value="Cash Receipt">Cash</option></Sel>
      <Lbl x={8} y={60}>Account</Lbl>
      <Inp x={100} y={56} w={268} aria-label="Bank or cash account" value={f.bankLedger} onChange={e => set('bankLedger', e.target.value)} />
      <Lbl x={8} y={84}>Receipt No</Lbl>
      <Inp x={100} y={80} w={268} aria-label="Receipt number (blank for automatic)" placeholder="(blank = automatic)" value={f.voucherNum} onChange={e => set('voucherNum', e.target.value)} />
      <Lbl x={8} y={108}>Customer</Lbl>
      <Sel x={100} y={104} w={268} aria-label="Customer" value={f.customerId} onChange={e => set('customerId', e.target.value)}>
        <option value="">- select -</option>{p.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Sel>
      <Lbl x={8} y={132}>Amount</Lbl>
      <Inp x={100} y={128} w={108} right inputMode="decimal" aria-label="Amount received" value={f.amount} onChange={e => set('amount', e.target.value.replace(/[^\d.]/g, ''))} />
      <Lbl x={8} y={156}>Cheque/Txn</Lbl>
      <Inp x={100} y={152} w={268} aria-label="Cheque or transaction number" value={f.instrumentNo} onChange={e => set('instrumentNo', e.target.value)} />
      <Lbl x={8} y={180}>Cheque Date</Lbl>
      <DateInp x={100} y={176} w={108} aria-label="Cheque date" value={f.instrumentDate} onChange={v => set('instrumentDate', v)} />
      <Lbl x={8} y={204}>Narration</Lbl>
      <Inp x={100} y={200} w={268} aria-label="Narration" value={f.narration} onChange={e => set('narration', e.target.value)} />

      <Lbl x={394} y={12} u>Paid against bills:</Lbl>
      <Lbl x={394} y={36}>Bill No.</Lbl>
      <Lbl x={560} y={36}>Amount</Lbl>
      <datalist id="custbills">{custBills.map(b => <option key={b.billNo} value={String(b.billNo)}>{`Rs ${money(b.grandTotal)}`}</option>)}</datalist>
      <div style={{ position: 'absolute', left: 386, top: 52, width: 392, height: 98, overflowY: 'auto', overflowX: 'hidden' }}>
        {allocs.map((a, i) => (
          <div key={i}>
            <Inp x={8} y={2 + 24 * i} w={160} list="custbills" aria-label={`Bill number ${i + 1}`} value={a.ref} onChange={e => setAlloc(i, { ref: e.target.value })} />
            <Inp x={174} y={2 + 24 * i} w={96} right inputMode="decimal" aria-label={`Bill amount ${i + 1}`} value={a.amount} onChange={e => setAlloc(i, { amount: e.target.value.replace(/[^\d.]/g, '') })} />
            {allocs.length > 1 && <Btn x={278} y={2 + 24 * i} w={22} tabIndex={-1} title="Remove this bill" aria-label={`Remove bill ${i + 1}`} onClick={() => setAllocs(x => x.filter((_, j) => j !== i))}>x</Btn>}
          </div>
        ))}
      </div>
      <Lbl x={394} y={158}>{amount > 0 || allocated > 0
        ? (balanced ? `OK - bills add up to ${money(allocated)}, matches the amount`
          : `Bills add up to ${money(allocated)} of ${money(amount)} - ${remaining > 0 ? `${money(remaining)} still to place` : `${money(-remaining)} too much`}`)
        : ''}</Lbl>

      <Look list x={8} y={226} w={764} h={120}>
        <table>
          <thead><tr>
            <th style={{ width: 22 }} /><th>Receipt</th><th>Date</th><th>Type</th><th>Customer</th><th>For bills</th><th className="r">Amount</th><th>Tally</th><th>Delete</th>
          </tr></thead>
          <tbody>
            {p.receipts.map(r => (
              <tr key={r.id} className={sel.has(r.id) ? 'hi' : ''} onClick={() => toggle(r.id)}>
                <td><input type="checkbox" aria-label={`Select receipt ${r.voucherNum}`} checked={sel.has(r.id)} onChange={() => toggle(r.id)} onClick={e => e.stopPropagation()} /></td>
                <td><b>{r.voucherNum}</b></td><td>{fmtDate(r.date)}</td>
                <td>{r.voucherType} ({r.bankLedger}{r.instrumentNo && ` - ${r.instrumentNo}`})</td>
                <td>{r.customer}</td>
                <td>{r.allocations.length ? r.allocations.map(a => `${a.billReference} (${money(a.amount)})`).join(', ') : 'none - add a bill number before sending to Tally'}</td>
                <td className="r">{money(r.amount)}</td>
                <td>{statusLabel(r.tallyStatus)}</td>
                <td><button className="lnk" aria-label={`Delete receipt ${r.voucherNum}`} onClick={e => { e.stopPropagation(); del(r); }}>Delete</button></td>
              </tr>
            ))}
            {!p.receipts.length && <tr><td colSpan={9}>No receipts yet.</td></tr>}
          </tbody>
        </table>
      </Look>

      <Lbl x={8} y={352}>{ids.length ? `${ids.length} receipt(s) selected` : 'Tick receipts to send them to Tally'}</Lbl>
      {blockedSel > 0 && (
        <label className="cs-chk" style={{ left: 300, top: 351 }}>
          <input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} />
          <span>Send again even if already sent</span>
        </label>
      )}

      <Toolbar>
        <TBtn w={80} disabled={pending} onClick={add}>Save<br />Receipt</TBtn>
        <TBtn w={80} onClick={addAlloc}>Add Bill<br />Row</TBtn>
        <TBtn w={80} disabled={none} onClick={sync}>Send to<br />Tally</TBtn>
        <TBtn w={80} disabled={none} onClick={download}>Save Tally<br />File</TBtn>
        <TBtn w={80} disabled={none || pending} onClick={() => mark('Synced')}>Mark as<br />Sent</TBtn>
        <TBtn w={80} disabled={none || pending} onClick={() => mark('Pending')}>Mark as<br />Not Sent</TBtn>
        <TBtn w={80} aria-label="Close" onClick={() => router.push('/billing')}>Close</TBtn>
      </Toolbar>
      {st.bar}
    </Desk>
  );
}
