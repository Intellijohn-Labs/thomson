'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { applyImport, previewImport, type ImportKind, type RowResult } from '../import-actions';
import { readTable, type Row } from '../../lib/clientTable';
import { Btn, Card, Page, useStatus } from '../ui/kit';

const KINDS: Record<ImportKind, { title: string; cols: string; required: string; sample: string; note: string }> = {
  customers: { title: 'Customers', cols: 'name, address, place, gstin, phone, tally_ledger, pin, district, tin, cst_no, opening_dr, advance_cr, kind', required: 'name',
    sample: 'name,address,place,gstin,phone,kind\nSAMPLE POULTRY FARM,1 Main Road,KOMBODINJAMMAKKAL,,9999900000,credit\nSAMPLE CASH BUYER,,THRISSUR,,,cash\n', note: 'kind = credit (default) or cash. An existing customer is matched by name and kind.' },
  branches: { title: 'Branches (with their customer)', cols: 'code, name, place, customer, tally_ledger', required: 'code, name',
    sample: 'code,name,place,customer\n101,SAMPLE BRANCH 1,KOMBODINJAMMAKKAL,SAMPLE POULTRY FARM\n102,SAMPLE BRANCH 2,THRISSUR,SAMPLE POULTRY FARM\n', note: 'customer must be an existing customer name (import customers first). An existing branch is matched by code.' },
  rates: { title: 'Feed item rates', cols: 'item, rate, date', required: 'item, rate',
    sample: 'item,rate,date\nPre Starter 50 kg,2100,16/12/2026\nStarter 50 kg,2050,16/12/2026\n', note: 'item must match an existing item name exactly. date is optional (dd/mm/yyyy or yyyy-mm-dd; default today). Rates are dated, so old bills and earlier dates never change.' },
};
const badge = { new: 'bg-green-100 text-green-800', update: 'bg-blue-100 text-blue-800', skip: 'bg-slate-100 text-slate-600', error: 'bg-red-100 text-red-700' } as const;

export default function ImportClient() {
  const router = useRouter();
  const st = useStatus();
  const [kind, setKind] = useState<ImportKind>('customers');
  const [rows, setRows] = useState<Row[]>([]);
  const [res, setRes] = useState<RowResult[] | null>(null);
  const [upd, setUpd] = useState(false);
  const [busy, setBusy] = useState(false);
  const K = KINDS[kind];

  const check = async (r = rows, k = kind) => {
    setBusy(true); const p = await previewImport(k, r); setBusy(false);
    if (!p.ok) { setRes(null); return st.say('err', p.error); }
    setRes(p.results);
  };
  const onFile = async (f: File | undefined) => {
    setRes(null); if (!f) return setRows([]);
    try { const r = await readTable(f); setRows(r); await check(r); } catch (e: any) { setRows([]); st.say('err', e?.message ?? 'Could not read the file.'); }
  };
  const count = (s: RowResult['status']) => res?.filter(x => x.status === s).length ?? 0;
  const run = async () => {
    if (!res) return;
    const willChange = count('new') + (upd || kind === 'rates' ? count('update') : 0);
    if (!willChange) return st.say('err', 'Nothing to import.');
    const q = kind === 'rates' ? `Change ${count('update')} rates as listed (dated, old bills unchanged)?`
      : upd ? `Import ${count('new')} new rows and OVERWRITE ${count('update')} existing rows?` : `Import ${count('new')} new rows? (${count('update')} existing rows will be left as they are)`;
    if (!(await st.ask(q))) return;
    setBusy(true); const r = await applyImport(kind, rows, upd || kind === 'rates'); setBusy(false);
    if (!r.ok) return st.say('err', r.error);
    st.say('ok', `Done: ${r.created} added, ${r.updated} updated.`); setRes(null); setRows([]);
  };
  const sample = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([K.sample], { type: 'text/csv' })); a.download = `sample-${kind}.csv`; a.click(); };

  return (
    <Page title="Import (CSV / Excel)" actions={<>
      <Btn variant="primary" icon="save" loading={busy} disabled={!res} onClick={run}>Import</Btn>
      <Btn onClick={() => check()} disabled={!rows.length}>Dry run again</Btn>
      <Btn onClick={sample}>Download sample file</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn></>}>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="1. Choose what to import">
          <div className="mb-3 flex flex-wrap gap-2">
            {(Object.keys(KINDS) as ImportKind[]).map(k => (
              <label key={k} className={`cursor-pointer rounded-md border px-3 py-2 text-sm ${kind === k ? 'border-brand bg-brand-50 font-semibold text-brand' : 'border-slate-300'}`}>
                <input type="radio" className="mr-2" name="kind" checked={kind === k} onChange={() => { setKind(k); setRes(null); setRows([]); }} />{KINDS[k].title}</label>))}
          </div>
          <p className="text-sm text-slate-700"><b>Columns:</b> {K.cols}</p>
          <p className="text-sm text-slate-700"><b>Required:</b> {K.required}</p>
          <p className="mt-1 text-sm text-slate-600">{K.note}</p>
          <p className="mt-1 text-sm text-slate-600">The first row must be the column names. Excel (.xlsx) uses the first sheet. Data goes into the database this app is connected to.</p>
        </Card>
        <Card title="2. Choose the file (nothing is saved yet)">
          <input type="file" accept=".csv,.tsv,.txt,.xlsx" aria-label="File to import" onChange={e => onFile(e.target.files?.[0])} className="block w-full text-sm" />
          {kind !== 'rates' && <label className="mt-4 flex items-center gap-2 text-sm text-slate-700"><input type="checkbox" checked={upd} onChange={e => setUpd(e.target.checked)} /> Also update rows that already exist (I will be asked first)</label>}
          {res && <p className="mt-4 text-sm font-medium text-slate-800">{res.length} rows: {count('new')} new, {count('update')} {kind === 'rates' ? 'rate changes' : 'existing'}, {count('skip')} unchanged, <span className={count('error') ? 'text-red-700' : ''}>{count('error')} with errors</span>. Rows with errors are never imported.</p>}
        </Card>
      </div>
      {res && (
        <Card title="3. Dry run result, row by row" className="mt-4">
          <div className="max-h-[50vh] overflow-auto"><table className="w-full text-sm">
            <thead className="sticky top-0 bg-white"><tr className="text-left text-[13px] uppercase tracking-wide text-slate-500"><th className="py-1">Line</th><th>Status</th><th>Item</th><th>What will happen</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{res.map(x => (
              <tr key={x.line}><td className="py-1 tabular-nums">{x.line}</td><td><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${badge[x.status]}`}>{x.status}</span></td><td className="pr-3">{x.key}</td><td className={x.status === 'error' ? 'text-red-700' : 'text-slate-600'}>{x.message}</td></tr>))}</tbody>
          </table></div>
        </Card>)}
      {st.bar}
    </Page>
  );
}
