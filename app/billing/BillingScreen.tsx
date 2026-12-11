'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { money, num, r2, todayInput } from '../../lib/format';
import type { BillDTO, BranchDTO, CustomerDTO, FeedDTO } from '../../lib/types';
import { deleteBill, getBillByNo, getPrintBill, navBill, saveBill } from '../actions';
import PrintModal from './PrintModal';
import { statusClass, statusLabel } from '../../lib/tallyStatus';
import type { PrintBill } from '../../lib/dotmatrix';

type BranchRow = { key: number; branchId: number | null; query: string; qty: string };
type FeedRow = { feedItemId: number; name: string; qty: string; rate: string };

let keySeq = 1;
const blankBranch = (): BranchRow => ({ key: keySeq++, branchId: null, query: '', qty: '' });
const n = (s: string) => parseFloat(s) || 0;
const focusNav = (id: string) => {
  const el = document.querySelector<HTMLInputElement>(`[data-nav="${id}"]`);
  el?.focus(); el?.select?.();
};

export default function BillingScreen(props: {
  customers: CustomerDTO[]; branches: BranchDTO[]; feeds: FeedDTO[]; nextBillNo: number; initialBill?: BillDTO | null;
}) {
  const { customers, branches, feeds } = props;
  const freshFeeds = useCallback(
    (): FeedRow[] => feeds.map(f => ({ feedItemId: f.id, name: f.name, qty: '', rate: String(f.rate) })), [feeds]);

  const [billId, setBillId] = useState<number | undefined>();
  const [billNo, setBillNo] = useState(props.nextBillNo);
  const [status, setStatus] = useState<string | null>(null);
  const [date, setDate] = useState(todayInput());
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [custQuery, setCustQuery] = useState('');
  const [custOpen, setCustOpen] = useState(false);
  const [custHi, setCustHi] = useState(0);
  const [rows, setRows] = useState<BranchRow[]>(() => [blankBranch()]);
  const [feedRows, setFeedRows] = useState<FeedRow[]>(freshFeeds);
  const [remarks, setRemarks] = useState('');
  const [tcsRate, setTcsRate] = useState('0');
  const [tcsOverride, setTcsOverride] = useState<string | null>(null);
  const [remarksOpen, setRemarksOpen] = useState(false);
  const [tcsOpen, setTcsOpen] = useState(false);
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [hi, setHi] = useState(0);
  const [allBranches, setAllBranches] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const [printData, setPrintData] = useState<PrintBill | null>(null);

  // Move focus right after React has committed the new state (a timer can lose a race with fast typing).
  const [focusReq, setFocusReq] = useState<{ id: string } | null>(null);
  const focusAfter = (id: string) => setFocusReq({ id });
  useLayoutEffect(() => { if (focusReq) focusNav(focusReq.id); }, [focusReq]);

  // messages fade away by themselves
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 4500);
    return () => clearTimeout(t);
  }, [msg]);

  const customer = customers.find(c => c.id === customerId) ?? null;

  /* ---------- derived totals (unchanged calculations) ---------- */
  const totalQty = feedRows.reduce((s, f) => s + n(f.qty), 0);
  const totalAmount = r2(feedRows.reduce((s, f) => s + n(f.qty) * n(f.rate), 0));
  const branchQty = rows.reduce((s, r) => s + (r.branchId ? n(r.qty) : 0), 0);
  const autoTcs = r2((totalAmount * n(tcsRate)) / 100);
  const tcs = tcsOverride !== null ? r2(n(tcsOverride)) : autoTcs;
  const grandTotal = Math.round(totalAmount + tcs);
  const diff = r2(branchQty - totalQty);
  const matched = diff === 0 && totalQty > 0;

  // Remarks / TCS stay hidden until asked for, and show whenever they hold a value.
  const tcsVisible = tcsOpen || n(tcsRate) > 0 || (tcsOverride !== null && n(tcsOverride) > 0);
  const remarksVisible = remarksOpen || remarks.trim() !== '';
  // Where Enter goes after the branches: TCS, remarks (if shown), then Save.
  const afterBranches = () => focusNav(tcsVisible ? 'tcsrate' : remarksVisible ? 'remarks' : 'save');

  /* ---------- branch lookup list ---------- */
  const lookup = useMemo(() => {
    const row = rows.find(r => r.key === activeRow);
    const q = (row && !row.branchId ? row.query : '').trim().toLowerCase();
    let list = branches;
    if (customerId && !allBranches) {
      const own = list.filter(b => b.customerId === customerId);
      if (own.length) list = own;
    }
    if (q) list = list.filter(b => `${b.code} ${b.name} ${b.place}`.toLowerCase().includes(q));
    return list;
  }, [branches, rows, activeRow, customerId, allBranches]);

  useEffect(() => { setHi(0); }, [activeRow, lookup.length]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[data-hi="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [hi, lookup]);

  /* ---------- customer search ---------- */
  const custMatches = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    return customers.filter(c => !q || `${c.name} ${c.place}`.toLowerCase().includes(q)).slice(0, 50);
  }, [customers, custQuery]);

  const pickCustomer = (c: CustomerDTO) => {
    setCustomerId(c.id); setCustQuery(c.name); setCustOpen(false);
    focusAfter('f-0-qty');
  };

  /* ---------- load / new ---------- */
  const loadBill = useCallback((b: BillDTO) => {
    setBillId(b.id); setBillNo(b.billNo); setStatus(b.tallyStatus); setDate(b.date);
    setCustomerId(b.customerId);
    setCustQuery(customers.find(c => c.id === b.customerId)?.name ?? '');
    const br: BranchRow[] = b.branches.map(x => {
      const m = branches.find(y => y.id === x.branchId);
      return { key: keySeq++, branchId: x.branchId, query: `${m?.code ?? x.code} - ${m?.name ?? x.name}`, qty: String(x.qty) };
    });
    if (!br.length) br.push(blankBranch());
    setRows(br);
    setFeedRows(feeds.map(f => {
      const it = b.items.find(i => i.feedItemId === f.id);
      return { feedItemId: f.id, name: f.name, qty: it ? String(it.qty) : '', rate: String(it ? it.rate : f.rate) };
    }));
    setRemarks(b.remarks); setTcsRate(String(b.tcsRate)); setTcsOverride(String(b.tcs)); setMsg(null);
  }, [customers, branches, feeds]);

  const newBill = useCallback(async () => {
    const { getNextBillNo } = await import('../actions');
    setBillNo(await getNextBillNo()); setBillId(undefined); setStatus(null); setDate(todayInput());
    setCustomerId(null); setCustQuery(''); setRows([blankBranch()]); setFeedRows(freshFeeds());
    setRemarks(''); setTcsRate('0'); setTcsOverride(null); setRemarksOpen(false); setTcsOpen(false); setMsg(null);
    focusAfter('customer');
  }, [freshFeeds]);

  const go = async (kind: 'prev' | 'next') => {
    setMoreOpen(false);
    const target = await navBill(kind, billId ? billNo : undefined);
    if (target == null) {
      if (kind === 'next') return newBill();
      return setMsg({ type: 'err', text: 'There is no earlier bill.' });
    }
    const b = await getBillByNo(target);
    if (b) loadBill(b);
  };

  useEffect(() => { if (props.initialBill) loadBill(props.initialBill); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- save / delete / print ---------- */
  const save = useCallback(async (): Promise<number | null> => {
    if (!customerId) { setMsg({ type: 'err', text: 'Please select a customer.' }); focusNav('customer'); return null; }
    if (totalQty <= 0) { setMsg({ type: 'err', text: 'Please enter the number of bags for at least one item.' }); focusNav('f-0-qty'); return null; }
    if (!matched && branchQty !== 0 &&
      !confirm(`The branches add up to ${num(branchQty)} bags, but the items add up to ${num(totalQty)} bags.\n\nSave the bill anyway?`)) return null;
    if (status === 'Synced' && !confirm('This bill was already sent to Tally.\n\nIf you save a change, it will be marked "Changed after sending" and will not be sent again unless you choose to.\n\nSave the change?')) return null;
    setBusy(true);
    const res = await saveBill({
      id: billId, billNo, date, customerId, remarks, tcsRate: n(tcsRate), tcs,
      items: feedRows.map(f => ({ feedItemId: f.feedItemId, qty: n(f.qty), rate: n(f.rate) })),
      branches: rows.filter(r => r.branchId).map(r => ({ branchId: r.branchId!, qty: n(r.qty) })),
    });
    setBusy(false);
    if (!res.ok) { setMsg({ type: 'err', text: `The bill could not be saved. ${res.error}` }); return null; }
    const b = await getBillByNo(res.billNo);
    if (b) loadBill(b);
    setMsg({ type: 'ok', text: 'Bill saved.' });
    return res.billNo;
  }, [customerId, totalQty, matched, branchQty, billId, billNo, date, remarks, tcsRate, tcs, feedRows, rows, loadBill, status]);

  const openPrint = async () => {
    const no = await save();
    if (!no) return;
    const d = await getPrintBill(no);
    if (d) setPrintData(d);
  };

  const printPage = async (kind: 'a5' | 'dot', auto: boolean) => {
    setMoreOpen(false);
    const no = await save();
    if (no) window.open(`/print/${no}/${kind}${auto ? '?auto=1' : ''}`, '_blank');
  };

  const remove = async () => {
    setMoreOpen(false);
    if (billId) {
      if (!confirm(`Delete bill ${billNo}?\n\nThis cannot be undone.`)) return;
      await deleteBill(billId);
      await newBill();
      return setMsg({ type: 'ok', text: 'Bill deleted.' });
    }
    if (confirm('Clear everything on this bill?')) newBill();
  };

  // tell the tabs when there is an unsaved new bill, so F3/F4/tab clicks can ask before leaving
  const dirty = !billId && (customerId !== null || totalQty > 0 || branchQty > 0);
  useEffect(() => {
    document.body.dataset.billDirty = dirty ? '1' : '';
    return () => { delete document.body.dataset.billDirty; };
  }, [dirty]);

  // global shortcuts
  const printOpenRef = useRef(false); printOpenRef.current = printData !== null;
  const saveRef = useRef(save); saveRef.current = save;
  const newRef = useRef(newBill); newRef.current = newBill;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (printOpenRef.current) { // print window open: Ctrl+S / F2 / F3 / F4 do nothing (and no browser default)
        if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') || ['F2', 'F3', 'F4'].includes(e.key)) e.preventDefault();
        return;
      }
      if (e.key === 'Escape') setMoreOpen(false);
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current(); }
      else if (e.key === 'F2') { e.preventDefault(); newRef.current(); }
    };
    const down = (e: MouseEvent) => { if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false); };
    window.addEventListener('keydown', h); window.addEventListener('mousedown', down);
    return () => { window.removeEventListener('keydown', h); window.removeEventListener('mousedown', down); };
  }, []);

  /* ---------- branch rows ---------- */
  const updRow = (i: number, p: Partial<BranchRow>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const removeRow = (i: number) => setRows(rs => { const next = rs.filter((_, j) => j !== i); return next.length ? next : [blankBranch()]; });
  const addRow = () => { setRows(rs => [...rs, blankBranch()]); focusAfter(`b-${rows.length}-name`); };

  const pickBranch = (i: number, b: BranchDTO) => {
    updRow(i, { branchId: b.id, query: `${b.code} - ${b.name}` });
    focusAfter(`b-${i}-qty`);
  };

  const onBranchKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (lookup.length) setHi(h => Math.min(h + 1, lookup.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHi(h => Math.max(h - 1, 0)); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const row = rows[i];
      if (row.branchId) focusNav(`b-${i}-qty`);
      else if (row.query.trim() === '') { if (i > 0) removeRow(i); afterBranches(); } // empty branch row: done with branches
      else if (lookup[hi]) pickBranch(i, lookup[hi]);
    } else if (e.key === 'Escape') (e.target as HTMLElement).blur();
  };

  const onBranchQtyKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (i + 1 < rows.length) focusNav(`b-${i + 1}-name`);
      else { setRows(rs => [...rs, blankBranch()]); focusAfter(`b-${i + 1}-name`); } // a fresh row for the next branch
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`b-${i - 1}-qty`); }
    else if (e.key === 'ArrowDown' && i + 1 < rows.length) { e.preventDefault(); focusNav(`b-${i + 1}-qty`); }
  };

  // Items: Enter on bags -> rate (skipped when bags is empty) -> next item. After the last item -> Branches.
  const onFeedKey = (e: React.KeyboardEvent, i: number, col: 'qty' | 'rate') => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (col === 'qty' && n(feedRows[i].qty) > 0) focusNav(`f-${i}-rate`);
      else if (i + 1 < feedRows.length) focusNav(`f-${i + 1}-qty`);
      else focusNav('b-0-name');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (i + 1 < feedRows.length) focusNav(`f-${i + 1}-${col}`);
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`f-${i - 1}-${col}`); }
  };

  /* ---------- render ---------- */
  const feedAmt = (f: FeedRow) => n(f.qty) * n(f.rate);
  const head = 'mb-2.5 flex items-baseline gap-2 text-[17px] font-bold text-ink';
  const step = 'flex h-6 w-6 items-center justify-center rounded-full bg-brand text-sm font-bold text-white';
  const big = '!h-11 !text-base';
  const link = 'text-[15px] font-medium text-brand hover:underline';
  const showCustList = custOpen && !customerId && custMatches.length > 0;
  const mItem = 'block w-full px-4 py-2 text-left text-[15px] hover:bg-brand-50';

  return (
    <main className="mx-auto max-w-[1240px] px-4 pb-24 pt-3 text-base">
      {/* Bill number, date, More */}
      <div className="mb-3 flex items-center gap-3">
        <div className="text-xl font-bold">Bill No <span className="tabular-nums">{billNo}</span></div>
        {billId
          ? <span className={`whitespace-nowrap rounded px-2 py-0.5 text-sm font-semibold ${statusClass(status ?? '')}`}>{statusLabel(status ?? '')}</span>
          : <span className="rounded bg-slate-200 px-2 py-0.5 text-sm font-semibold text-slate-600">New</span>}
        <div ref={moreRef} className="relative">
          <button className="btn !h-9" onClick={() => setMoreOpen(o => !o)}>⋯ More</button>
          {moreOpen && (
            <div className="absolute left-0 top-10 z-50 w-56 rounded-md border border-slate-300 bg-white py-1 shadow-md">
              <button className={mItem} onClick={() => go('prev')}>◀ Previous bill</button>
              <button className={mItem} onClick={() => go('next')}>Next bill ▶</button>
              <button className={mItem} onClick={() => printPage('a5', false)}>View on screen (A5)</button>
              <button className={mItem} onClick={() => printPage('dot', true)}>Print on dot matrix</button>
              <button className={`${mItem} border-t border-slate-100 !text-red-700 hover:!bg-red-50`} onClick={remove}>{billId ? 'Delete this bill' : 'Clear this bill'}</button>
            </div>
          )}
        </div>
        <input type="date" aria-label="Date" className="inp !h-10 !w-44 !text-base ml-auto" value={date} onChange={e => setDate(e.target.value)} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-[1.15fr_1fr]">
      <div className="card space-y-5 p-5">
        {/* 1 Customer */}
        <section>
          <h2 className={head}><span className={step}>1</span>Customer</h2>
          <div className="relative">
            <input data-nav="customer" autoFocus className={`inp ${big} font-semibold`} placeholder="Type the customer name…" autoComplete="off" value={custQuery}
              onChange={e => { setCustQuery(e.target.value); setCustomerId(null); setCustOpen(true); setCustHi(0); }}
              onFocus={e => { setCustOpen(true); e.currentTarget.select(); }}
              onBlur={() => setTimeout(() => setCustOpen(false), 120)}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setCustOpen(true); setCustHi(h => Math.min(h + 1, custMatches.length - 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setCustHi(h => Math.max(h - 1, 0)); }
                else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (custOpen && custMatches[custHi] && !customerId) pickCustomer(custMatches[custHi]);
                  else focusNav('f-0-qty');
                } else if (e.key === 'Escape') setCustOpen(false);
              }} />
            {showCustList && (
              <div ref={listRef} className="absolute left-0 right-0 top-full z-40 mt-1 max-h-72 overflow-auto rounded-md border-2 border-brand bg-white shadow-md">
                <table className="w-full text-base">
                  <thead className="sticky top-0"><tr><th className="th">Name</th><th className="th">Place</th></tr></thead>
                  <tbody>{custMatches.map((c, i) => (
                    <tr key={c.id} data-hi={i === custHi} onMouseDown={e => { e.preventDefault(); pickCustomer(c); }}
                      className={`cursor-pointer ${i === custHi ? 'bg-brand text-white' : 'hover:bg-brand-50'}`}>
                      <td className="px-3 py-2 font-medium">{c.name}</td><td className="px-3 py-2">{c.place}</td></tr>))}</tbody>
                </table>
              </div>
            )}
          </div>
          {customer && (
            <div className="mt-2 text-[15px] leading-snug text-slate-600">
              <div>{[customer.address, customer.place].filter(Boolean).join(', ')}</div>
              {customer.gstin && <div>GSTIN: {customer.gstin}</div>}
            </div>
          )}
        </section>

        {/* 2 Items */}
        <section>
          <h2 className={head}><span className={step}>2</span>Items</h2>
          <table className="w-full">
            <thead><tr>
              <th className="th">Item</th><th className="th w-24 text-right">Bags</th>
              <th className="th w-28 text-right">Rate</th><th className="th w-32 text-right">Amount</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-100">
              {feedRows.map((f, i) => (
                <tr key={f.feedItemId}>
                  <td className="px-2 text-base font-medium">{f.name}</td>
                  <td className="p-1"><input data-nav={`f-${i}-qty`} aria-label={`${f.name} bags`} className="inp num !h-10 !text-base font-semibold" inputMode="decimal" value={f.qty}
                    onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, qty: e.target.value.replace(/[^\d.]/g, '') } : r))}
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'qty')} /></td>
                  <td className="p-1"><input data-nav={`f-${i}-rate`} aria-label={`${f.name} rate`} className="inp num !h-10 !text-base text-slate-600" inputMode="decimal" value={f.rate}
                    onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, rate: e.target.value.replace(/[^\d.]/g, '') } : r))}
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'rate')} /></td>
                  <td className="px-2 num text-base">{feedAmt(f) ? money(feedAmt(f)) : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

      </div>
      <div className="card space-y-5 p-5">
        {/* 3 Branches */}
        <section>
          <h2 className={head}><span className={step}>3</span>Branches <span className="text-sm font-normal text-slate-500">(who gets how many bags)</span></h2>
          <div className="space-y-2">
            {rows.map((r, i) => (
              <div key={r.key} className="relative flex items-center gap-2">
                <input data-nav={`b-${i}-name`} aria-label="Branch" className={`inp ${big} flex-1`} placeholder="Type the branch code or name…" autoComplete="off" value={r.query}
                  onChange={e => updRow(i, { query: e.target.value, branchId: null })}
                  onFocus={e => { setActiveRow(r.key); e.currentTarget.select(); }}
                  onBlur={() => setActiveRow(a => (a === r.key ? null : a))}
                  onKeyDown={e => onBranchKey(e, i)} />
                <input data-nav={`b-${i}-qty`} aria-label="Branch bags" className={`inp num ${big} !w-28 font-semibold`} inputMode="decimal" placeholder="Bags" value={r.qty} disabled={!r.branchId}
                  onChange={e => updRow(i, { qty: e.target.value.replace(/[^\d.]/g, '') })}
                  onFocus={e => e.currentTarget.select()} onKeyDown={e => onBranchQtyKey(e, i)} />
                <button tabIndex={-1} title="Remove this branch" aria-label="Remove this branch" onClick={() => removeRow(i)}
                  className={`h-9 w-8 text-2xl leading-none text-slate-300 hover:text-red-600 ${r.branchId || r.query || rows.length > 1 ? '' : 'invisible'}`}>×</button>
                {activeRow === r.key && !r.branchId && (
                  <div ref={listRef} className="absolute left-0 right-10 top-full z-40 mt-1 max-h-72 overflow-auto rounded-md border-2 border-brand bg-white shadow-md">
                    <div className="flex items-center justify-between border-b border-slate-200 bg-brand-50 px-3 py-1.5 text-sm text-brand">
                      <span>{customerId && !allBranches ? 'Branches of this customer' : 'All branches'}</span>
                      <button className="font-medium underline" onMouseDown={e => { e.preventDefault(); setAllBranches(v => !v); }}>
                        {allBranches ? 'Show only this customer’s' : 'Show all branches'}</button>
                    </div>
                    <table className="w-full text-base">
                      <thead className="sticky top-0"><tr><th className="th">Branch</th><th className="th">Place</th><th className="th w-20">Code</th></tr></thead>
                      <tbody>
                        {lookup.map((b, k) => (
                          <tr key={b.id} data-hi={k === hi} onMouseDown={e => { e.preventDefault(); pickBranch(i, b); }}
                            className={`cursor-pointer ${k === hi ? 'bg-brand text-white' : 'hover:bg-brand-50'}`}>
                            <td className="px-3 py-2 font-medium">{b.name}</td><td className="px-3 py-2">{b.place}</td><td className="px-3 py-2 font-mono text-sm">{b.code}</td></tr>))}
                        {!lookup.length && <tr><td colSpan={3} className="p-5 text-center text-slate-500">No branch found.{!allBranches && ' Try “Show all branches”.'}</td></tr>}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between">
            <button className={link} onClick={addRow}>+ Add branch</button>
            {(branchQty > 0 || totalQty > 0) && (matched
              ? <span className="text-[15px] font-semibold text-brand">✓ {num(branchQty)} bags — matches the items</span>
              : <span className="text-[15px] font-semibold text-amber-700">⚠ Branches {num(branchQty)} bags, items {num(totalQty)} bags — please check</span>)}
          </div>
        </section>

        {/* 4 Total */}
        <section>
          <h2 className={head}><span className={step}>4</span>Total</h2>
          <div className="flex items-end justify-between gap-6">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="text-base text-slate-600">{num(totalQty)} bags · <span className="font-semibold tabular-nums text-ink">{money(totalAmount)}</span></div>
              {tcsVisible && (
                <div className="flex items-center gap-2 text-base">
                  <span className="w-16 font-medium">TCS</span>
                  <input data-nav="tcsrate" aria-label="TCS percent" className="inp num !h-10 !w-20 !text-base" inputMode="decimal" value={tcsRate}
                    onChange={e => { setTcsRate(e.target.value.replace(/[^\d.]/g, '')); setTcsOverride(null); }} onFocus={e => e.currentTarget.select()}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focusNav('tcs'); } }} />
                  <span className="text-slate-500">%</span>
                  <input data-nav="tcs" aria-label="TCS amount" className="inp num !h-10 !w-36 !text-base" inputMode="decimal" value={tcsOverride ?? String(autoTcs)}
                    onChange={e => setTcsOverride(e.target.value.replace(/[^\d.]/g, ''))} onFocus={e => e.currentTarget.select()}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focusNav(remarksVisible ? 'remarks' : 'save'); } }} />
                </div>
              )}
              {remarksVisible && (
                <textarea data-nav="remarks" aria-label="Remarks" rows={2} className="inp !text-base resize-none py-2" value={remarks} onChange={e => setRemarks(e.target.value)}
                  placeholder="Remarks (Enter = done, Shift+Enter = new line)"
                  onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); focusNav('save'); } }} />
              )}
              {(!tcsVisible || !remarksVisible) && (
                <div className="flex gap-5">
                  {!tcsVisible && <button className={link} onClick={() => { setTcsOpen(true); focusAfter('tcsrate'); }}>+ Add TCS</button>}
                  {!remarksVisible && <button className={link} onClick={() => { setRemarksOpen(true); focusAfter('remarks'); }}>+ Add remarks</button>}
                </div>
              )}
            </div>
            <div className="text-right">
              <div className="text-base font-semibold text-brand">Grand Total</div>
              <div className="text-[36px] font-extrabold leading-none tabular-nums text-ink">{money(grandTotal)}</div>
            </div>
          </div>
        </section>
      </div>
      </div>

      {/* Bottom bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-300 bg-white">
        {msg && (
          <div className={`absolute -top-12 left-1/2 max-w-[90vw] -translate-x-1/2 rounded-md px-4 py-2 text-base font-semibold shadow-md ${msg.type === 'ok' ? 'bg-brand text-white' : 'bg-red-600 text-white'}`}>{msg.text}</div>
        )}
        <div className="mx-auto flex max-w-[1240px] items-center gap-3 py-3 pl-16 pr-4">
          <button data-nav="save" disabled={busy} onClick={() => save()} className="btn btn-primary !h-12 whitespace-nowrap !px-10 !text-lg font-bold">Save <kbd className="!border-green-300 !bg-brand-dark !text-white">Ctrl+S</kbd></button>
          <button className="btn !h-12 whitespace-nowrap !px-8 !text-lg" onClick={openPrint}>Print</button>
          <button className="btn !h-12 ml-auto whitespace-nowrap !px-6 !text-base" onClick={() => newBill()}>New Bill <kbd>F2</kbd></button>
        </div>
      </div>
      {printData && <PrintModal bill={printData} onClose={() => setPrintData(null)} />}
    </main>
  );
}
