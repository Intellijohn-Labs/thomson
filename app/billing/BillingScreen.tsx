'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { num, r2, todayInput } from '../../lib/format';
import { rateOn, type RateRow } from '../../lib/rates';
import type { BillDTO, BranchDTO, CustomerDTO, FeedDTO } from '../../lib/types';
import * as creditApi from '../actions';
import * as cashApi from '../cash-actions';
import dynamic from 'next/dynamic';
const PrintModal = dynamic(() => import('./PrintModal')); // loaded only when a print preview opens
import { statusClass, statusLabel } from '../../lib/tallyStatus';
import type { PrintBill } from '../../lib/dotmatrix';
import { Btn, Card, Page, Toast, dmy, parseDmy, useStatus } from '../ui/kit';

type BranchRow = { key: number; branchId: number | null; query: string; qty: string };
type FeedRow = { feedItemId: number; name: string; qty: string; rate: string };

const BRANCH_ROWS = 4; // the window always shows 4 branch rows (more scroll)
let keySeq = 1;
const blankBranch = (): BranchRow => ({ key: keySeq++, branchId: null, query: '', qty: '' });
const blankRows = () => Array.from({ length: BRANCH_ROWS }, blankBranch);
const n = (s: string) => parseFloat(s) || 0;
const amt = (x: number) => x.toFixed(2); // no thousands separators, e.g. 186480.00
const showNum = (x: number) => (x ? String(x) : '');
const focusNav = (id: string) => {
  const el = document.querySelector<HTMLInputElement>(`[data-nav="${id}"]`);
  el?.focus(); el?.select?.();
};

