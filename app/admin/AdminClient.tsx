'use client';
import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { deleteRecord, saveRecord, saveTallySettings, type AdminModel } from '../actions';
import { SETTING_DEFS, missingSettings, type TallySettings } from '../../lib/tallySettingsDefs';
import type { BranchDTO, CustomerDTO, FeedDTO } from '../../lib/types';
import { Desk, Inp, Lbl, Look, Sel, TBtn, Toolbar, useStatus } from '../ui/win';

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

  const half = Math.ceil(cols.length / 2);
  const formH = 8 + half * 24;
  const listY = formH + 32;
  const place = (i: number) => (i < half ? { lx: 8, fx: 140, fw: 230, y: 8 + i * 24 } : { lx: 394, fx: 524, fw: 236, y: 8 + (i - half) * 24 });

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

  return (
    <Desk title={title} onClose={() => router.push('/billing')} onLastEnter={save}>
      {cols.map((c, i) => {
        const { lx, fx, fw, y } = place(i);
        const v = cur[c.key] ?? '';
        return (
          <div key={c.key}>
            <Lbl x={lx} y={y + 4}>{c.label}</Lbl>
            {c.type === 'customer'
              ? <Sel x={fx} y={y} w={fw} aria-label={c.label} value={v} onChange={e => setCur({ ...cur, [c.key]: e.target.value })}>
                  <option value="">- none -</option>{customers.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</Sel>
              : <Inp x={fx} y={y} w={fw} right={c.type === 'number'} inputMode={c.type === 'number' ? 'decimal' : undefined} aria-label={c.label}
                  value={v} autoFocus={i === 0} onChange={e => setCur({ ...cur, [c.key]: e.target.value })} />}
          </div>
        );
      })}

      <Lbl x={8} y={formH + 8}>Search</Lbl>
      <input className="cs-f" aria-label="Search" style={{ left: 76, top: formH + 4, width: 292, height: 22 }} value={search}
        onChange={e => setSearch(e.target.value)} onKeyDown={e => { if (e.key === 'Escape') setSearch(''); }} />
      <Lbl x={394} y={formH + 8}>{`${shown.length} record(s). ${editing ? 'Editing - press Enter on the last field or Save.' : 'Click a row to edit it.'}`}</Lbl>

      <Look list x={8} y={listY} w={764} h={346 - listY}>
        <table>
          <thead><tr>{cols.map(c => <th key={c.key} className={c.type === 'number' ? 'r' : ''}>{c.label}</th>)}</tr></thead>
          <tbody>
            {shown.map(r => (
              <tr key={r.id} className={cur.id === r.id ? 'hi' : ''} onClick={() => setCur({ ...r })}>
                {cols.map(c => (
                  <td key={c.key} className={c.type === 'number' ? 'r' : ''}>
                    {c.type === 'customer' ? (customers.find(x => x.id === Number(r[c.key]))?.name ?? '') : String(r[c.key] ?? '')}
                  </td>))}
              </tr>
            ))}
            {!shown.length && <tr><td colSpan={cols.length}>No records.</td></tr>}
          </tbody>
        </table>
      </Look>

      <Toolbar>
        <TBtn w={80} disabled={pending} onClick={save}>Save</TBtn>
        <TBtn w={80} onClick={() => setCur(blank)}>New</TBtn>
        <TBtn w={80} disabled={!editing || pending} onClick={del}>Delete</TBtn>
        <TBtn w={80} aria-label="Close" onClick={() => router.push('/billing')}>Close</TBtn>
      </Toolbar>
      {st.bar}
    </Desk>
  );
}

