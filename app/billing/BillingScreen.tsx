'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { COMPANY } from '../../lib/company';
import { money, num, r2, todayInput } from '../../lib/format';
import type { BillDTO, BranchDTO, CustomerDTO, FeedDTO } from '../../lib/types';
import { deleteBill, getBillByNo, getPrintBill, navBill, saveBill } from '../actions';
import PrintModal from './PrintModal';
import { statusClass } from '../../lib/tallyStatus';
import type { PrintBill } from '../../lib/dotmatrix';

type BranchRow = { key: number; branchId: number | null; query: string; qty: string };
type FeedRow = { feedItemId: number; name: string; qty: string; rate: string };

const MIN_ROWS = 3;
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
    setTimeout(() => focusNav('b-0-name'), 0);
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
    setTimeout(() => focusNav('customer'), 0);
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

  const remove = async () => {
    if (billId) {
      if (!confirm(`Delete bill ${billNo}? This cannot be undone.`)) return;
      await deleteBill(billId);
      setMsg({ type: 'ok', text: `Bill ${billNo} deleted.` });
      return newBill();
    }
    if (confirm('Clear this bill?')) newBill();
  };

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
    setTimeout(() => focusNav(`b-${i}-qty`), 0);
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
      else if (row.query.trim() === '') focusNav('f-0-qty');
      else if (lookup[hi]) pickBranch(i, lookup[hi]);
    } else if (e.key === 'Escape') {
      (e.target as HTMLElement).blur();
    }
  };

  const onBranchQtyKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (i + 1 < rows.length) focusNav(`b-${i + 1}-name`); else focusNav('f-0-qty');
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`b-${i - 1}-qty`); }
    else if (e.key === 'ArrowDown' && i + 1 < rows.length) { e.preventDefault(); focusNav(`b-${i + 1}-qty`); }
  };

  const onFeedKey = (e: React.KeyboardEvent, i: number, col: 'qty' | 'rate') => {
    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      if (i + 1 < feedRows.length) focusNav(`f-${i + 1}-${col}`);
      else if (e.key === 'Enter') focusNav('tcs');
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`f-${i - 1}-${col}`); }
  };

  const removeRow = (i: number) =>
    setRows(rs => { const next = rs.filter((_, j) => j !== i); if (!next.length || next[next.length - 1].branchId) next.push(blankBranch()); return next; });

  const addRow = () => { setRows(rs => [...rs, blankBranch()]); setTimeout(() => focusNav(`b-${rows.length}-name`), 0); };

  /* ---------- render ---------- */
  const lbl = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-500';
  const card = 'rounded-xl border border-slate-200 bg-white p-5 shadow-sm';
  const secBtn = 'whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50';
  const feedAmt = (f: FeedRow) => n(f.qty) * n(f.rate);
  const none = totalQty === 0 && branchQty === 0;

  return (
    <main className="mx-auto max-w-5xl space-y-5 p-4 pb-28">
      <div className="flex items-baseline justify-between">
        <h1 className="text-lg font-bold text-slate-900">{COMPANY.name}</h1>
        <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-700">{COMPANY.voucherType}</span>
      </div>

      {/* 1. Bill & customer */}
      <section className={card}>
        <h2 className="mb-4 text-sm font-bold text-slate-800">1 · Bill &amp; Customer</h2>
        <div className="grid gap-4 md:grid-cols-12">
          <div className="md:col-span-3">
            <span className={lbl}>Bill No</span>
            <div className="flex items-center gap-2">
              <span className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-base font-bold tabular-nums">{billNo}</span>
              {billId ? (
                <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ${statusClass(status ?? '')}`}>{status}</span>
              ) : <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">NEW</span>}
            </div>
          </div>
          <div className="md:col-span-3">
            <label className={lbl}>Date</label>
            <input type="date" className="inp !py-2" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div className="relative md:col-span-6">
            <label className={lbl}>Customer</label>
            <input data-nav="customer" autoFocus className="inp !py-2 font-semibold" placeholder="Search customer…"
              value={custQuery} autoComplete="off"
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
            {custOpen && custMatches.length > 0 && (
              <ul className="absolute left-0 right-0 top-full z-50 mt-1 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl ring-1 ring-black/5">
                {custMatches.map((c, i) => (
                  <li key={c.id} onMouseDown={e => { e.preventDefault(); pickCustomer(c); }}
                    className={`cursor-pointer px-3 py-2 ${i === custHi ? 'bg-emerald-600 text-white' : 'hover:bg-slate-100'}`}>
                    <span className="font-semibold">{c.name}</span>
                    <span className={`ml-3 text-xs ${i === custHi ? 'text-emerald-100' : 'text-slate-500'}`}>{c.place}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
        {customer && (
          <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 rounded-lg bg-slate-50 px-4 py-3 text-sm">
            {([['Address', customer.address], ['Place', customer.place], ['GSTIN', customer.gstin]] as const).map(([k, v]) => (
              <div key={k} className="flex items-baseline gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{k}</span>
                <span className={`font-medium text-slate-800 ${k === 'GSTIN' ? 'font-mono' : ''}`}>{v || '—'}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. Branch allocation */}
      <section className={card}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800">2 · Branch Allocation</h2>
          <button className="whitespace-nowrap rounded-lg border border-emerald-300 px-3 py-1.5 text-sm font-medium text-emerald-700 hover:bg-emerald-50" onClick={addRow}>+ Add Branch</button>
        </div>
        <table className="w-full">
          <thead><tr>
            <th className="th w-10">#</th><th className="th">Select Branch <span className="font-normal normal-case text-slate-400">(search by code or name)</span></th>
            <th className="th w-32 text-right">Bags</th><th className="th w-10" />
          </tr></thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r, i) => (
              <tr key={r.key}>
                <td className="px-2 text-center text-xs text-slate-400">{i + 1}</td>
                <td className="relative p-1.5">
                  <input data-nav={`b-${i}-name`} className="inp !py-2" placeholder="Type code or name…" autoComplete="off" value={r.query}
                    onChange={e => updRow(i, { query: e.target.value, branchId: null })}
                    onFocus={e => { setActiveRow(r.key); e.currentTarget.select(); }}
                    onBlur={() => setActiveRow(a => (a === r.key ? null : a))}
                    onKeyDown={e => onBranchKey(e, i)} />
                  {activeRow === r.key && !r.branchId && (
                    <div ref={listRef} className="absolute left-1.5 right-1.5 top-full z-50 mt-0.5 max-h-64 overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-xl ring-1 ring-black/5">
                      {lookup.map((b, k) => (
                        <div key={b.id} data-hi={k === hi}
                          onMouseDown={e => { e.preventDefault(); pickBranch(i, b); }}
                          className={`cursor-pointer px-3 py-1.5 text-sm ${k === hi ? 'bg-emerald-600 text-white' : 'hover:bg-emerald-50'}`}>
                          <span className="font-mono">{b.code}</span> - <b>{b.name}</b>
                          <span className={k === hi ? 'text-emerald-100' : 'text-slate-500'}> ({b.place})</span>
                        </div>
                      ))}
                      {!lookup.length && <div className="px-3 py-3 text-center text-sm text-slate-400">No branches match</div>}
                    </div>
                  )}
                </td>
                <td className="p-1.5">
                  <input data-nav={`b-${i}-qty`} className="inp num !py-2 font-semibold" inputMode="decimal" value={r.qty} disabled={!r.branchId}
                    onChange={e => updRow(i, { qty: e.target.value.replace(/[^\d.]/g, '') })}
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => onBranchQtyKey(e, i)} />
                </td>
                <td className="text-center">
                  {(r.branchId || r.query) && (
                    <button tabIndex={-1} title="Remove row" onClick={() => removeRow(i)}
                      className="rounded px-1.5 text-lg leading-none text-slate-300 hover:bg-red-50 hover:text-red-600">×</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {/* 3. Feed items & summary */}
      <section className={card}>
        <h2 className="mb-4 text-sm font-bold text-slate-800">3 · Feed Items &amp; Summary</h2>
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="w-full">
            <thead><tr><th className="th">Feed Item</th><th className="th w-32 text-right">Bags (Qty)</th><th className="th w-36 text-right">Rate</th><th className="th w-40 text-right">Amount</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {feedRows.map((f, i) => (
                <tr key={f.feedItemId} className={n(f.qty) > 0 ? 'bg-emerald-50/50' : ''}>
                  <td className="px-4 py-1 font-medium">{f.name}</td>
                  <td className="p-1.5"><input data-nav={`f-${i}-qty`} className="inp num !py-2 font-semibold" inputMode="decimal" value={f.qty}
                    onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, qty: e.target.value.replace(/[^\d.]/g, '') } : r))}
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'qty')} /></td>
                  <td className="p-1.5"><input data-nav={`f-${i}-rate`} className="inp num !py-2 text-slate-600" inputMode="decimal" value={f.rate}
                    onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, rate: e.target.value.replace(/[^\d.]/g, '') } : r))}
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'rate')} /></td>
                  <td className="px-4 num font-medium">{feedAmt(f) ? money(feedAmt(f)) : <span className="text-slate-300">—</span>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex justify-end">
          <dl className="w-full max-w-sm space-y-2.5 rounded-lg bg-slate-50 p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">Total Bags</dt>
              <dd className="flex items-center gap-2">
                <span className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  none ? 'bg-slate-200 text-slate-600' : matched ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                  {none ? 'Add quantities' : matched ? '✓ Matched' : `⚠ Branch ${num(branchQty)} ≠ Feed ${num(totalQty)}`}
                </span>
                <b className="tabular-nums">{num(totalQty)}</b>
              </dd>
            </div>
            <div className="flex justify-between"><dt className="text-slate-600">Subtotal</dt><dd className="font-semibold tabular-nums">₹ {money(totalAmount)}</dd></div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-slate-600">TCS</dt>
              <dd className="flex items-center gap-1.5">
                <input className="inp num !w-16 !py-1.5" inputMode="decimal" title="TCS %" value={tcsRate}
                  onChange={e => { setTcsRate(e.target.value.replace(/[^\d.]/g, '')); setTcsOverride(null); }} onFocus={e => e.currentTarget.select()} />
                <span className="text-xs text-slate-500">%</span>
                <input data-nav="tcs" className="inp num !w-28 !py-1.5" inputMode="decimal" value={tcsOverride ?? String(autoTcs)}
                  onChange={e => setTcsOverride(e.target.value.replace(/[^\d.]/g, ''))} onFocus={e => e.currentTarget.select()}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focusNav('remarks'); } }} />
              </dd>
            </div>
            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <dt className="text-base font-bold text-emerald-900">Grand Total</dt>
              <dd className="text-2xl font-extrabold tabular-nums text-emerald-900">₹ {money(grandTotal)}</dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Footer */}
      <div className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white shadow-[0_-4px_12px_rgba(0,0,0,.06)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 py-3 pl-16 pr-4">
          <button disabled={busy} onClick={() => save()}
            className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60">
            Save Bill <kbd className="!border-emerald-400 !bg-emerald-700 !text-emerald-50">Ctrl+S</kbd>
          </button>
          <input data-nav="remarks" className="inp min-w-[160px] flex-1" value={remarks} onChange={e => setRemarks(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save(); } }} placeholder="Remarks (optional) · Enter to save" />
          {msg && <span className={`whitespace-nowrap rounded-full px-3 py-1 text-xs font-semibold ${msg.type === 'ok' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>{msg.text}</span>}
          <div className="ml-auto flex items-center gap-2">
            <button className={secBtn} onClick={() => newBill()}>New Bill <kbd>F2</kbd></button>
            <button className={secBtn} onClick={openPrint}>Print / Preview</button>
            <button className="whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50" onClick={remove}>{billId ? 'Delete' : 'Clear'}</button>
          </div>
        </div>
      </div>
    {printData && <PrintModal bill={printData} onClose={() => setPrintData(null)} />}
    </main>
  );
}
