'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteRecord, saveRecord, saveTallySettings, type AdminModel } from '../actions';
import { SETTING_DEFS, missingSettings, type TallySettings } from '../../lib/tallySettingsDefs';
import type { BranchDTO, CustomerDTO, FeedDTO } from '../../lib/types';
import { Btn, Card, Field, Page, SelectIn, TextIn, tableWrap, tbl, tdc, thc, useStatus } from '../ui/kit';
import CustomerMaster from './CustomerMaster';

type Col = { key: string; label: string; type?: 'text' | 'number' | 'customer' };
type Row = Record<string, any>;

/** One master window: form on top (labels on the left), list below, toolbar at the bottom. */
function Master({ title, model, cols, rows, blank, customers }: {
  title: string; model: AdminModel; cols: Col[]; rows: Row[]; blank: Row; customers: CustomerDTO[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [cur, setCur] = useState<Row>(blank);   // the record being edited (id present = existing)
  const [search, setSearch] = useState('');
  const st = useStatus();
  const editing = cur.id !== undefined && cur.id !== null;

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? rows.filter(r => Object.values(r).join(' ').toLowerCase().includes(q)) : rows;
  }, [rows, search]);

  const save = () => start(async () => {
    const res = await saveRecord(model, cur);
    if (!res.ok) return st.say('err', res.error ?? 'Failed');
    st.say('ok', editing ? 'Saved.' : 'Added.');
    setCur(blank); router.refresh();
  });
  const del = async () => {
    if (!editing) return;
    if (!(await st.ask(`Delete "${cur.name}"?`))) return;
    start(async () => {
      const res = await deleteRecord(model, cur.id);
      if (!res.ok) return st.say('err', res.error ?? 'Failed');
      st.say('ok', 'Deleted.'); setCur(blank); router.refresh();
    });
  };

  const actions = (
    <>
      <Btn variant="primary" icon="save" loading={pending} onClick={save}>Save</Btn>
      <Btn icon="plus" onClick={() => setCur(blank)}>New</Btn>
      <Btn variant="danger" icon="trash" loading={pending} disabled={!editing} onClick={del}>Delete</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn>
    </>
  );
  return (
    <Page title={title} onLastEnter={save} wide actions={actions}>
      <Card title={editing ? `Editing: ${cur.name ?? ''}` : 'New record'} className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cols.map((c, i) => {
            const v = cur[c.key] ?? '';
            return (
              <Field key={c.key} label={c.label}>
                {c.type === 'customer'
                  ? <SelectIn aria-label={c.label} value={v} onChange={e => setCur({ ...cur, [c.key]: e.target.value })}>
                      <option value="">- none -</option>{customers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</SelectIn>
                  : <TextIn num={c.type === 'number'} inputMode={c.type === 'number' ? 'decimal' : undefined} aria-label={c.label}
                      value={v} autoFocus={i === 0} onChange={e => setCur({ ...cur, [c.key]: e.target.value })} />}
              </Field>
            );
          })}
        </div>
      </Card>

      <div className="mb-2 flex flex-wrap items-center gap-3">
        <input className="inp !w-full sm:!w-72" aria-label="Search" placeholder="Search..." value={search}
          onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setSearch(''); }} />
        <span className="text-sm text-slate-600">{`${shown.length} record(s). ${editing ? 'Editing - press Enter on the last field or Save.' : 'Click a row to edit it.'}`}</span>
      </div>
      <div className={`${tableWrap} max-h-[calc(100vh-520px)] min-h-[160px]`}>
        <table className={tbl}>
          <thead><tr>{cols.map(c => <th key={c.key} className={`${thc} ${c.type === 'number' ? 'text-right' : ''}`}>{c.label}</th>)}</tr></thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map(r => (
              <tr key={r.id} className={`cursor-pointer ${cur.id === r.id ? 'bg-brand-50' : 'hover:bg-slate-50'}`} onClick={() => setCur({ ...r })}>
                {cols.map(c => (
                  <td key={c.key} className={`${tdc} ${c.type === 'number' ? 'text-right tabular-nums' : ''}`}>
                    {c.type === 'customer' ? (customers.find(x => x.id === Number(r[c.key]))?.name ?? '') : String(r[c.key] ?? '')}
                  </td>))}
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={cols.length} className="p-8 text-center text-slate-500">No records.</td></tr>}
          </tbody>
        </table>
      </div>
      {st.bar}
    </Page>
  );
}

const HEADING_FIELDS: { key: string; label: string }[] = [{ key: 'address', label: 'Address' }, { key: 'place', label: 'Place' }, { key: 'pin', label: 'PIN' }, { key: 'phone', label: 'Phone' }, { key: 'gstin', label: 'GSTIN' }];