export default function BillingScreen(props: {
  customers: CustomerDTO[]; branches: BranchDTO[]; feeds: FeedDTO[]; nextBillNo: number; initialBill?: BillDTO | null;
  rates?: RateRow[]; cash?: boolean; // Cash Sales: same screen, own tables and bill numbers, never sent to Tally
}) {
  const { customers, branches, feeds } = props;
  const A = props.cash ? cashApi : creditApi;
  const st = useStatus(); // Yes (Y) / No (N) questions in the black status bar
  const ask = st.ask;
  const rateTable = props.rates ?? [];
  // new bills list only active items, with the rate in force on the bill date (an old bill keeps its own saved rate)
  const freshFeeds = useCallback(
    (d: string = todayInput()): FeedRow[] => feeds.filter(f => f.active !== false).map(f => ({ feedItemId: f.id, name: f.name, qty: '', rate: String(rateOn(f, props.rates ?? [], d)) })), [feeds, props.rates]);
  const autoDate = useRef(todayInput()); // the date the rates on screen were last filled for

  const [billId, setBillId] = useState<number | undefined>();
  const [billNo, setBillNo] = useState(props.nextBillNo);
  const [status, setStatus] = useState<string | null>(null);
  const [date, setDate] = useState(todayInput());
  const [dateText, setDateText] = useState('');
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [custQuery, setCustQuery] = useState('');
  const [custOpen, setCustOpen] = useState(false);
  const [custHi, setCustHi] = useState(0);
  const [rows, setRows] = useState<BranchRow[]>(blankRows);
  const [feedRows, setFeedRows] = useState<FeedRow[]>(freshFeeds);
  const [remarks, setRemarks] = useState('');
  const [damQty, setDamQty] = useState(''); // 'Damaged Feed' row: stored and shown, never part of totals / stock / Tally
  const [damRate, setDamRate] = useState('');
  const [tcsRate, setTcsRate] = useState('0');
  const [tcsOverride, setTcsOverride] = useState<string | null>(null);
  const [tcsPct, setTcsPct] = useState<string | null>(null); // text while typing "1%" in the TCS box
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [hi, setHi] = useState(0);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const remarksRef = useRef<HTMLTextAreaElement>(null);
  const [printData, setPrintData] = useState<PrintBill | null>(null);

  // Move focus right after React has committed the new state (a timer can lose a race with fast typing).
  const [focusReq, setFocusReq] = useState<{ id: string } | null>(null);
  const focusAfter = (id: string) => setFocusReq({ id });
  useLayoutEffect(() => { if (focusReq) focusNav(focusReq.id); }, [focusReq]);

  useEffect(() => { setDateText(dmy(date)); }, [date]);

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

  /* ---------- branch lookup list ---------- */
  const lookup = useMemo(() => {
    const row = rows.find(r => r.key === activeRow);
    const q = (row && !row.branchId ? row.query : '').trim().toLowerCase();
    const match = (b: BranchDTO) => `${b.code} ${b.name} ${b.place}`.toLowerCase().includes(q);
    const own = customerId ? branches.filter(b => b.customerId === customerId) : [];
    if (own.length) {
      const hit = own.filter(match);
      if (hit.length || !q) return hit; // nothing of this customer's matches: search all branches instead
    }
    return branches.filter(match);
  }, [branches, rows, activeRow, customerId]);

  useEffect(() => { setHi(0); }, [activeRow, lookup.length]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[data-hi="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [hi, lookup, custHi]);

  /* ---------- customer search ---------- */
  const custMatches = useMemo(() => {
    const q = custQuery.trim().toLowerCase();
    return customers.filter(c => !q || `${c.name} ${c.place}`.toLowerCase().includes(q)).slice(0, 200);
  }, [customers, custQuery]);

  const pickCustomer = (c: CustomerDTO) => {
    setCustomerId(c.id); setCustQuery(c.name); setCustOpen(false);
    focusAfter('b-0-name');
  };

  /* ---------- load / new ---------- */
  // The neighbouring bills are fetched in the background after a bill is shown, so Previous / Next appear at once.
  // Short-lived and dropped on every save / delete / new bill, so it never shows out-of-date numbers.
  const nb = useRef<{ no: number; at: number; prev: BillDTO | null; next: BillDTO | null } | null>(null);
  const loadBill = useCallback((b: BillDTO) => {
    nb.current = null;
    const no = b.billNo;
    // only once the browser is idle (the bill is already on screen), never competing with what the user is doing
    const idle = (window as any).requestIdleCallback as undefined | ((f: () => void, o?: { timeout: number }) => void);
    const start = () => { A.getNeighbors(no).then(r => { nb.current = { no, at: Date.now(), ...r }; }).catch(() => {}); };
    if (idle) idle(start, { timeout: 3000 }); else setTimeout(start, 1000);
    setBillId(b.id); setBillNo(b.billNo); setStatus(b.tallyStatus); setDate(b.date);
    setCustomerId(b.customerId);
    setCustQuery(customers.find(c => c.id === b.customerId)?.name ?? '');
    const br: BranchRow[] = b.branches.map(x => {
      const m = branches.find(y => y.id === x.branchId);
      return { key: keySeq++, branchId: x.branchId, query: `${m?.code ?? x.code} - ${m?.name ?? x.name}`, qty: String(x.qty) };
    });
    while (br.length < BRANCH_ROWS) br.push(blankBranch());
    setRows(br);
    autoDate.current = b.date;
    setFeedRows(feeds.filter(f => f.active !== false || b.items.some(i => i.feedItemId === f.id)).map(f => {
      const it = b.items.find(i => i.feedItemId === f.id);
      return { feedItemId: f.id, name: f.name, qty: it ? String(it.qty) : '', rate: String(it ? it.rate : rateOn(f, props.rates ?? [], b.date)) };
    }));
    setDamQty(b.damagedQty ? String(b.damagedQty) : ''); setDamRate(b.damagedRate ? String(b.damagedRate) : '');
    setRemarks(b.remarks); setTcsRate(String(b.tcsRate)); setTcsOverride(String(b.tcs)); setTcsPct(null); setMsg(null);
  }, [customers, branches, feeds, A, props.rates]);

  const newBill = useCallback(async () => {
    nb.current = null;
    setBillNo(await A.getNextBillNo()); setBillId(undefined); setStatus(null); setDate(todayInput()); autoDate.current = todayInput();
    setCustomerId(null); setCustQuery(''); setRows(blankRows()); setFeedRows(freshFeeds());
    setDamQty(''); setDamRate(''); setRemarks(''); setTcsRate('0'); setTcsOverride(null); setTcsPct(null); setMsg(null);
    focusAfter('customer');
  }, [freshFeeds, A]);

  const go = async (kind: 'prev' | 'next') => {
    const c = nb.current;
    const b = billId && c && c.no === billNo && Date.now() - c.at < 30000
      ? (kind === 'prev' ? c.prev : c.next) // already fetched in the background
      : await A.getNavBill(kind, billId ? billNo : undefined);
    if (!b) {
      if (kind === 'next') return newBill();
      return setMsg({ type: 'err', text: 'There is no earlier bill.' });
    }
    loadBill(b);
  };

  // New bill, date changed: items whose rate was still the automatic one switch to the rate in force on the new date (typed rates are kept)
  useEffect(() => {
    if (billId || date === autoDate.current) return;
    const old = autoDate.current; autoDate.current = date;
    setFeedRows(rs => rs.map(r => {
      const f = feeds.find(x => x.id === r.feedItemId);
      return f && r.rate === String(rateOn(f, rateTable, old)) ? { ...r, rate: String(rateOn(f, rateTable, date)) } : r;
    }));
  }, [date]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (props.initialBill) loadBill(props.initialBill); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /* ---------- save / delete / print ---------- */
  const save = useCallback(async (): Promise<number | null> => {
    if (!customerId) { setMsg({ type: 'err', text: 'Please select a customer.' }); focusNav('customer'); return null; }
    if (totalQty <= 0) { setMsg({ type: 'err', text: 'Please enter the number of bags for at least one item.' }); focusNav('f-0-qty'); return null; }
    if (!rows.some(r => r.branchId) && !(await ask('No branch entered. Save anyway?'))) return null; // asks, never blocks
    if (!matched && branchQty !== 0 &&
      !(await ask(`The branches add up to ${num(branchQty)} bags, but the items add up to ${num(totalQty)} bags. Save the bill anyway?`))) return null;
    if (status === 'Synced' && !(await ask('This bill was already sent to Tally. If you save a change, it will be marked "Changed after sending" and will not be sent again unless you choose to. Save the change?'))) return null;
    setBusy(true);
    nb.current = null;
    const res = await A.saveBill({
      id: billId, billNo, date, customerId, remarks, tcsRate: n(tcsRate), tcs, damagedQty: n(damQty), damagedRate: n(damRate),
      items: feedRows.map(f => ({ feedItemId: f.feedItemId, qty: n(f.qty), rate: n(f.rate) })),
      branches: rows.filter(r => r.branchId).map(r => ({ branchId: r.branchId!, qty: n(r.qty) })),
    });
    setBusy(false);
    if (!res.ok) { setMsg({ type: 'err', text: `The bill could not be saved. ${res.error}` }); return null; }
    loadBill(res.bill); // the saved bill comes back with the save (no second round trip)
    setMsg({ type: 'ok', text: 'Bill saved.' });
    return res.billNo;
  }, [customerId, totalQty, matched, branchQty, billId, billNo, date, remarks, tcsRate, tcs, feedRows, rows, loadBill, status, damQty, damRate, A, ask]);

  const openPrint = async () => {
    const no = await save();
    if (!no) return;
    const d = await A.getPrintBill(no);
    if (d) setPrintData(d);
  };

  const printPage = async (kind: 'a5' | 'dot', auto: boolean) => {
    const no = await save();
    const q = [auto && 'auto=1', props.cash && 'sale=cash'].filter(Boolean).join('&');
    if (no) window.open(`/print/${no}/${kind}${q ? '?' + q : ''}`, '_blank');
  };

  const remove = async () => {
    if (billId) {
      if (!(await ask(`Delete bill ${billNo}? This cannot be undone.`))) return;
      nb.current = null;
      const r = await A.deleteBill(billId);
      if (r && r.ok === false) return setMsg({ type: 'err', text: r.error ?? 'Could not delete.' });
      await newBill();
      return setMsg({ type: 'ok', text: 'Bill deleted.' });
    }
    if (await ask('Clear everything on this bill?')) newBill();
  };

  // tell the menu when there is an unsaved new bill, so F3/F4/menu clicks can ask before leaving
  const dirty = !billId && (customerId !== null || totalQty > 0 || branchQty > 0);
  useEffect(() => {
    document.body.dataset.billDirty = dirty ? '1' : '';
    return () => { delete document.body.dataset.billDirty; };
  }, [dirty]);

  // Tools > Print (other paper sizes) opens the Print window
  const openPrintRef = useRef(openPrint); openPrintRef.current = openPrint;
  useEffect(() => { // menu / F4 / F5 while this screen is already open -> blank bill
    const h = () => { newRef.current(); };
    window.addEventListener('thomson:new-bill', h);
    return () => window.removeEventListener('thomson:new-bill', h);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const h = () => { openPrintRef.current(); };
    window.addEventListener('thomson:print-window', h);
    return () => window.removeEventListener('thomson:print-window', h);
  }, []);

  // global shortcuts
  const printOpenRef = useRef(false); printOpenRef.current = printData !== null;
  const saveRef = useRef(save); saveRef.current = save;
  const newRef = useRef(newBill); newRef.current = newBill;
  const goRef = useRef(go); goRef.current = go;
  const printRef = useRef(printPage); printRef.current = printPage;
  const busyRef = useRef(busy); busyRef.current = busy;
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (printOpenRef.current) { // print window open: Ctrl+S / F2 / F3 / F4 do nothing (and no browser default)
        if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') || /^F\d+$/.test(e.key)) e.preventDefault();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current(); }
      else if (!e.ctrlKey && !e.metaKey && !e.altKey && ['p', 'v', 'b', 'n'].includes(e.key.toLowerCase())
        && !(e.target as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable="true"]') && !busyRef.current) {
        // P = print (dot matrix), V = show bill (A5 view), B / N = back / next, when the cursor is not in a text box
        e.preventDefault();
        const k = e.key.toLowerCase();
        if (k === 'p') printRef.current('dot', true); else if (k === 'v') printRef.current('a5', false);
        else goRef.current(k === 'b' ? 'prev' : 'next');
      }
      else if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') || (e.altKey && e.key.toLowerCase() === 'n')) { e.preventDefault(); newRef.current(); } // browsers keep Ctrl+N for a new window; Alt+N always works
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  /* ---------- branch rows ---------- */
  const updRow = (i: number, p: Partial<BranchRow>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));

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
      else if (lookup[hi]) pickBranch(i, lookup[hi]); // Enter on the highlighted branch selects it and moves to its quantity
      else if (row.query.trim() === '') focusNav('remarks'); // nothing to pick (no branches at all): move on
    } else if (e.key === 'Escape') (e.target as HTMLElement).blur();
  };

  const onBranchQtyKey = (e: React.KeyboardEvent, i: number) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (i + 1 < rows.length) focusNav(`b-${i + 1}-name`); else focusNav('remarks');
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`b-${i - 1}-qty`); }
    else if (e.key === 'ArrowDown' && i + 1 < rows.length) { e.preventDefault(); focusNav(`b-${i + 1}-qty`); }
  };

  // Items: Enter on quantity -> rate (skipped when quantity is empty) -> next item. After the last item -> TCS.
  const onFeedKey = (e: React.KeyboardEvent, i: number, col: 'qty' | 'rate') => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (col === 'qty' && n(i === feedRows.length ? damQty : feedRows[i].qty) > 0) focusNav(`f-${i}-rate`);
      else if (i + 1 <= feedRows.length) focusNav(`f-${i + 1}-qty`);
      else focusNav('tcs');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (i + 1 <= feedRows.length) focusNav(`f-${i + 1}-${col}`);
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`f-${i - 1}-${col}`); }
  };

  /* ---------- render ---------- */
  const feedAmt = (f: FeedRow) => n(f.qty) * n(f.rate);
  const showCust = custOpen && !customerId;
  const showBranch = activeRow !== null && !rows.find(r => r.key === activeRow)?.branchId;
  const tcsShown = tcsPct ?? (tcsOverride !== null ? (n(tcsOverride) ? tcsOverride : '') : (autoTcs ? String(autoTcs) : ''));
  const lab = 'mb-1 block text-sm font-medium text-slate-700';
  const th = 'border-b border-slate-200 bg-slate-50 px-2 py-2 text-[13px] font-semibold uppercase tracking-wide text-slate-500';
  const ddHead = 'sticky top-0 bg-slate-100 px-3 py-1.5 text-left text-xs font-semibold uppercase tracking-wide text-slate-600';

  // the branch list opens under the row being typed in (fixed position, so a scrolling branch area can't cut it off)
  const [dd, setDd] = useState<{ left: number; top: number; width: number } | null>(null);
  const activeIdx = rows.findIndex(r => r.key === activeRow);
  useLayoutEffect(() => {
    if (!showBranch || activeIdx < 0) { setDd(null); return; }
    const place = () => {
      const el = document.querySelector<HTMLElement>(`[data-nav="b-${activeIdx}-name"]`);
      if (!el) return;
      const r = el.getBoundingClientRect();
      const w = Math.min(Math.max(r.width, 380), window.innerWidth - 16);
      setDd({ left: Math.max(8, Math.min(r.left, window.innerWidth - w - 8)), top: r.bottom + 4, width: w });
    };
    place();
    window.addEventListener('scroll', place, true); window.addEventListener('resize', place);
    return () => { window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [showBranch, activeIdx]);

  const actions = (
    <>
      <Btn variant="primary" icon="save" data-nav="save" disabled={busy} title="Save (Ctrl+S)" aria-label="Save" onClick={() => save()}>Save <kbd className="!border-green-300 !bg-brand-dark !text-white">Ctrl+S</kbd></Btn>
      <Btn variant="danger" icon="trash" aria-label="Delete" title="Delete" onClick={remove}>Delete</Btn>
      <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <Btn icon="left" aria-label="Previous bill" title="Previous bill" onClick={() => go('prev')}>Previous</Btn>
      <Btn icon="right" aria-label="Next bill" title="Next bill" onClick={() => go('next')}>Next</Btn>
      <span className="mx-1 hidden h-6 w-px bg-slate-200 sm:block" />
      <Btn icon="printer" onClick={() => printPage('dot', true)}>Dot Matrix Print</Btn>
      <Btn icon="eye" onClick={() => printPage('a5', false)}>A5 View</Btn>
      <Btn icon="file" onClick={() => printPage('a5', true)}>A5 Print</Btn>
      <Btn icon="x" className="ml-auto" aria-label="Close" title="Close (start a new blank bill, Ctrl+N or Alt+N)" onClick={() => newBill()}>Close <kbd>Ctrl+N</kbd></Btn>
    </>
  );

  return (
    <>
      <Page title={props.cash ? 'Cash Sales' : 'Credit Sales'} actions={actions} status="PRESS 'P' TO PRINT BILL & 'V' TO SHOW BILL. PRESS 'B' / 'N' FOR BACK-NEXT."
        badge={!props.cash && billId && status ? <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusClass(status)}`}>{statusLabel(status)}</span> : null}>
        <div className="grid items-start gap-4 lg:grid-cols-2">
          {/* ------------ Left: bill details, branches, remarks ------------ */}
          <div className="space-y-4">
            <Card title="Bill details">
              <div className="grid grid-cols-2 gap-3">
                <div><span className={lab}>Bill No.</span>
                  <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 font-semibold tabular-nums">{billNo}</div></div>
                <label><span className={lab}>Date</span>
                  <input className="inp" aria-label="Date" value={dateText} onChange={e => { setDateText(e.target.value); const iso = parseDmy(e.target.value); if (iso) setDate(iso); }}
                    onBlur={() => setDateText(dmy(date))} onFocus={e => e.currentTarget.select()} placeholder="dd/mm/yyyy" /></label>
                <div className="relative col-span-2">
                  <label><span className={lab}>Customer</span>
                    <input data-nav="customer" autoFocus className="inp font-semibold" aria-label="Customer" autoComplete="off" placeholder="Type to search customers" value={custQuery}
                      onChange={e => { setCustQuery(e.target.value); setCustomerId(null); setCustOpen(true); setCustHi(0); }}
                      onFocus={e => { setCustOpen(true); e.currentTarget.select(); }}
                      onClick={() => setCustOpen(true)}
                      onBlur={() => setTimeout(() => setCustOpen(false), 120)}
                      onKeyDown={e => {
                        if (e.key === 'ArrowDown') { e.preventDefault(); setCustOpen(true); setCustHi(h => Math.min(h + 1, custMatches.length - 1)); }
                        else if (e.key === 'ArrowUp') { e.preventDefault(); setCustHi(h => Math.max(h - 1, 0)); }
                        else if (e.key === 'Enter') {
                          e.preventDefault();
                          if (customerId) focusNav('b-0-name');
                          else if (!custOpen) setCustOpen(true); // show the list first
                          else if (custMatches[custHi]) pickCustomer(custMatches[custHi]);
                        } else if (e.key === 'Escape') setCustOpen(false);
                      }} /></label>
                  {showCust && (
                    <div ref={listRef} className="absolute left-0 right-0 top-full z-30 mt-1 max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                      <table className="w-full text-sm">
                        <thead><tr><th className={ddHead}>Customer Name</th><th className={ddHead}>Place</th></tr></thead>
                        <tbody>{custMatches.map((c, i) => (
                          <tr key={c.id} data-hi={i === custHi} onMouseDown={e => { e.preventDefault(); pickCustomer(c); }}
                            className={`cursor-pointer ${i === custHi ? 'bg-brand text-white' : 'hover:bg-brand-50'}`}>
                            <td className="px-3 py-1.5">{c.name}</td><td className="px-3 py-1.5">{c.place}</td></tr>))}</tbody>
                      </table>
                      <div className="sticky bottom-0 border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">Press F3 For Master Creation</div>
                    </div>
                  )}
                </div>
                <div className="col-span-2"><span className={lab}>Address</span>
                  <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-slate-700">{customer?.address ?? ''}</div></div>
                <div><span className={lab}>Place</span>
                  <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-slate-700">{customer?.place ?? ''}</div></div>
                <div><span className={lab}>GSTIN</span>
                  <div className="flex h-9 items-center rounded-md border border-slate-200 bg-slate-50 px-2.5 text-slate-700">{customer?.gstin ?? ''}</div></div>
              </div>
            </Card>

            <Card title="Branches" aside={<span className="text-xs text-slate-500">Quantity per branch</span>}>
              <div className={rows.length > BRANCH_ROWS ? 'max-h-[190px] overflow-y-auto pr-1' : ''}>
                <div className="space-y-2">
                  {rows.map((r, i) => (
                    <div key={r.key} className="grid grid-cols-[1.5rem_1fr_7rem] items-center gap-2">
                      <span className="text-right text-xs text-slate-400">{i + 1}.</span>
                      <input data-nav={`b-${i}-name`} aria-label={`Branch ${i + 1}`} className="inp" autoComplete="off" placeholder="Branch code or name" value={r.query}
                        onChange={e => updRow(i, { query: e.target.value, branchId: null })}
                        onFocus={e => { setActiveRow(r.key); e.currentTarget.select(); }}
                        onBlur={() => setActiveRow(a => (a === r.key ? null : a))}
                        onKeyDown={e => onBranchKey(e, i)} />
                      <input data-nav={`b-${i}-qty`} aria-label={`Branch ${i + 1} quantity`} className="inp num font-semibold" inputMode="decimal" placeholder="Qty" value={r.qty} disabled={!r.branchId}
                        onChange={e => updRow(i, { qty: e.target.value.replace(/[^\d.]/g, '') })}
                        onFocus={e => e.currentTarget.select()} onKeyDown={e => onBranchQtyKey(e, i)} />
                    </div>
                  ))}
                </div>
              </div>
            </Card>

            <Card title="Remarks">
              <textarea data-nav="remarks" ref={remarksRef} aria-label="Remarks" rows={3} className="inp h-auto resize-none py-2" placeholder="Remarks (Enter = next, Shift+Enter = new line)" value={remarks}
                onChange={e => setRemarks(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); focusNav('f-0-qty'); } }} />
            </Card>
          </div>

          {/* ------------ Right: particulars and totals ------------ */}
          <div className="space-y-4">
            <Card title="Particulars" className="overflow-hidden" >
              <div className="-mx-4 -my-4 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr>
                    <th className={`${th} pl-3 text-left sm:pl-4`}>Particulars</th><th className={`${th} w-20 text-right sm:w-28`}><span className="sm:hidden">Qty</span><span className="hidden sm:inline">Quantity</span></th>
                    <th className={`${th} w-20 text-right sm:w-28`}>Rate</th><th className={`${th} w-24 pr-3 text-right sm:w-36 sm:pr-4`}>Amount</th>
                  </tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {feedRows.map((f, i) => (
                      <tr key={f.feedItemId}>
                        <td className="py-1.5 pl-3 pr-1 sm:whitespace-nowrap sm:pl-4 sm:pr-2">{f.name}</td>
                        <td className="px-1 py-1.5"><input data-nav={`f-${i}-qty`} aria-label={`${f.name} quantity`} className="inp num font-semibold" inputMode="decimal" value={f.qty}
                          onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, qty: e.target.value.replace(/[^\d.]/g, '') } : r))}
                          onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'qty')} /></td>
                        <td className="px-1 py-1.5"><input data-nav={`f-${i}-rate`} aria-label={`${f.name} rate`} className="inp num" inputMode="decimal" value={f.rate}
                          onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, rate: e.target.value.replace(/[^\d.]/g, '') } : r))}
                          onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'rate')} /></td>
                        <td className="whitespace-nowrap py-1.5 pl-1 pr-3 text-right text-base font-semibold tabular-nums sm:pl-2 sm:pr-4">{feedAmt(f) ? amt(feedAmt(f)) : ''}</td>
                      </tr>
                    ))}
                    <tr className="bg-amber-50/40">
                      <td className="py-1.5 pl-3 pr-1 sm:whitespace-nowrap sm:pl-4 sm:pr-2">Damaged Feed<div className="text-[10px] font-normal text-slate-400">not in total</div></td>
                      <td className="px-1 py-1.5"><input data-nav={`f-${feedRows.length}-qty`} aria-label="Damaged Feed quantity" className="inp num font-semibold" inputMode="decimal" value={damQty}
                        onChange={e => setDamQty(e.target.value.replace(/[^\d.]/g, ''))} onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, feedRows.length, 'qty')} /></td>
                      <td className="px-1 py-1.5"><input data-nav={`f-${feedRows.length}-rate`} aria-label="Damaged Feed rate" className="inp num" inputMode="decimal" value={damRate}
                        onChange={e => setDamRate(e.target.value.replace(/[^\d.]/g, ''))} onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, feedRows.length, 'rate')} /></td>
                      <td className="whitespace-nowrap py-1.5 pl-1 pr-3 text-right text-base font-semibold tabular-nums text-slate-500 sm:pl-2 sm:pr-4">{n(damQty) * n(damRate) ? amt(n(damQty) * n(damRate)) : ''}</td>
                    </tr>
                  </tbody>
                  <tfoot><tr className="border-t border-slate-200 bg-slate-50 text-base font-bold">
                    <td className="py-2 pl-3 sm:pl-4">Total</td>
                    <td className="px-2 py-2 text-right tabular-nums sm:px-3">{showNum(totalQty)}</td><td />
                    <td className="py-2 pl-1 pr-3 text-right tabular-nums sm:pl-2 sm:pr-4">{totalAmount ? amt(totalAmount) : ''}</td>
                  </tr></tfoot>
                </table>
              </div>
            </Card>

            <Card title="Summary">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <label className="w-full sm:w-40"><span className={lab}>TCS</span>
                  <input data-nav="tcs" className="inp num" aria-label="TCS (amount, or type 1% for a rate)" inputMode="decimal" value={tcsShown}
                    onChange={e => {
                      const v = e.target.value;
                      if (v.includes('%')) { setTcsPct(v); setTcsRate(v.replace(/[^\d.]/g, '')); setTcsOverride(null); }
                      else { setTcsPct(null); setTcsOverride(v.replace(/[^\d.]/g, '')); }
                    }}
                    onBlur={() => setTcsPct(null)} onFocus={e => e.currentTarget.select()}
                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focusNav('save'); } }} /></label>
                <div className="w-full rounded-lg sm:w-auto sm:min-w-[14rem] bg-brand-50 px-5 py-3 text-right ring-1 ring-brand/20">
                  <div className="text-xs font-semibold uppercase tracking-wide text-brand">Grand Total</div>
                  <div key={grandTotal} className="total-flash rounded text-3xl font-extrabold tabular-nums text-slate-900">{grandTotal ? amt(grandTotal) : '0.00'}</div>
                </div>
              </div>
            </Card>
          </div>
        </div>

        {showBranch && dd && (
          <div ref={listRef} style={{ position: 'fixed', left: dd.left, top: dd.top, width: dd.width }}
            className="z-[60] max-h-72 overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg">
            <table className="w-full text-sm">
              <thead><tr><th className={ddHead}>Branch Name</th><th className={ddHead}>Place</th><th className={ddHead}>Code</th></tr></thead>
              <tbody>{lookup.map((b, k) => (
                <tr key={b.id} data-hi={k === hi} onMouseDown={e => { e.preventDefault(); pickBranch(activeIdx, b); }}
                  className={`cursor-pointer ${k === hi ? 'bg-brand text-white' : 'hover:bg-brand-50'}`}>
                  <td className="px-3 py-1.5">{b.name}</td><td className="px-3 py-1.5">{b.place}</td><td className="px-3 py-1.5">{b.code}</td></tr>))}
                {!lookup.length && <tr><td colSpan={3} className="px-3 py-4 text-center text-slate-500">No branch found.</td></tr>}
              </tbody>
            </table>
            <div className="sticky bottom-0 border-t border-slate-100 bg-slate-50 px-3 py-1.5 text-xs text-slate-500">Enter = select · Tab = skip this row · Press F3 For Master Creation</div>
          </div>
        )}
        {st.bar}
        {msg && <Toast type={msg.type}>{msg.text}</Toast>}
      </Page>
      {printData && <PrintModal bill={printData} onClose={() => setPrintData(null)} />}
    </>
  );
}
