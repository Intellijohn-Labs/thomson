'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteRecord, saveRecord, type AdminModel } from '../actions';
import type { BranchDTO, CustomerDTO, FeedDTO } from '../../lib/types';

type Col = { key: string; label: string; type?: 'text' | 'number' | 'customer'; w?: string };
type Row = Record<string, any>;

function Table({ model, cols, rows, blank, customers, search }: {
  model: AdminModel; cols: Col[]; rows: Row[]; blank: Row; customers: CustomerDTO[]; search: string;
}) {
  const router = useRouter();
  const [, start] = useTransition();
  const [edits, setEdits] = useState<Record<number | 'new', Row>>({} as any);
  const [err, setErr] = useState('');

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? rows.filter(r => Object.values(r).join(' ').toLowerCase().includes(q)) : rows;
  }, [rows, search]);

  const val = (r: Row, k: string) => (edits[r.id]?.[k] ?? r[k] ?? '');
  const setVal = (id: number | 'new', base: Row, k: string, v: any) =>
    setEdits(e => ({ ...e, [id]: { ...base, ...(e[id] ?? {}), [k]: v } }));

  const save = (id: number | 'new', base: Row) => {
    const row = { ...base, ...(edits[id] ?? {}) };
    start(async () => {
      const res = await saveRecord(model, row);
      if (!res.ok) return setErr(res.error ?? 'Failed');
      setErr('');
      setEdits(e => { const c = { ...e }; delete c[id]; return c; });
      router.refresh();
    });
  };
  const del = (r: Row) => {
    if (!confirm(`Delete "${r.name}"?`)) return;
    start(async () => {
      const res = await deleteRecord(model, r.id);
      if (!res.ok) return setErr(res.error ?? 'Failed');
      setErr(''); router.refresh();
    });
  };

  const cell = (id: number | 'new', base: Row, c: Col) => {
    const v = id === 'new' ? edits.new?.[c.key] ?? base[c.key] ?? '' : val(base, c.key);
    if (c.type === 'customer')
      return (
        <select className="inp" value={v ?? ''} onChange={e => setVal(id, base, c.key, e.target.value)}>
          <option value="">— none —</option>
          {customers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      );
    return (
      <input className={`inp ${c.type === 'number' ? 'num' : ''}`} value={v}
        inputMode={c.type === 'number' ? 'decimal' : undefined}
        onChange={e => setVal(id, base, c.key, e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') save(id, base); }} />
    );
  };

  return (
    <div>
      {err && <div className="mb-2 rounded bg-red-50 px-3 py-1.5 text-red-800">{err}</div>}
      <div className="overflow-auto rounded border border-slate-200">
        <table className="w-full min-w-[1000px]">
          <thead><tr>{cols.map(c => <th key={c.key} className="th" style={{ width: c.w }}>{c.label}</th>)}<th className="th w-36" /></tr></thead>
          <tbody>
            <tr className="bg-brand-light/40">
              {cols.map(c => <td key={c.key} className="p-0.5">{cell('new', blank, c)}</td>)}
              <td className="p-0.5"><button className="btn btn-primary w-full justify-center" onClick={() => save('new', blank)}>+ Add</button></td>
            </tr>
            {shown.map(r => (
              <tr key={r.id} className="border-t border-slate-100">
                {cols.map(c => <td key={c.key} className="p-0.5">{cell(r.id, r, c)}</td>)}
                <td className="flex gap-1 p-0.5">
                  <button className="btn" disabled={!edits[r.id]} onClick={() => save(r.id, r)}>Save</button>
                  <button className="btn btn-danger" onClick={() => del(r)}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-1 text-xs text-slate-500">{shown.length} record(s). Edit a row, then press Enter or Save.</p>
    </div>
  );
}

const TABS = ['Customers', 'Branches', 'Feed Items'] as const;

export default function AdminClient(p: { initialTab?: (typeof TABS)[number]; customers: CustomerDTO[]; branches: BranchDTO[]; feeds: FeedDTO[] }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>(p.initialTab ?? 'Customers');
  const [search, setSearch] = useState('');
  return (
    <main className="mx-auto max-w-[1500px] space-y-3 p-3">
      <div className="card flex flex-wrap items-center gap-2 p-2">
        {TABS.map(t => (
          <button key={t} onClick={() => { setTab(t); setSearch(''); }}
            className={`rounded px-4 py-1.5 font-semibold ${tab === t ? 'bg-brand text-white' : 'hover:bg-slate-100'}`}>{t}</button>
        ))}
        <input className="inp ml-auto w-64" placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} />
      </div>
      <div className="card p-3">
        {tab === 'Customers' && (
          <Table model="customer" rows={p.customers} customers={p.customers} search={search}
            blank={{ name: '', address: '', place: '', gstin: '', phone: '', tallyLedger: '', pin: '', state: '32-KERALA', country: 'India' }}
            cols={[{ key: 'name', label: 'Name' }, { key: 'address', label: 'Address' }, { key: 'place', label: 'Place' },
              { key: 'gstin', label: 'GSTIN', w: '160px' }, { key: 'phone', label: 'Phone', w: '120px' }, { key: 'tallyLedger', label: 'Tally Ledger Name' },
              { key: 'pin', label: 'PIN', w: '90px' }, { key: 'state', label: 'State (Tally POS)', w: '130px' }, { key: 'country', label: 'Country', w: '90px' }]} />
        )}
        {tab === 'Branches' && (
          <Table model="branch" rows={p.branches} customers={p.customers} search={search}
            blank={{ code: '', name: '', place: '', customerId: '', tallyLedger: '' }}
            cols={[{ key: 'code', label: 'Code', w: '90px' }, { key: 'name', label: 'Branch Name' }, { key: 'place', label: 'Place' },
              { key: 'customerId', label: 'Parent Customer', type: 'customer' }, { key: 'tallyLedger', label: 'Tally Ledger Name' }]} />
        )}
        {tab === 'Feed Items' && (
          <Table model="feed" rows={p.feeds} customers={p.customers} search={search}
            blank={{ name: '', rate: 0, bagWeight: 50, tallyStockItem: '', sortOrder: p.feeds.length, productCode: '', unit: 'BAGS', gstRate: 0 }}
            cols={[{ key: 'name', label: 'Particulars' }, { key: 'rate', label: 'Default Rate', type: 'number', w: '120px' },
              { key: 'bagWeight', label: 'Bag Weight (kg)', type: 'number', w: '130px' },
              { key: 'tallyStockItem', label: 'Tally Stock Item Name' }, { key: 'productCode', label: 'Product Code', w: '110px' }, { key: 'unit', label: 'Unit', w: '80px' },
              { key: 'gstRate', label: 'GST %', type: 'number', w: '80px' }, { key: 'sortOrder', label: 'Order', type: 'number', w: '80px' }]} />
        )}
      </div>
    </main>
  );
}
