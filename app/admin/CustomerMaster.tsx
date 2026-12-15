'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteRecord, saveRecord } from '../actions';
import type { CustomerDTO } from '../../lib/types';
import { Btn, Card, Field, Page, TextIn, useStatus } from '../ui/kit';

type Form = {
  id?: number; name: string; address: string; place: string; district: string; stateName: string; stateCode: string; pin: string; phone: string;
  tin: string; cstNo: string; gstin: string; openingDr: string; advanceCr: string; tallyLedger: string; country: string;
};
const blank: Form = { name: '', address: '', place: '', district: '', stateName: 'KERALA', stateCode: '32', pin: '', phone: '', tin: '', cstNo: '', gstin: '', openingDr: '', advanceCr: '', tallyLedger: '', country: 'India' };
// the state is kept as one text like "32-KERALA" (this is what the Tally export reads), shown here as code + name
const splitState = (s?: string | null) => { const m = /^(\d+)\s*-\s*(.*)$/.exec(s ?? ''); return m ? { code: m[1], name: m[2] } : { code: '', name: s ?? '' }; };
const toForm = (c: CustomerDTO): Form => {
  const st = splitState(c.state);
  return { id: c.id, name: c.name, address: c.address, place: c.place, district: c.district ?? '', stateName: st.name, stateCode: st.code, pin: c.pin ?? '', phone: c.phone,
    tin: c.tin ?? '', cstNo: c.cstNo ?? '', gstin: c.gstin, openingDr: c.openingDr != null ? String(c.openingDr) : '', advanceCr: c.advanceCr != null ? String(c.advanceCr) : '',
    tallyLedger: c.tallyLedger, country: c.country ?? 'India' };
};

