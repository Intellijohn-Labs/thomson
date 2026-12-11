'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate, money, num } from '../../lib/format';
import { setTallyStatus } from '../actions';
import { downloadTallyJson } from '../../lib/clientDownload';
import { ALL_STATUSES, isPushBlocked, statusHelp, statusLabel } from '../../lib/tallyStatus';
import { Btn, DateInp, Desk, Inp, Lbl, Look, Sel, TBtn, Toolbar, useStatus } from '../ui/win';

type B = { id: number; billNo: number; date: string; customer: string; branches: string; totalQty: number; grandTotal: number; tallyStatus: string };

export default function BillsTable({ bills, initial }: { bills: B[]; initial: { q: string; from: string; to: string; status: string } }) {
  const router = useRouter();
  const [f, setF] = useState(initial);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [mode, setMode] = useState<'sale' | 'purchase' | 'transfer'>('sale');
  const [force, setForce] = useState(false);
  const [pending, start] = useTransition();

  const ids = [...sel];
  const blockedSel = bills.filter(b => sel.has(b.id) && isPushBlocked(b.tallyStatus)).length;
  const st = useStatus(blockedSel > 0 && !force
    ? { type: 'warn', text: `${blockedSel} selected bill(s) were already sent or changed after sending - they are skipped unless you tick "Send again".` } : null);

  const apply = () => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    router.push('/bills?' + p.toString());
  };
  const toggle = (id: number) => setSel(s => { const c = new Set(s); c.has(id) ? c.delete(id) : c.add(id); return c; });
  const allOn = bills.length > 0 && bills.every(b => sel.has(b.id));
  const confirmForce = async () => !force || st.ask('Send again anyway? Bills already in Tally may be entered a SECOND time.');
  const after = (ok: boolean, text: string, clear = false) => { st.say(ok ? 'ok' : 'err', text); if (clear) { setSel(new Set()); router.refresh(); } };

  const sendXml = async () => {
    if (!(await confirmForce())) return;
    st.say('ok', 'Sending to Tally...');
    const res = await fetch('/api/tally', { method: 'POST', body: JSON.stringify({ ids, mode, force }), headers: { 'Content-Type': 'application/json' } });
    const j = await res.json();
    const sk = j.skipped?.length ? ` Skipped (already sent): ${j.skipped.join(', ')}.` : '';
    after(!!j.ok, j.ok ? `Tally accepted ${j.created} of ${j.sent} bill(s).${sk}` : `${j.error}${sk}`, !!(j.ok || j.partial));
  };
  const sendJson = async () => {
    if (!(await confirmForce())) return;
    st.say('ok', 'Sending to Tally...');
    const res = await fetch('/api/tally/json', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'sales', ids, force }) });
    const j = await res.json();
    const sk = j.skipped?.length ? ` Skipped (already sent): ${j.skipped.join(', ')}.` : '';
    after(!!j.ok, j.ok ? `Sent ${j.sent} bill(s) to Tally.${sk}` : `${j.error}${sk}`, !!j.ok);
  };
  const downloadJson = async () => { const r = await downloadTallyJson('sales', ids); after(r.ok, r.ok ? 'File downloaded.' : r.error ?? 'Could not create the file.'); };
  const xmlFile = () => { window.location.assign(`/api/tally?ids=${ids.join(',')}&mode=${mode}`); };
  const mark = (s: 'Pending' | 'Synced') => start(async () => { await setTallyStatus(ids, s); setSel(new Set()); });
  const none = !ids.length;

  return (
    <>
      <Desk title="BILLS" onClose={() => router.push('/billing')} onLastEnter={apply}>
        <Lbl x={8} y={10}>Search</Lbl>
        <Inp x={56} y={6} w={190} aria-label="Search" placeholder="Bill no, customer or branch" value={f.q} autoFocus
          onChange={e => setF({ ...f, q: e.target.value })} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }} />
        <Lbl x={254} y={10}>From</Lbl>
        <DateInp x={286} y={6} w={92} aria-label="From" value={f.from} onChange={v => setF(x => ({ ...x, from: v }))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }} />
        <Lbl x={384} y={10}>To</Lbl>
        <DateInp x={404} y={6} w={92} aria-label="To" value={f.to} onChange={v => setF(x => ({ ...x, to: v }))} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); apply(); } }} />
        <Lbl x={502} y={10}>Tally</Lbl>
        <Sel x={532} y={6} w={118} aria-label="Tally status" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>
          <option value="">All bills</option>{ALL_STATUSES.map(x => <option key={x} value={x}>{statusLabel(x)}</option>)}</Sel>
        <Btn x={654} y={6} w={54} onClick={apply}>Search</Btn>
        <Btn x={714} y={6} w={54} onClick={() => { setF({ q: '', from: '', to: '', status: '' }); router.push('/bills'); }}>Clear</Btn>

        <Look list x={8} y={34} w={764} h={312}>
          <table>
            <thead><tr>
              <th style={{ width: 22 }}><input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(bills.map(b => b.id)))} /></th>
              <th>Bill No</th><th>Date</th><th>Customer</th><th>Branches</th><th className="r">Bags</th><th className="r">Total</th><th>Tally</th><th>Open</th><th>View</th>
            </tr></thead>
            <tbody>
              {bills.map(b => (
                <tr key={b.id} className={sel.has(b.id) ? 'hi' : ''} onClick={() => toggle(b.id)}>
                  <td><input type="checkbox" aria-label={`Select bill ${b.billNo}`} checked={sel.has(b.id)} onChange={() => toggle(b.id)} onClick={e => e.stopPropagation()} /></td>
                  <td><b>{b.billNo}</b></td>
                  <td>{fmtDate(b.date)}</td>
                  <td>{b.customer}</td>
                  <td title={b.branches}>{b.branches}</td>
                  <td className="r">{num(b.totalQty)}</td>
                  <td className="r">{money(b.grandTotal)}</td>
                  <td title={statusHelp(b.tallyStatus)}>{statusLabel(b.tallyStatus)}</td>
                  <td><a href={`/billing?bill=${b.billNo}`} onClick={e => e.stopPropagation()}>Open</a></td>
                  <td><a href={`/print/${b.billNo}/a5`} target="_blank" onClick={e => e.stopPropagation()}>View</a></td>
                </tr>
              ))}
              {!bills.length && <tr><td colSpan={10}>No bills found.</td></tr>}
            </tbody>
          </table>
        </Look>

        <Lbl x={8} y={352}>{ids.length ? `${ids.length} bill(s) selected` : 'Tick bills to send them to Tally'}</Lbl>
        <Lbl x={300} y={352}>XML as</Lbl>
        <Sel x={342} y={348} w={112} aria-label="XML entry type" value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
          <option value="sale">Sales entry</option><option value="purchase">Purchase entry</option><option value="transfer">Stock transfer</option></Sel>
        {blockedSel > 0 && (
          <label className="cs-chk" style={{ left: 466, top: 351 }}>
            <input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} />
            <span>Send again even if already sent</span>
          </label>
        )}

        <Toolbar>
          <TBtn w={80} disabled={none} onClick={sendJson}>Send to<br />Tally</TBtn>
          <TBtn w={80} disabled={none} onClick={downloadJson}>Save Tally<br />File</TBtn>
          <TBtn w={80} disabled={none} onClick={sendXml}>Send to<br />Tally (XML)</TBtn>
          <TBtn w={80} disabled={none} onClick={xmlFile}>Save XML<br />File</TBtn>
          <TBtn w={80} disabled={none || pending} onClick={() => mark('Synced')}>Mark as<br />Sent</TBtn>
          <TBtn w={80} disabled={none || pending} onClick={() => mark('Pending')}>Mark as<br />Not Sent</TBtn>
          <TBtn w={80} aria-label="Close" onClick={() => router.push('/billing')}>Close</TBtn>
        </Toolbar>
        {st.bar}
      </Desk>
    </>
  );
}
