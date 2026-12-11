'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { fmtDate, money, num } from '../../lib/format';
import { setTallyStatus } from '../actions';
import { downloadTallyJson } from '../../lib/clientDownload';
import { ALL_STATUSES, isPushBlocked, statusClass, statusHelp, statusLabel } from '../../lib/tallyStatus';
import { Btn, Card, DateIn, Field, Icon, Page, SelectIn, TextIn, tableWrap, tbl, tdc, thc, useStatus } from '../ui/kit';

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

  const enterApply = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); apply(); } };
  const actions = (
    <>
      <Btn variant="primary" icon="send" disabled={none} onClick={sendJson}>Send to Tally</Btn>
      <Btn icon="download" disabled={none} onClick={downloadJson}>Save Tally File</Btn>
      <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <Btn icon="send" disabled={none} onClick={sendXml}>Send to Tally (XML)</Btn>
      <Btn icon="download" disabled={none} onClick={xmlFile}>Save XML File</Btn>
      <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <Btn icon="check" loading={pending} disabled={none} onClick={() => mark('Synced')}>Mark as Sent</Btn>
      <Btn icon="undo" loading={pending} disabled={none} onClick={() => mark('Pending')}>Mark as Not Sent</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn>
    </>
  );

  return (
    <Page title="Bills" onLastEnter={apply} wide actions={actions}>
      <Card className="mb-4">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Search" className="w-full min-w-0 sm:w-auto sm:min-w-[14rem] sm:flex-1">
            <TextIn aria-label="Search" placeholder="Bill no, customer or branch" value={f.q} autoFocus
              onChange={e => setF({ ...f, q: e.target.value })} onKeyDown={enterApply} /></Field>
          <Field label="From" className="w-[calc(50%-0.375rem)] sm:w-36"><DateIn aria-label="From" value={f.from} onChange={v => setF(x => ({ ...x, from: v }))} onKeyDown={enterApply} /></Field>
          <Field label="To" className="w-[calc(50%-0.375rem)] sm:w-36"><DateIn aria-label="To" value={f.to} onChange={v => setF(x => ({ ...x, to: v }))} onKeyDown={enterApply} /></Field>
          <Field label="Tally" className="w-full sm:w-48">
            <SelectIn aria-label="Tally status" value={f.status} onChange={e => setF({ ...f, status: e.target.value })}>
              <option value="">All bills</option>{ALL_STATUSES.map(x => <option key={x} value={x}>{statusLabel(x)}</option>)}</SelectIn></Field>
          <Btn variant="primary" icon="search" onClick={apply}>Search</Btn>
          <Btn onClick={() => { setF({ q: '', from: '', to: '', status: '' }); router.push('/bills'); }}>Clear</Btn>
        </div>
      </Card>

      <div className="mb-2 flex flex-wrap items-center gap-4 text-sm">
        <span className="font-medium text-slate-700">{ids.length ? `${ids.length} bill(s) selected` : 'Tick bills to send them to Tally'}</span>
        <label className="flex items-center gap-2 text-slate-600">XML as
          <SelectIn className="!h-8 !w-auto" aria-label="XML entry type" value={mode} onChange={e => setMode(e.target.value as typeof mode)}>
            <option value="sale">Sales entry</option><option value="purchase">Purchase entry</option><option value="transfer">Stock transfer</option></SelectIn></label>
        {blockedSel > 0 && (
          <label className="flex items-center gap-2 rounded-md bg-amber-50 px-3 py-1.5 text-amber-900 ring-1 ring-amber-200">
            <input type="checkbox" checked={force} onChange={e => setForce(e.target.checked)} />
            <span>Send again even if already sent <span className="text-amber-700">(may create a second entry in Tally)</span></span>
          </label>
        )}
      </div>

      <div className={`${tableWrap} max-h-[calc(100vh-330px)]`}>
        <table className={tbl}>
          <thead><tr>
            <th className={`${thc} w-10`}><input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSel(allOn ? new Set() : new Set(bills.map(b => b.id)))} /></th>
            <th className={thc}>Bill No</th><th className={thc}>Date</th><th className={thc}>Customer</th><th className={thc}>Branches</th>
            <th className={`${thc} text-right`}>Bags</th><th className={`${thc} text-right`}>Total</th><th className={thc}>Tally</th><th className={thc}>Open</th><th className={thc}>View</th>
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {bills.map(b => (
              <tr key={b.id} className={`cursor-pointer ${sel.has(b.id) ? 'bg-brand-50' : 'hover:bg-slate-50'}`} onClick={() => toggle(b.id)}>
                <td className={tdc}><input type="checkbox" aria-label={`Select bill ${b.billNo}`} checked={sel.has(b.id)} onChange={() => toggle(b.id)} onClick={e => e.stopPropagation()} /></td>
                <td className={`${tdc} font-semibold tabular-nums`}>{b.billNo}</td>
                <td className={tdc}>{fmtDate(b.date)}</td>
                <td className={tdc}>{b.customer}</td>
                <td className={`${tdc} max-w-xs truncate text-slate-600`} title={b.branches}>{b.branches}</td>
                <td className={`${tdc} text-right tabular-nums`}>{num(b.totalQty)}</td>
                <td className={`${tdc} text-right font-medium tabular-nums`}>{money(b.grandTotal)}</td>
                <td className={tdc}><span title={statusHelp(b.tallyStatus)} className={`rounded-full px-2 py-0.5 text-xs font-semibold ${statusClass(b.tallyStatus)}`}>{statusLabel(b.tallyStatus)}</span></td>
                <td className={tdc}><a className="font-medium text-brand hover:underline" href={`/billing?bill=${b.billNo}`} onClick={e => e.stopPropagation()}>Open</a></td>
                <td className={tdc}><a className="font-medium text-brand hover:underline" href={`/print/${b.billNo}/a5`} target="_blank" onClick={e => e.stopPropagation()}>View</a></td>
              </tr>
            ))}
            {!bills.length && <tr><td colSpan={10} className="p-8 text-center text-slate-500">No bills found.</td></tr>}
          </tbody>
        </table>
      </div>
      {st.bar}
    </Page>
  );
}
