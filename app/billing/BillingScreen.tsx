'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { COMPANY } from '../../lib/company';
import { money, num, r2, todayInput } from '../../lib/format';
import type { BillDTO, BranchDTO, CustomerDTO, FeedDTO } from '../../lib/types';
import { deleteBill, getBillByNo, getPrintBill, navBill, saveBill } from '../actions';
import PrintModal from './PrintModal';
import { statusClass } from '../../lib/tallyStatus';
import type { PrintBill } from '../../lib/dotmatrix';

type BranchRow = { key: number; branchId: number | null; query: string; qty: string };
type FeedRow = { feedItemId: number; name: string; qty: string; rate: string };

const MIN_ROWS = 4;
let keySeq = 1;
const blankBranch = (): BranchRow => ({ key: keySeq++, branchId: null, query: '', qty: '' });
const blankBranches = () => Array.from({ length: MIN_ROWS }, blankBranch);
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
  const [rows, setRows] = useState<BranchRow[]>(blankBranches);
  const [feedRows, setFeedRows] = useState<FeedRow[]>(freshFeeds);
  const [remarks, setRemarks] = useState('');
  const [tcsRate, setTcsRate] = useState('0');
  const [tcsOverride, setTcsOverride] = useState<string | null>(null);
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [hi, setHi] = useState(0);
  const [lookupQ, setLookupQ] = useState('');
  const [lookupFocus, setLookupFocus] = useState(false);
  const [lastRow, setLastRow] = useState<number | null>(null);
  const [allBranches, setAllBranches] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const [printData, setPrintData] = useState<PrintBill | null>(null);

  // Move focus right after React has committed the new state (a timer can lose a race with fast typing).
  const [focusReq, setFocusReq] = useState<{ id: string } | null>(null);
  const focusAfter = (id: string) => setFocusReq({ id });
  useLayoutEffect(() => { if (focusReq) focusNav(focusReq.id); }, [focusReq]);

  const customer = customers.find(c => c.id === customerId) ?? null;

  /* ---------- derived totals ---------- */
  const totalQty = feedRows.reduce((s, f) => s + n(f.qty), 0);
  const totalAmount = r2(feedRows.reduce((s, f) => s + n(f.qty) * n(f.rate), 0));
  const branchQty = rows.reduce((s, r) => s + (r.branchId ? n(r.qty) : 0), 0);
  const autoTcs = r2((totalAmount * n(tcsRate)) / 100);
  const tcs = tcsOverride !== null ? r2(n(tcsOverride)) : autoTcs;
  const grandTotal = Math.round(totalAmount + tcs);
  const diff = r2(branchQty - totalQty);
  const matched = diff === 0 && totalQty > 0;

  /* ---------- branch lookup list ---------- */
  const lookup = useMemo(() => {
    const row = rows.find(r => r.key === activeRow);
    const q = (row && !row.branchId ? row.query : '').trim().toLowerCase();
    let list = branches;
    if (customerId && !allBranches) {
      const own = list.filter(b => b.customerId === customerId);
      if (own.length) list = own;
    }
    const q2 = lookupQ.trim().toLowerCase();
    for (const t of [q, q2]) if (t) list = list.filter(b => `${b.code} ${b.name} ${b.place}`.toLowerCase().includes(t));
    return list;
  }, [branches, rows, activeRow, customerId, allBranches, lookupQ]);

  useEffect(() => { setHi(0); }, [activeRow, lookup.length, lookupFocus]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[data-hi="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [hi, lookup]);

  /* ---------- customer combobox ---------- */
  const custMatches = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    return customers.filter(c => !q || `${c.name} ${c.place}`.toLowerCase().includes(q)).slice(0, 50);
  }, [customers, custQuery]);

  const pickCustomer = (c: CustomerDTO) => {
    setCustomerId(c.id); setCustQuery(c.name); setCustOpen(false);
    focusAfter('b-0-name');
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
    while (br.length < MIN_ROWS) br.push(blankBranch());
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
    setCustomerId(null); setCustQuery(''); setRows(blankBranches()); setFeedRows(freshFeeds());
    setRemarks(''); setTcsRate('0'); setTcsOverride(null); setMsg(null);
    focusAfter('customer');
  }, [freshFeeds]);

  const go = async (kind: 'first' | 'prev' | 'next' | 'last') => {
    const target = await navBill(kind, billId ? billNo : undefined);
    if (target == null) {
      if (kind === 'next' || kind === 'last') return newBill();
      return setMsg({ type: 'err', text: 'No saved bills.' });
    }
    const b = await getBillByNo(target);
    if (b) loadBill(b);
  };

  useEffect(() => { if (props.initialBill) loadBill(props.initialBill); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- save / delete / print ---------- */
  const save = useCallback(async (): Promise<number | null> => {
    if (!customerId) { setMsg({ type: 'err', text: 'Select a customer first.' }); focusNav('customer'); return null; }
    if (totalQty <= 0) { setMsg({ type: 'err', text: 'Enter feed quantities.' }); return null; }
    if (!matched && branchQty !== 0 &&
      !confirm(`Branch quantity (${num(branchQty)}) does not match feed quantity (${num(totalQty)}). Save anyway?`)) return null;
    if (status === 'Synced' && !confirm('This bill was already sent to Tally. Saving will mark it "Edited after sync" and it will not be pushed again unless you force it. Continue?')) return null;
    setBusy(true);
    const res = await saveBill({
      id: billId, billNo, date, customerId, remarks, tcsRate: n(tcsRate), tcs,
      items: feedRows.map(f => ({ feedItemId: f.feedItemId, qty: n(f.qty), rate: n(f.rate) })),
      branches: rows.filter(r => r.branchId).map(r => ({ branchId: r.branchId!, qty: n(r.qty) })),
    });
    setBusy(false);
    if (!res.ok) { setMsg({ type: 'err', text: res.error }); return null; }
    const b = await getBillByNo(res.billNo);
    if (b) loadBill(b);
    setMsg({ type: 'ok', text: `Bill ${res.billNo} saved.` });
    return res.billNo;
  }, [customerId, totalQty, matched, branchQty, billId, billNo, date, remarks, tcsRate, tcs, feedRows, rows, loadBill]);

  const openPrint = async () => {
    const no = await save();
    if (!no) return;
    const d = await getPrintBill(no);
    if (d) setPrintData(d);
  };

  const printPage = async (kind: 'a5' | 'dot', auto: boolean) => {
    const no = await save();
    if (no) window.open(`/print/${no}/${kind}${auto ? '?auto=1' : ''}`, '_blank');
  };

  const remove = async () => {
    if (billId) {
      if (!confirm(`Delete bill ${billNo}? This cannot be undone.`)) return;
      await deleteBill(billId);
      setMsg({ type: 'ok', text: `Bill ${billNo} deleted.` });
      return newBill();
    }
    if (confirm('Clear this bill?')) newBill();
  };

  // tell the top menu when there is an unsaved new bill, so F3/F4/menu links can ask before leaving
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
      if (printOpenRef.current) { // print modal open: Ctrl+S / F2 / F3 / F4 do nothing (and no browser default)
        if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') || ['F2', 'F3', 'F4'].includes(e.key)) e.preventDefault();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current(); }
      else if (e.key === 'F2') { e.preventDefault(); newRef.current(); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  /* ---------- row helpers ---------- */
  const updRow = (i: number, p: Partial<BranchRow>) =>
    setRows(rs => {
      const next = rs.map((r, j) => (j === i ? { ...r, ...p } : r));
      if (i === next.length - 1 && (p.branchId || p.query)) next.push(blankBranch());
      return next;
    });

  const pickBranch = (i: number, b: BranchDTO) => {
    setLookupQ('');
    updRow(i, { branchId: b.id, query: `${b.code} - ${b.name}` });
    focusAfter(`b-${i}-qty`);
  };

  const onBranchKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (lookup.length) setHi(h => Math.min(h + 1, lookup.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault(); setHi(h => Math.max(h - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const row = rows[i];
      if (row.branchId) focusNav(`b-${i}-qty`);
      else if (row.query.trim() === '') focusNav('remarks');
      else if (lookup[hi]) pickBranch(i, lookup[hi]);
    } else if (e.key === 'Escape') {
      (e.target as HTMLElement).blur();
    }
  };

  const onBranchQtyKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (i + 1 < rows.length) focusNav(`b-${i + 1}-name`); else focusNav('remarks');
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`b-${i - 1}-qty`); }
    else if (e.key === 'ArrowDown' && i + 1 < rows.length) { e.preventDefault(); focusNav(`b-${i + 1}-qty`); }
  };

  // Enter: qty -> rate (same row) -> next row's qty ... last rate -> TCS. Arrow keys move within a column.
  const onFeedKey = (e: React.KeyboardEvent, i: number, col: 'qty' | 'rate') => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (col === 'qty') focusNav(`f-${i}-rate`);
      else if (i + 1 < feedRows.length) focusNav(`f-${i + 1}-qty`);
      else focusNav('tcsrate');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (i + 1 < feedRows.length) focusNav(`f-${i + 1}-${col}`);
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`f-${i - 1}-${col}`); }
  };

  const removeRow = (i: number) =>
    setRows(rs => { const next = rs.filter((_, j) => j !== i); if (!next.length || next[next.length - 1].branchId) next.push(blankBranch()); return next; });

  const addRow = () => { setRows(rs => [...rs, blankBranch()]); focusAfter(`b-${rows.length}-name`); };

  /* ---------- render ---------- */
  const lab = 'w-[74px] shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-500';
  const ro = 'flex h-9 w-full items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-[15px] text-ink';
  const feedAmt = (f: FeedRow) => n(f.qty) * n(f.rate);
  const none = totalQty === 0 && branchQty === 0;
  const branchRowActive = activeRow !== null && !rows.find(r => r.key === activeRow)?.branchId;
  const showCustList = custOpen && !customerId && custMatches.length > 0;
  const showBranchList = branchRowActive;
  const act = 'btn whitespace-nowrap';

  return (
    <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-3">
      <div className="grid gap-4 lg:grid-cols-12">
        {/* LEFT */}
        <section className="card space-y-2.5 p-4 lg:col-span-6">
          <div className="flex items-center gap-3">
            <span className={lab}>Bill No</span>
            <div className="flex h-9 w-36 items-center justify-between rounded-md border border-slate-200 bg-slate-50 px-2.5 font-bold tabular-nums">
              <span>{billNo}</span>
              {billId ? <span className={`whitespace-nowrap rounded px-1.5 text-[10px] font-semibold ${statusClass(status ?? '')}`}>{status}</span>
                : <span className="rounded bg-slate-200 px-1.5 text-[10px] font-semibold text-slate-600">NEW</span>}
            </div>
            <span className="ml-auto text-xs font-semibold uppercase tracking-wide text-slate-500">Date</span>
            <input type="date" className="inp !w-40" value={date} onChange={e => setDate(e.target.value)} />
          </div>

          <div className="flex items-center gap-3">
            <label className={lab}>Customer</label>
            <input data-nav="customer" autoFocus className="inp font-semibold" placeholder="Type to search…" autoComplete="off" value={custQuery}
              onChange={e => { setCustQuery(e.target.value); setCustomerId(null); setCustOpen(true); setCustHi(0); }}
              onFocus={e => { setCustOpen(true); e.currentTarget.select(); }}
              onBlur={() => setTimeout(() => setCustOpen(false), 120)}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setCustOpen(true); setCustHi(h => Math.min(h + 1, custMatches.length - 1)); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); setCustHi(h => Math.max(h - 1, 0)); }
                else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (custOpen && custMatches[custHi] && !customerId) pickCustomer(custMatches[custHi]);
                  else focusNav('b-0-name');
                } else if (e.key === 'Escape') setCustOpen(false);
              }} />
          </div>
          <div className="flex items-center gap-3"><span className={lab}>Address</span><div className={ro}>{customer?.address || ''}</div></div>
          <div className="flex items-center gap-3">
            <span className={lab}>Place</span><div className={`${ro} min-w-0 flex-1`}>{customer?.place || ''}</div>
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">GSTIN</span>
            <div className={`${ro} !w-48 shrink-0 font-mono text-[13px]`}>{customer?.gstin || ''}</div>
          </div>

          <div className="pt-1">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Branches</span>
              <button className="text-xs font-medium text-brand hover:underline" tabIndex={-1} onClick={addRow}>+ Add row</button>
            </div>
            <div className="rounded-md border border-slate-200">
              <div className="grid grid-cols-[28px_1fr_96px_28px] border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <div className="px-2 py-1.5">#</div><div className="px-2 py-1.5">Branch Name</div><div className="px-2 py-1.5 text-right">Quantity</div><div />
              </div>
              {rows.map((r, i) => (
                <div key={r.key} className={`grid grid-cols-[28px_1fr_96px_28px] items-center gap-0 border-b border-slate-100 last:border-0 ${activeRow === r.key ? 'bg-brand-50' : ''}`}>
                  <div className="px-2 text-xs text-slate-400">{i + 1}</div>
                  <div className="p-0.5"><input data-nav={`b-${i}-name`} className="inp" placeholder="Code / name…" autoComplete="off" value={r.query}
                    onChange={e => updRow(i, { query: e.target.value, branchId: null })}
                    onFocus={e => { setActiveRow(r.key); setLastRow(r.key); e.currentTarget.select(); }}
                    onBlur={() => setActiveRow(a => (a === r.key ? null : a))}
                    onKeyDown={e => onBranchKey(e, i)} /></div>
                  <div className="p-0.5"><input data-nav={`b-${i}-qty`} className="inp num font-semibold" inputMode="decimal" value={r.qty} disabled={!r.branchId}
                    onChange={e => updRow(i, { qty: e.target.value.replace(/[^\d.]/g, '') })}
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => onBranchQtyKey(e, i)} /></div>
                  <div className="text-center">{(r.branchId || r.query) && (
                    <button tabIndex={-1} title="Remove row" onClick={() => removeRow(i)} className="px-1 text-lg leading-none text-slate-300 hover:text-red-600">×</button>)}</div>
                </div>
              ))}
            </div>
            <div className="mt-1.5 flex items-center justify-between text-sm">
              <span className="text-slate-500">Branch total <b className="tabular-nums text-ink">{num(branchQty)}</b></span>
              <span className={`rounded px-2 py-0.5 text-xs font-semibold ${none ? 'bg-slate-100 text-slate-500' : matched ? 'bg-brand-100 text-brand' : 'bg-amber-100 text-amber-800'}`}>
                {none ? 'Enter quantities' : matched ? `✓ Matched (${num(totalQty)} bags)` : `⚠ Mismatch: Branch ${num(branchQty)} vs Feed ${num(totalQty)}`}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <label className={`${lab} pt-2`}>Remarks</label>
            <textarea data-nav="remarks" rows={2} className="inp !h-auto resize-none py-1.5" value={remarks} onChange={e => setRemarks(e.target.value)}
              placeholder="Enter = next field · Shift+Enter = new line"
              onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); focusNav('f-0-qty'); } }} />
          </div>
        </section>

        {/* RIGHT (lookups open over this column) */}
        <section className="relative lg:col-span-6">
          <div className="card flex h-full flex-col p-4">
            <table className="w-full">
              <thead><tr>
                <th className="th">Particulars</th><th className="th w-24 text-right">Quantity</th>
                <th className="th w-28 text-right">Rate</th><th className="th w-36 text-right">Amount</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100">
                {feedRows.map((f, i) => (
                  <tr key={f.feedItemId}>
                    <td className="px-2 text-[15px] font-medium">{f.name}</td>
                    <td className="p-0.5"><input data-nav={`f-${i}-qty`} className="inp num font-semibold" inputMode="decimal" value={f.qty}
                      onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, qty: e.target.value.replace(/[^\d.]/g, '') } : r))}
                      onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'qty')} /></td>
                    <td className="p-0.5"><input data-nav={`f-${i}-rate`} className="inp num" inputMode="decimal" value={f.rate}
                      onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, rate: e.target.value.replace(/[^\d.]/g, '') } : r))}
                      onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'rate')} /></td>
                    <td className="px-2 num text-[15px]">{feedAmt(f) ? money(feedAmt(f)) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <dl className="mt-3 space-y-1.5 border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between"><dt className="font-semibold">Total</dt>
                <dd className="flex items-center gap-6 tabular-nums"><span>{num(totalQty)} bags</span><b className="w-36 text-right text-[17px]">{money(totalAmount)}</b></dd></div>
              <div className="flex items-center justify-between"><dt className="font-semibold">TCS</dt>
                <dd className="flex items-center gap-1.5">
                  <input data-nav="tcsrate" className="inp num !w-16" inputMode="decimal" title="TCS %" value={tcsRate}
                    onChange={e => { setTcsRate(e.target.value.replace(/[^\d.]/g, '')); setTcsOverride(null); }} onFocus={e => e.currentTarget.select()}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focusNav('tcs'); } }} />
                  <span className="text-xs text-slate-500">%</span>
                  <input data-nav="tcs" className="inp num !w-36" inputMode="decimal" value={tcsOverride ?? String(autoTcs)}
                    onChange={e => setTcsOverride(e.target.value.replace(/[^\d.]/g, ''))} onFocus={e => e.currentTarget.select()}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focusNav('save'); } }} />
                </dd></div>
              <div className="flex items-center justify-between border-t-2 border-brand pt-2">
                <dt className="text-lg font-bold text-brand">Grand Total</dt>
                <dd className="text-[32px] font-extrabold leading-none tabular-nums text-ink">{money(grandTotal)}</dd></div>
            </dl>
          </div>

          {showCustList && (
            <div ref={listRef} className="absolute inset-0 z-30 flex flex-col overflow-hidden rounded-md border-2 border-brand bg-white shadow-md">
              <div className="border-b border-slate-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-brand">Select Customer · ↑ ↓ Enter</div>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-[15px]">
                  <thead className="sticky top-0"><tr><th className="th">Name</th><th className="th">Place</th></tr></thead>
                  <tbody>{custMatches.map((c, i) => (
                    <tr key={c.id} data-hi={i === custHi} onMouseDown={e => { e.preventDefault(); pickCustomer(c); }}
                      className={`cursor-pointer ${i === custHi ? 'bg-brand text-white' : 'hover:bg-brand-50'}`}>
                      <td className="px-3 py-1.5 font-medium">{c.name}</td><td className="px-3 py-1.5">{c.place}</td></tr>))}</tbody>
                </table>
              </div>
            </div>
          )}
          {showBranchList && (
            <div ref={listRef} className="absolute inset-0 z-30 flex flex-col overflow-hidden rounded-md border-2 border-brand bg-white shadow-md">
              <div className="flex items-center justify-between border-b border-slate-200 bg-brand-50 px-3 py-1.5 text-xs font-semibold uppercase tracking-wide text-brand">
                <span>Select Branch · type to filter · ↑ ↓ Enter</span>
                <label className="flex cursor-pointer items-center gap-1.5 normal-case" onMouseDown={e => { e.preventDefault(); setAllBranches(v => !v); }}>
                  <input type="checkbox" readOnly checked={allBranches} tabIndex={-1} /> all units&apos; branches</label>
              </div>
              <div className="min-h-0 flex-1 overflow-auto">
                <table className="w-full text-[15px]">
                  <thead className="sticky top-0"><tr><th className="th">Branch Name</th><th className="th">Place</th><th className="th w-20">Code</th></tr></thead>
                  <tbody>
                    {lookup.map((b, k) => (
                      <tr key={b.id} data-hi={k === hi} onMouseDown={e => { e.preventDefault(); const idx = rows.findIndex(r => r.key === activeRow); if (idx >= 0) pickBranch(idx, b); }}
                        className={`cursor-pointer ${k === hi ? 'bg-brand text-white' : 'hover:bg-brand-50'}`}>
                        <td className="px-3 py-1.5 font-medium">{b.name}</td><td className="px-3 py-1.5">{b.place}</td><td className="px-3 py-1.5 font-mono text-sm">{b.code}</td></tr>))}
                    {!lookup.length && <tr><td colSpan={3} className="p-6 text-center text-slate-400">No branches match{!allBranches && ' (try “all units’ branches”)'}</td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Bottom action bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-300 bg-white">
        {msg && <div className={`absolute -top-9 right-4 rounded-md px-3 py-1.5 text-sm font-semibold ${msg.type === 'ok' ? 'bg-brand text-white' : 'bg-red-600 text-white'}`}>{msg.text}</div>}
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2 py-2.5 pl-14 pr-4">
          <button data-nav="save" disabled={busy} onClick={() => save()} className="btn btn-primary whitespace-nowrap !px-5">Save <kbd className="!border-green-300 !bg-brand-dark !text-white">Ctrl+S</kbd></button>
          <button className="btn btn-danger whitespace-nowrap" onClick={remove}>{billId ? 'Delete' : 'Clear'}</button>
          <span className="mx-1 h-6 border-l border-slate-300" />
          <button className={act} onClick={() => go('prev')}>◀ Previous</button>
          <button className={act} onClick={() => go('next')}>Next ▶</button>
          <span className="mx-1 h-6 border-l border-slate-300" />
          <button className={act} onClick={() => printPage('dot', true)}>Dot Matrix</button>
          <button className={act} onClick={() => printPage('a5', false)}>A5 View</button>
          <button className={act} onClick={() => printPage('a5', true)}>A5 Print</button>
          <button className={act} onClick={openPrint}>Print Setup</button>
          <button className={`${act} ml-auto`} onClick={() => newBill()}>New Bill <kbd>F2</kbd></button>
        </div>
      </div>
      {printData && <PrintModal bill={printData} onClose={() => setPrintData(null)} />}
    </main>
  );
}