function TallySettingsForm({ initial }: { initial: TallySettings }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const [pending, start] = useTransition();
  const st = useStatus();
  const miss = (t: 'sales' | 'receipt') => missingSettings(t, v);
  const badge = (d: (typeof SETTING_DEFS)[number]) =>
    v[d.key].trim() ? 'set' : d.needed.startsWith('push') ? 'needed to send directly' : d.needed === 'sales' ? 'needed to send bills' : 'needed to send receipts';
  const save = () => start(async () => {
    const r = await saveTallySettings(v); st.say(r.ok ? 'ok' : 'err', r.ok ? 'Saved.' : r.error ?? 'Failed'); router.refresh();
  });
  return (
    <Desk title="TALLY SETTINGS" onClose={() => router.push('/billing')} onLastEnter={save}>
      <div className="cs-small" style={{ left: 8, top: 6, width: 760 }}>
        These values are sent to Tally exactly as you type them. Nothing is filled in for you, so until a value is entered, anything that needs it cannot be sent to Tally.
      </div>
      {SETTING_DEFS.map((d, i) => {
        const y = 38 + i * 46;
        return (
          <div key={d.key}>
            <Lbl x={8} y={y + 4}>{d.label}</Lbl>
            <Inp x={170} y={y} w={430} aria-label={d.label} autoFocus={i === 0} value={v[d.key]} onChange={e => setV({ ...v, [d.key]: e.target.value })} />
            <Lbl x={608} y={y + 4}>{`[${badge(d)}]`}</Lbl>
            <div className="cs-small" style={{ left: 170, top: y + 25, width: 600 }}>{d.help}</div>
          </div>
        );
      })}
      <Lbl x={8} y={322}>{`Bills: ${miss('sales').length ? `cannot be sent yet (missing ${miss('sales').join(', ')})` : 'ready to send'}`}</Lbl>
      <Lbl x={8} y={338}>{`Receipts: ${miss('receipt').length ? `cannot be sent yet (missing ${miss('receipt').join(', ')})` : 'ready to send'}`}</Lbl>
      <Toolbar>
        <TBtn w={90} disabled={pending} onClick={save}>Save<br />Settings</TBtn>
        <TBtn w={80} aria-label="Close" onClick={() => router.push('/billing')}>Close</TBtn>
      </Toolbar>
      {st.bar}
    </Desk>
  );
}

export default function AdminClient(p: { initialTab?: 'Customers' | 'Branches' | 'Items' | 'Tally'; settings: TallySettings; customers: CustomerDTO[]; branches: BranchDTO[]; feeds: FeedDTO[] }) {
  const tab = p.initialTab ?? 'Customers';
  if (tab === 'Tally') return <TallySettingsForm initial={p.settings} />;
  if (tab === 'Branches')
    return <Master title="BRANCH MASTER" model="branch" rows={p.branches} customers={p.customers}
      blank={{ code: '', name: '', place: '', customerId: '', tallyLedger: '' }}
      cols={[{ key: 'code', label: 'Code' }, { key: 'name', label: 'Branch Name' }, { key: 'place', label: 'Place' },
        { key: 'customerId', label: 'Parent Customer', type: 'customer' }, { key: 'tallyLedger', label: 'Tally Ledger Name' }]} />;
  if (tab === 'Items')
    return <Master title="FEED ITEMS" model="feed" rows={p.feeds} customers={p.customers}
      blank={{ name: '', rate: 0, bagWeight: 50, tallyStockItem: '', sortOrder: p.feeds.length, productCode: '', unit: 'BAGS', gstRate: 0 }}
      cols={[{ key: 'name', label: 'Particulars' }, { key: 'rate', label: 'Default Rate', type: 'number' },
        { key: 'bagWeight', label: 'Bag Weight (kg)', type: 'number' }, { key: 'tallyStockItem', label: 'Tally Stock Item Name' },
        { key: 'productCode', label: 'Product Code' }, { key: 'unit', label: 'Unit' },
        { key: 'gstRate', label: 'GST %', type: 'number' }, { key: 'sortOrder', label: 'Order', type: 'number' }]} />;
  return <Master title="CUSTOMER MASTER" model="customer" rows={p.customers} customers={p.customers}
    blank={{ name: '', address: '', place: '', gstin: '', phone: '', tallyLedger: '', pin: '', state: '32-KERALA', country: 'India' }}
    cols={[{ key: 'name', label: 'Name' }, { key: 'address', label: 'Address' }, { key: 'place', label: 'Place' },
      { key: 'gstin', label: 'GSTIN' }, { key: 'phone', label: 'Phone' }, { key: 'tallyLedger', label: 'Tally Ledger Name' },
      { key: 'pin', label: 'PIN' }, { key: 'state', label: 'State (Tally POS)' }, { key: 'country', label: 'Country' }]} />;
}