/** Customer master: list on the left, form on the right. Used for credit-bill customers and for cash-bill customers (F2). */
export default function CustomerMaster({ kind, rows }: { kind: 'credit' | 'cash'; rows: CustomerDTO[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const st = useStatus();
  const [sel, setSel] = useState<number | null>(null);
  const [mode, setMode] = useState<'view' | 'add' | 'edit'>('view');
  const [f, setF] = useState<Form>(blank);
  const [search, setSearch] = useState('');
  const title = kind === 'cash' ? 'Cash Bill Customer Master' : 'Credit Bill Customer Master';
  const shown = useMemo(() => { const q = search.trim().toLowerCase(); return q ? rows.filter(r => `${r.name} ${r.place}`.toLowerCase().includes(q)) : rows; }, [rows, search]);
  const ro = mode === 'view';
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setF(x => ({ ...x, [k]: e.target.value }));
  const pick = (c: CustomerDTO) => { setSel(c.id); setF(toForm(c)); setMode('view'); };

  const add = () => { setSel(null); setF(blank); setMode('add'); };
  const edit = () => { if (sel === null) return st.say('err', 'Select a customer on the left first.'); setMode('edit'); };
  const save = () => {
    if (mode === 'view') return st.say('err', 'Press Add or Edit first.');
    start(async () => {
      const state = f.stateCode.trim() ? `${f.stateCode.trim()}-${f.stateName.trim()}` : f.stateName.trim();
      const res = await saveRecord('customer', { ...f, state, kind });
      if (!res.ok) return st.say('err', res.error ?? 'Failed');
      st.say('ok', mode === 'add' ? 'Added.' : 'Saved.');
      setMode('view'); router.refresh();
    });
  };
  const del = async () => {
    if (sel === null) return st.say('err', 'Select a customer on the left first.');
    if (!(await st.ask(`Delete "${f.name}"?`))) return;
    start(async () => {
      const res = await deleteRecord('customer', sel);
      if (!res.ok) return st.say('err', res.error ?? 'Failed');
      st.say('ok', 'Deleted.'); setSel(null); setF(blank); setMode('view'); router.refresh();
    });
  };

  const actions = (
    <>
      <Btn icon="plus" onClick={add}>Add</Btn>
      <Btn icon="file" onClick={edit}>Edit</Btn>
      <Btn variant="danger" icon="trash" loading={pending} onClick={del}>Delete</Btn>
      <Btn variant="primary" icon="save" loading={pending} disabled={ro} onClick={save}>Save</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => router.push('/billing')}>Close</Btn>
    </>
  );
  return (
    <Page title={title} wide actions={actions} onLastEnter={() => { if (!ro) save(); }}>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(260px,1fr)_2fr]">
        <Card title={`Customers (${rows.length})`} className="overflow-hidden">
          <div className="-m-4">
            <div className="border-b border-slate-100 p-3">
              <input className="inp" aria-label="Search" placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} />
            </div>
            <div className="max-h-[calc(100vh-330px)] min-h-[200px] overflow-auto">
              <table className="lst w-full">
                <thead><tr><th>Name</th><th>Place</th></tr></thead>
                <tbody>
                  {shown.map(c => (
                    <tr key={c.id} aria-selected={sel === c.id} onClick={() => pick(c)}><td className="px-3 py-1.5">{c.name}</td><td className="px-3 py-1.5">{c.place}</td></tr>
                  ))}
                  {!shown.length && <tr><td colSpan={2} className="p-6 text-center text-slate-500">No customers.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </Card>

        <Card title={mode === 'add' ? 'New customer' : mode === 'edit' ? `Editing: ${f.name}` : sel === null ? 'Customer details' : f.name}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" className="sm:col-span-2"><TextIn aria-label="Name" readOnly={ro} value={f.name} onChange={set('name')} /></Field>
            <Field label="Address" className="sm:col-span-2"><TextIn aria-label="Address" readOnly={ro} value={f.address} onChange={set('address')} /></Field>
            <Field label="Place"><TextIn aria-label="Place" readOnly={ro} value={f.place} onChange={set('place')} /></Field>
            <Field label="District"><TextIn aria-label="District" readOnly={ro} value={f.district} onChange={set('district')} /></Field>
            <Field label="State"><TextIn aria-label="State" readOnly={ro} value={f.stateName} onChange={set('stateName')} /></Field>
            <Field label="State Code"><TextIn aria-label="State Code" readOnly={ro} value={f.stateCode} onChange={set('stateCode')} /></Field>
            <Field label="PIN Code"><TextIn aria-label="PIN Code" readOnly={ro} inputMode="numeric" value={f.pin} onChange={set('pin')} /></Field>
            <Field label="Tel. No."><TextIn aria-label="Tel. No." readOnly={ro} inputMode="tel" value={f.phone} onChange={set('phone')} /></Field>
            <Field label="TIN"><TextIn aria-label="TIN" readOnly={ro} value={f.tin} onChange={set('tin')} /></Field>
            <Field label="CST. No."><TextIn aria-label="CST. No." readOnly={ro} value={f.cstNo} onChange={set('cstNo')} /></Field>
            <Field label="GSTIN" className="sm:col-span-2"><TextIn aria-label="GSTIN" readOnly={ro} value={f.gstin} onChange={set('gstin')} /></Field>
            <Field label="Opening DR"><TextIn num aria-label="Opening DR" inputMode="decimal" readOnly={ro} value={f.openingDr} onChange={e => setF(x => ({ ...x, openingDr: e.target.value.replace(/[^\d.]/g, '') }))} /></Field>
            <Field label="Advance CR"><TextIn num aria-label="Advance CR" inputMode="decimal" readOnly={ro} value={f.advanceCr} onChange={e => setF(x => ({ ...x, advanceCr: e.target.value.replace(/[^\d.]/g, '') }))} /></Field>
            <Field label="Tally Ledger Name" className="sm:col-span-2"><TextIn aria-label="Tally Ledger Name" readOnly={ro} value={f.tallyLedger} onChange={set('tallyLedger')} /></Field>
            <Field label="Country"><TextIn aria-label="Country" readOnly={ro} value={f.country} onChange={set('country')} /></Field>
          </div>
          <p className="mt-3 text-xs text-slate-500">{ro ? 'Click a customer on the left, then Edit. Use Add for a new one.' : 'Press Enter to go to the next box; Enter on the last box saves.'}</p>
        </Card>
      </div>
      {st.bar}
    </Page>
  );
}