type Waiting = { bills: number; receipts: number; purchases: number };
function TallySettingsForm({ initial, heading, waiting }: { initial: TallySettings; heading: Record<string, string>; waiting?: Waiting }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [h, setH] = useState(heading);
  const [pending, start] = useTransition();
  const st = useStatus();
  const miss = (t: 'sales' | 'receipt') => missingSettings(t, v);
  const badge = (d: (typeof SETTING_DEFS)[number]) =>
    v[d.key].trim() ? 'set' : d.needed.startsWith('push') ? 'needed to send directly' : d.needed === 'sales' ? 'needed to send bills' : 'needed to send receipts';
  const save = () => start(async () => {
    const r = await saveTallySettings({ ...v, ...Object.fromEntries(HEADING_FIELDS.map(f => [`agency.${f.key}`, h[f.key] ?? ''])) }); st.say(r.ok ? 'ok' : 'err', r.ok ? 'Saved.' : r.error ?? 'Failed'); router.refresh();
  });
  const actions = (
    <>
      <Btn variant="primary" icon="save" loading={pending} onClick={save}>Save Settings</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn>
    </>
  );
  return (
    <Page title="Tally Settings" onLastEnter={save} actions={actions}>
      <Card>
        <p className="mb-4 text-sm text-slate-600">These values are sent to Tally exactly as you type them. Nothing is filled in for you, so until a value is entered, anything that needs it cannot be sent to Tally.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {SETTING_DEFS.map((d, i) => (
            <Field key={d.key} label={<span className="flex items-center justify-between gap-2"><span>{d.label}</span>
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${v[d.key].trim() ? 'bg-brand-100 text-brand' : d.needed.startsWith('push') ? 'bg-slate-100 text-slate-500' : 'bg-orange-100 text-orange-800'}`}>{badge(d)}</span></span>}
              hint={d.help}>
              <TextIn aria-label={d.label} autoFocus={i === 0} value={v[d.key]} onChange={e => setV({ ...v, [d.key]: e.target.value })} />
            </Field>
          ))}
        </div>
        {!v.tallyName.trim() && <p className="mt-4 rounded-md bg-orange-50 px-3 py-2 text-sm text-orange-800">Tally name is still empty, so the top bar, login window and printed headings show the built-in name and address. Fill in the Tally name to use the Tally company name everywhere.</p>}
        <div className="mt-5 space-y-1 text-sm text-slate-700">
          <div>{`Bills: ${miss('sales').length ? `cannot be sent yet (missing ${miss('sales').join(', ')})` : 'ready to send'}`}</div>
          <div>{`Receipts: ${miss('receipt').length ? `cannot be sent yet (missing ${miss('receipt').join(', ')})` : 'ready to send'}`}</div>
          <div>{`Purchases: ${miss('sales').length ? `cannot be pulled by Tally yet (missing ${miss('sales').join(', ')})` : 'ready for Tally to pull'} (Tally takes them; they use the same Godown and Branch as bills)`}</div>
          {waiting && <div className="pt-2 font-medium">{`Waiting for Tally (not yet sent): ${waiting.bills} bills, ${waiting.receipts} receipts, ${waiting.purchases} purchases`}</div>}
        </div>
      </Card>
      <Card title="Printed heading (as in Tally)" className="mt-4">
        <p className="mb-3 text-sm text-slate-600">Optional. Used only for the heading of printed bills and reports. These are never sent to Tally. The agency name is the Tally name above, and the outlet names are the Godown and Branch above.</p>
        <div className="grid gap-4 lg:grid-cols-2">
          {HEADING_FIELDS.map(f => (
            <Field key={f.key} label={f.label}><TextIn aria-label={f.label} value={h[f.key] ?? ''} onChange={e => setH({ ...h, [f.key]: e.target.value })} /></Field>
          ))}
        </div>
      </Card>
      {st.bar}
    </Page>
  );
}

export default function AdminClient(p: { initialTab?: 'Customers' | 'CashCustomers' | 'Branches' | 'Items' | 'Tally'; settings: TallySettings; heading: Record<string, string>; waiting?: { bills: number; receipts: number; purchases: number }; customers: CustomerDTO[]; cashCustomers: CustomerDTO[]; branches: BranchDTO[]; feeds: FeedDTO[] }) {
  const tab = p.initialTab ?? 'Customers';
  if (tab === 'Tally') return <TallySettingsForm initial={p.settings} heading={p.heading} waiting={p.waiting} />;
  if (tab === 'Branches')
    return <Master title="Branch Master" model="branch" rows={p.branches} customers={p.customers}
      blank={{ code: '', name: '', place: '', customerId: '', tallyLedger: '' }}
      cols={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Branch Name' }, { key: 'place', label: 'Place' },
        { key: 'customerId', label: 'Parent Customer', type: 'customer' }, { key: 'tallyLedger', label: 'Tally Ledger Name' }]} />;
  if (tab === 'Items')
    return <Master title="Feed Items" model="feed" rows={p.feeds} customers={p.customers}
      blank={{ name: '', rate: 0, bagWeight: 50, tallyStockItem: '', sortOrder: p.feeds.length, productCode: '', unit: 'BAGS', gstRate: 0 }}
      cols={[{ key: 'name', label: 'Particulars' }, { key: 'rate', label: 'Default Rate', type: 'number' },
        { key: 'bagWeight', label: 'Bag Weight (kg)', type: 'number' }, { key: 'tallyStockItem', label: 'Tally Stock Item Name' },
        { key: 'productCode', label: 'Product Code' }, { key: 'unit', label: 'Unit' },
        { key: 'gstRate', label: 'GST %', type: 'number' }, { key: 'sortOrder', label: 'Order', type: 'number' }]} />;
  if (tab === 'CashCustomers') return <CustomerMaster kind="cash" rows={p.cashCustomers} />;
  return <CustomerMaster kind="credit" rows={p.customers} />;
}
