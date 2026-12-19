'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { r2, todayInput } from '../../lib/format';
import { PRODUCTS } from '../../lib/stock';
import { TS, statusClass, statusLabel, statusHelp } from '../../lib/tallyStatus';
import { addSupplier, deletePurchase, getNavPurchase, getPurchaseBySr, getStock, saveOpeningStock, savePurchase, type PurchaseDTO, type SupplierDTO } from '../purchase-actions';
import { Btn, Card, DateIn, Field, Page, TextIn, useStatus } from '../ui/kit';

const n = (s: string) => parseFloat(s) || 0;
const amt = (x: number) => x.toFixed(2);
type Row = { product: string; qty: string; rate: string };
const blankRows = (): Row[] => PRODUCTS.map(p => ({ product: p, qty: '', rate: '' }));

export default function PurchaseScreen(props: { suppliers: SupplierDTO[]; nextSrNo: number; stock: Record<string, number>; opening: Record<string, number> }) {
  const router = useRouter();
  const st = useStatus();
  const [suppliers, setSuppliers] = useState(props.suppliers);
  const [stock, setStock] = useState(props.stock);
  const [id, setId] = useState<number | undefined>();
  const [srNo, setSrNo] = useState(props.nextSrNo);
  const [invoiceNo, setInvoiceNo] = useState('');
  const [date, setDate] = useState(todayInput());
  const [supplierId, setSupplierId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [place, setPlace] = useState('');
  const [gstin, setGstin] = useState('');
  const [remarks, setRemarks] = useState('');
  const [invDate, setInvDate] = useState(todayInput()); // date on the supplier's invoice
  const [tallyStatus, setTallyStatus] = useState<string>(TS.pending);
  const [rows, setRows] = useState<Row[]>(blankRows);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const [newSup, setNewSup] = useState<{ name: string; place: string; gstin: string } | null>(null);
  const [open, setOpen] = useState<Record<string, string>>(() => Object.fromEntries(PRODUCTS.map(p => [p, String(props.opening[p] || '')])));

  const total = useMemo(() => ({ qty: rows.reduce((s, r) => s + n(r.qty), 0), amount: r2(rows.reduce((s, r) => s + n(r.qty) * n(r.rate), 0)) }), [rows]);
  const matches = useMemo(() => { const q = name.trim().toLowerCase(); return suppliers.filter(s => !q || `${s.name} ${s.place}`.toLowerCase().includes(q)).slice(0, 100); }, [suppliers, name]);

  const load = (p: PurchaseDTO) => {
    setId(p.id); setSrNo(p.srNo); setInvoiceNo(p.invoiceNo); setDate(p.date); setSupplierId(p.supplierId); setName(p.name); setPlace(p.place); setGstin(p.gstin); setRemarks(p.remarks); setInvDate(p.supplierInvoiceDate || p.date); setTallyStatus(p.tallyStatus);
    setRows(PRODUCTS.map(pr => { const it = p.items.find(i => i.product === pr); return { product: pr, qty: it ? String(it.qty) : '', rate: it ? String(it.rate) : '' }; }));
  };
  const blank = async () => {
    const { getNextSrNo } = await import('../purchase-actions');
    setId(undefined); setSrNo(await getNextSrNo()); setInvoiceNo(''); setDate(todayInput()); setSupplierId(null); setName(''); setPlace(''); setGstin(''); setRemarks(''); setInvDate(todayInput()); setTallyStatus(TS.pending); setRows(blankRows());
  };
  const refreshStock = async () => setStock(await getStock());

  const save = async () => {
    const res = await savePurchase({ id, invoiceNo, date, supplierInvoiceDate: invDate, tallyStatus, supplierId, name, place, gstin, remarks, items: rows.map(r => ({ product: r.product, qty: n(r.qty), rate: n(r.rate) })) });
    if (!res.ok) return st.say('err', res.error);
    const p = await getPurchaseBySr(res.srNo); if (p) load(p);
    await refreshStock(); st.say('ok', 'Purchase saved.');
  };
  const remove = async () => {
    if (id) {
      if (!(await st.ask(`Delete purchase ${srNo}?`))) return;
      const r = await deletePurchase(id); if (!r.ok) return st.say('err', r.error ?? 'Failed');
      await blank(); await refreshStock(); st.say('ok', 'Purchase deleted.');
    } else if (await st.ask('Clear everything on this purchase?')) await blank();
  };
  const go = async (kind: 'prev' | 'next') => {
    const p = await getNavPurchase(kind, id ? srNo : undefined);
    if (p) load(p); else if (kind === 'next') await blank(); else st.say('err', 'There is no earlier purchase.');
  };
  const pickSupplier = (s: SupplierDTO) => { setSupplierId(s.id); setName(s.name); setPlace(s.place); setGstin(s.gstin); setLookupOpen(false); };
  const saveSupplier = async () => {
    if (!newSup) return;
    const r = await addSupplier(newSup);
    if (!r.ok) return st.say('err', r.error);
    setSuppliers(x => [...x, r.supplier].sort((a, b) => a.name.localeCompare(b.name))); pickSupplier(r.supplier); setNewSup(null);
  };
  const saveOpen = async () => { const r = await saveOpeningStock(open); if (!r.ok) return st.say('err', r.error ?? 'Failed'); await refreshStock(); st.say('ok', 'Opening stock saved.'); };

  // F3 = add a supplier here (instead of opening Branch Master); B / N = back / next when the cursor is not in a text box
  const ref = useRef({ go, newSup, save }); ref.current = { go, newSup, save };
  useEffect(() => {
    document.body.dataset.f3Local = '1';
    const h = (e: KeyboardEvent) => {
      if (e.key === 'F3') { e.preventDefault(); if (!ref.current.newSup) setNewSup({ name, place: '', gstin: '' }); return; }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); if (!ref.current.newSup) ref.current.save(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || ref.current.newSup) return;
      if (!['b', 'n'].includes(e.key.toLowerCase()) || (e.target as HTMLElement).closest?.('input,textarea,select,[contenteditable="true"]')) return;
      e.preventDefault(); ref.current.go(e.key.toLowerCase() === 'b' ? 'prev' : 'next');
    };
    window.addEventListener('keydown', h);
    return () => { delete document.body.dataset.f3Local; window.removeEventListener('keydown', h); };
  }, [name]);
  useEffect(() => { document.body.dataset.billDirty = !id && (name.trim() !== '' || total.qty > 0) ? '1' : ''; return () => { delete document.body.dataset.billDirty; }; }, [id, name, total.qty]);

  const actions = (
    <>
      <Btn variant="primary" icon="save" aria-label="Save" onClick={save}>Save <kbd className="!border-green-300 !bg-brand-dark !text-white">Ctrl+S</kbd></Btn>
      <Btn variant="danger" icon="trash" aria-label="Delete" onClick={remove}>Delete</Btn>
      <Btn icon="left" aria-label="Previous purchase" onClick={() => go('prev')}>Previous</Btn>
      <Btn icon="right" aria-label="Next purchase" onClick={() => go('next')}>Next</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" onClick={() => blank()}>Close</Btn>
    </>
  );

  return (
    <Page title="PURCHASE" onLastEnter={() => save()} actions={actions} status="PRESS 'B / N' FOR BACK-NEXT">
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Purchase details">
          <div className="grid grid-cols-2 gap-3">
            <div><span className="mb-1 block text-sm font-medium text-slate-700">S.R. No.</span>
              <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 font-semibold tabular-nums">{srNo}</div></div>
            <Field label="Supplier Invoice No."><TextIn aria-label="Invoice No." value={invoiceNo} onChange={e => setInvoiceNo(e.target.value)} /></Field>
            <Field label="Supplier Invoice Date"><DateIn aria-label="Supplier Invoice Date" value={invDate} onChange={setInvDate} /></Field>
            <Field label="Date entered" className="col-span-2 sm:col-span-1"><DateIn aria-label="Date" value={date} onChange={setDate} /></Field>
            <div className="col-span-2 sm:col-span-1"><span className="mb-1 block text-sm font-medium text-slate-700">Tally</span>
              <div className="flex h-9 items-center"><span title={statusHelp(tallyStatus)} className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass(tallyStatus)}`}>{id ? statusLabel(tallyStatus) : 'Not saved yet'}</span></div></div>
            <div className="relative col-span-2">
              <Field label="Name">
                <TextIn aria-label="Name" placeholder="Type to search suppliers (F3 = new supplier)" value={name}
                  onChange={e => { setName(e.target.value); setSupplierId(null); setLookupOpen(true); setHi(0); }}
                  onFocus={() => setLookupOpen(true)} onBlur={() => setTimeout(() => setLookupOpen(false), 120)}
                  onKeyDown={e => {
                    if (e.key === 'ArrowDown') { e.preventDefault(); setHi(h => Math.min(h + 1, matches.length - 1)); }
                    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
                    else if (e.key === 'Enter' && lookupOpen && !supplierId && matches[hi]) { e.preventDefault(); pickSupplier(matches[hi]); }
                  }} />
              </Field>
              {lookupOpen && !supplierId && (
                <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                  <table className="lst w-full"><thead><tr><th>Supplier Name</th><th>Place</th></tr></thead>
                    <tbody>{matches.map((s, i) => <tr key={s.id} aria-selected={i === hi} onMouseDown={e => { e.preventDefault(); pickSupplier(s); }}><td className="px-3 py-1.5">{s.name}</td><td className="px-3 py-1.5">{s.place}</td></tr>)}
                      {!matches.length && <tr><td colSpan={2} className="px-3 py-3 text-center text-slate-500">No supplier found. Press F3 to add one.</td></tr>}</tbody></table>
                  <div className="border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">Press F3 For Master Creation</div>
                </div>
              )}
            </div>
            <Field label="Place"><TextIn aria-label="Place" value={place} onChange={e => setPlace(e.target.value)} /></Field>
            <Field label="GSTIN"><TextIn aria-label="GSTIN" value={gstin} onChange={e => setGstin(e.target.value)} /></Field>
            <Field label="Remarks" className="col-span-2"><textarea data-f="" aria-label="Remarks" rows={3} className="inp h-auto resize-none py-2" value={remarks} onChange={e => setRemarks(e.target.value)} /></Field>
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="Items" className="overflow-hidden">
            <div className="-m-4 overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-2 text-left">Particulars</th><th className="w-20 px-2 py-2 text-right sm:w-24">Stock</th><th className="w-20 px-1 py-2 text-right sm:w-28">Quantity</th><th className="w-20 px-1 py-2 text-right sm:w-28">Rate</th><th className="w-24 px-3 py-2 text-right sm:w-32">Amount</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r, i) => (
                    <tr key={r.product}>
                      <td className="px-3 py-1.5">{r.product}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-600" aria-label={`${r.product} stock`}>{stock[r.product] ?? 0}</td>
                      <td className="px-1 py-1.5"><TextIn num inputMode="decimal" aria-label={`${r.product} quantity`} value={r.qty} onChange={e => setRows(rs => rs.map((x, j) => j === i ? { ...x, qty: e.target.value.replace(/[^\d.]/g, '') } : x))} /></td>
                      <td className="px-1 py-1.5"><TextIn num inputMode="decimal" aria-label={`${r.product} rate`} value={r.rate} onChange={e => setRows(rs => rs.map((x, j) => j === i ? { ...x, rate: e.target.value.replace(/[^\d.]/g, '') } : x))} /></td>
                      <td className="px-3 py-1.5 text-right text-base font-semibold tabular-nums">{n(r.qty) * n(r.rate) ? amt(n(r.qty) * n(r.rate)) : ''}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="border-t border-slate-200 bg-slate-50 text-base font-bold text-red-600">
                  <td className="px-3 py-2">Total</td><td /><td className="px-2 py-2 text-right tabular-nums">{total.qty || ''}</td><td /><td className="px-3 py-2 text-right tabular-nums">{total.amount ? amt(total.amount) : ''}</td></tr></tfoot>
              </table>
            </div>
          </Card>
          <Card title="Opening stock (bags)" aside={<span className="text-xs text-slate-500">Stock = opening + purchases - sales</span>}>
            <div className="grid grid-cols-3 gap-3">
              {PRODUCTS.map(p => <Field key={p} label={p}><TextIn num inputMode="decimal" aria-label={`${p} opening stock`} value={open[p]} onChange={e => setOpen(o => ({ ...o, [p]: e.target.value.replace(/[^\d.]/g, '') }))} /></Field>)}
            </div>
            <div className="mt-3"><Btn icon="save" onClick={saveOpen}>Save opening stock</Btn></div>
          </Card>
        </div>
      </div>

      {newSup && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/40 p-4" role="dialog" aria-label="New supplier"
          onKeyDown={e => { if (e.key === 'Escape') setNewSup(null); else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); saveSupplier(); } }}>
          <div className="w-[95vw] max-w-sm overflow-hidden rounded-lg border border-slate-300 bg-white shadow-xl">
            <div className="bg-slate-800 px-4 py-2 text-sm font-semibold text-white">New supplier</div>
            <div className="space-y-3 p-4">
              <label className="block"><span className="mb-1 block text-sm font-medium text-slate-700">Name</span><input autoFocus className="inp" aria-label="Supplier name" value={newSup.name} onChange={e => setNewSup({ ...newSup, name: e.target.value })} /></label>
              <label className="block"><span className="mb-1 block text-sm font-medium text-slate-700">Place</span><input className="inp" aria-label="Supplier place" value={newSup.place} onChange={e => setNewSup({ ...newSup, place: e.target.value })} /></label>
              <label className="block"><span className="mb-1 block text-sm font-medium text-slate-700">GSTIN</span><input className="inp" aria-label="Supplier GSTIN" value={newSup.gstin} onChange={e => setNewSup({ ...newSup, gstin: e.target.value })} /></label>
              <div className="flex gap-2"><Btn variant="primary" icon="save" onClick={saveSupplier}>Save supplier</Btn><Btn icon="x" onClick={() => setNewSup(null)}>Cancel</Btn></div>
            </div>
          </div>
        </div>
      )}
      {st.bar}
    </Page>
  );
}
