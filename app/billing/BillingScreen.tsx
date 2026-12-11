'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { num, r2, todayInput } from '../../lib/format';
import type { BillDTO, BranchDTO, CustomerDTO, FeedDTO } from '../../lib/types';
import { deleteBill, getBillByNo, getPrintBill, navBill, saveBill } from '../actions';
import PrintModal from './PrintModal';
import { statusLabel } from '../../lib/tallyStatus';
import type { PrintBill } from '../../lib/dotmatrix';

type BranchRow = { key: number; branchId: number | null; query: string; qty: string };
type FeedRow = { feedItemId: number; name: string; qty: string; rate: string };

const BRANCH_ROWS = 4; // the window always shows 4 branch rows (more scroll)
let keySeq = 1;
const blankBranch = (): BranchRow => ({ key: keySeq++, branchId: null, query: '', qty: '' });
const blankRows = () => Array.from({ length: BRANCH_ROWS }, blankBranch);
const n = (s: string) => parseFloat(s) || 0;
const amt = (x: number) => x.toFixed(2); // no thousands separators, e.g. 186480.00
const showNum = (x: number) => (x ? String(x) : '');
const dmy = (iso: string) => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const parseDmy = (t: string) => {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim());
  if (!m) return null;
  const d = +m[1], mo = +m[2], y = +m[3];
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};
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
  const [dateText, setDateText] = useState('');
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [custQuery, setCustQuery] = useState('');
  const [custOpen, setCustOpen] = useState(false);
  const [custHi, setCustHi] = useState(0);
  const [rows, setRows] = useState<BranchRow[]>(blankRows);
  const [feedRows, setFeedRows] = useState<FeedRow[]>(freshFeeds);
  const [remarks, setRemarks] = useState('');
  const [tcsRate, setTcsRate] = useState('0');
  const [tcsOverride, setTcsOverride] = useState<string | null>(null);
  const [tcsPct, setTcsPct] = useState<string | null>(null); // text while typing "1%" in the TCS box
  const [activeRow, setActiveRow] = useState<number | null>(null);
  const [hi, setHi] = useState(0);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);
  const remarksRef = useRef<HTMLTextAreaElement>(null);
  const [printData, setPrintData] = useState<PrintBill | null>(null);

  // Move focus right after React has committed the new state (a timer can lose a race with fast typing).
  const [focusReq, setFocusReq] = useState<{ id: string } | null>(null);
  const focusAfter = (id: string) => setFocusReq({ id });
  useLayoutEffect(() => { if (focusReq) focusNav(focusReq.id); }, [focusReq]);

  useEffect(() => { setDateText(dmy(date)); }, [date]);

  // scale the 800x600 window up evenly on big screens
  useEffect(() => {
    const f = () => setScale(Math.max(1, Math.min(window.innerWidth / 1366, (window.innerHeight - 50) / 630)));
    f(); window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);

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
  const loadBill = useCallback((b: BillDTO) => {
    setBillId(b.id); setBillNo(b.billNo); setStatus(b.tallyStatus); setDate(b.date);
    setCustomerId(b.customerId);
    setCustQuery(customers.find(c => c.id === b.customerId)?.name ?? '');
    const br: BranchRow[] = b.branches.map(x => {
      const m = branches.find(y => y.id === x.branchId);
      return { key: keySeq++, branchId: x.branchId, query: `${m?.code ?? x.code} - ${m?.name ?? x.name}`, qty: String(x.qty) };
    });
    while (br.length < BRANCH_ROWS) br.push(blankBranch());
    setRows(br);
    setFeedRows(feeds.map(f => {
      const it = b.items.find(i => i.feedItemId === f.id);
      return { feedItemId: f.id, name: f.name, qty: it ? String(it.qty) : '', rate: String(it ? it.rate : f.rate) };
    }));
    setRemarks(b.remarks); setTcsRate(String(b.tcsRate)); setTcsOverride(String(b.tcs)); setTcsPct(null); setMsg(null);
  }, [customers, branches, feeds]);

  const newBill = useCallback(async () => {
    const { getNextBillNo } = await import('../actions');
    setBillNo(await getNextBillNo()); setBillId(undefined); setStatus(null); setDate(todayInput());
    setCustomerId(null); setCustQuery(''); setRows(blankRows()); setFeedRows(freshFeeds());
    setRemarks(''); setTcsRate('0'); setTcsOverride(null); setTcsPct(null); setMsg(null);
    focusAfter('customer');
  }, [freshFeeds]);

  const go = async (kind: 'prev' | 'next') => {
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
    const no = await save();
    if (no) window.open(`/print/${no}/${kind}${auto ? '?auto=1' : ''}`, '_blank');
  };

  const remove = async () => {
    if (billId) {
      if (!confirm(`Delete bill ${billNo}?\n\nThis cannot be undone.`)) return;
      await deleteBill(billId);
      await newBill();
      return setMsg({ type: 'ok', text: 'Bill deleted.' });
    }
    if (confirm('Clear everything on this bill?')) newBill();
  };

  // tell the menu when there is an unsaved new bill, so F3/F4/menu clicks can ask before leaving
  const dirty = !billId && (customerId !== null || totalQty > 0 || branchQty > 0);
  useEffect(() => {
    document.body.dataset.billDirty = dirty ? '1' : '';
    return () => { delete document.body.dataset.billDirty; };
  }, [dirty]);

  // Tools > Print (other paper sizes) opens the Print window
  const openPrintRef = useRef(openPrint); openPrintRef.current = openPrint;
  useEffect(() => {
    const h = () => { openPrintRef.current(); };
    window.addEventListener('thomson:print-window', h);
    return () => window.removeEventListener('thomson:print-window', h);
  }, []);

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
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current(); }
      else if (e.key === 'F2') { e.preventDefault(); newRef.current(); }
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
      else if (row.query.trim() === '') focusNav('remarks'); // empty branch row: done with branches
      else if (lookup[hi]) pickBranch(i, lookup[hi]);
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
      if (col === 'qty' && n(feedRows[i].qty) > 0) focusNav(`f-${i}-rate`);
      else if (i + 1 < feedRows.length) focusNav(`f-${i + 1}-qty`);
      else focusNav('tcs');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (i + 1 < feedRows.length) focusNav(`f-${i + 1}-${col}`);
    } else if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); focusNav(`f-${i - 1}-${col}`); }
  };

  /* ---------- render ---------- */
  const feedAmt = (f: FeedRow) => n(f.qty) * n(f.rate);
  const P = (left: number, top: number, width?: number, height?: number): React.CSSProperties => ({ left, top, width, height });
  const showCust = custOpen && !customerId;
  const showBranch = activeRow !== null && !rows.find(r => r.key === activeRow)?.branchId;
  const lookupOpen = showCust || showBranch;
  const tcsShown = tcsPct ?? (tcsOverride !== null ? (n(tcsOverride) ? tcsOverride : '') : (autoTcs ? String(autoTcs) : ''));

  return (
    <main className="cs-root" style={{ minHeight: 'calc(100vh - 50px)', paddingTop: 30 * scale }}>
      <div style={{ width: 800 * scale, height: 600 * scale, margin: '0 auto' }}>
        <div className="cs-desk" style={{ transform: `scale(${scale})` }}>
          <div className="cs-win">
            <div className="cs-bar">CREDIT SALES{billId && status ? <small>[{statusLabel(status)}]</small> : null}
              <div className="cs-x" style={{ right: 73, background: '#dbe9f6', color: '#345' }}>&#8211;</div>
              <div className="cs-x" style={{ right: 39, background: '#dbe9f6', color: '#345' }}>&#9633;</div>
              <div className="cs-x">&#10005;</div>
            </div>
            <div className="cs-body">
              <div className="cs-l" style={P(8, 12)}>Bill No.</div>
              <div className="cs-f" style={P(76, 8, 108, 22)}>{billNo}</div>
              <div className="cs-l" style={P(8, 37)}>Date</div>
              <input className="cs-f" aria-label="Date" style={P(76, 33, 108, 22)} value={dateText}
                onChange={e => { setDateText(e.target.value); const iso = parseDmy(e.target.value); if (iso) setDate(iso); }}
                onBlur={() => setDateText(dmy(date))} onFocus={e => e.currentTarget.select()} />

              <div className="cs-l" style={P(8, 69)}>Customer</div>
              <input data-nav="customer" autoFocus className="cs-f" aria-label="Customer" autoComplete="off" style={P(76, 65, 292, 22)} value={custQuery}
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
                }} />
              <div className="cs-l" style={P(8, 93)}>Address</div>
              <div className="cs-f" style={P(76, 89, 292, 22)}>{customer?.address ?? ''}</div>
              <div className="cs-l" style={P(8, 117)}>Place</div>
              <div className="cs-f" style={P(76, 113, 292, 22)}>{customer?.place ?? ''}</div>
              <div className="cs-l" style={P(8, 141)}>GSTIN</div>
              <div className="cs-f" style={P(76, 137, 292, 22)}>{customer?.gstin ?? ''}</div>

              <div className="cs-l" style={P(8, 162)}><u>Branches:</u></div>
              <div className="cs-l" style={P(318, 178)}><u>Quantity</u></div>
              <div className="cs-rows">
                {rows.map((r, i) => (
                  <div key={r.key}>
                    <div className="cs-l" style={P(10, 6 + 24 * i)}>{i + 1}.</div>
                    <input data-nav={`b-${i}-name`} aria-label={`Branch ${i + 1}`} className="cs-f" autoComplete="off" style={P(28, 2 + 24 * i, 222, 22)} value={r.query}
                      onChange={e => updRow(i, { query: e.target.value, branchId: null })}
                      onFocus={e => { setActiveRow(r.key); e.currentTarget.select(); }}
                      onBlur={() => setActiveRow(a => (a === r.key ? null : a))}
                      onKeyDown={e => onBranchKey(e, i)} />
                    <input data-nav={`b-${i}-qty`} aria-label={`Branch ${i + 1} quantity`} className="cs-f cs-n" inputMode="decimal" style={P(274, 2 + 24 * i, 96, 22)} value={r.qty} disabled={!r.branchId}
                      onChange={e => updRow(i, { qty: e.target.value.replace(/[^\d.]/g, '') })}
                      onFocus={e => e.currentTarget.select()} onKeyDown={e => onBranchQtyKey(e, i)} />
                  </div>
                ))}
              </div>

              <div className="cs-l" style={P(8, 306)}>Remarks</div>
              <textarea data-nav="remarks" ref={remarksRef} aria-label="Remarks" className="cs-f" style={P(76, 300, 292, 70)} value={remarks}
                onChange={e => setRemarks(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); focusNav('f-0-qty'); } }} />
              <button className="cs-sb" tabIndex={-1} aria-label="Remarks scroll up" style={{ left: 352, top: 302 }}
                onMouseDown={e => { e.preventDefault(); remarksRef.current?.scrollBy(0, -14); }}>&#9652;</button>
              <button className="cs-sb" tabIndex={-1} aria-label="Remarks scroll down" style={{ left: 352, top: 353 }}
                onMouseDown={e => { e.preventDefault(); remarksRef.current?.scrollBy(0, 14); }}>&#9662;</button>

              <div className="cs-l" style={P(394, 64)}>Particulars</div>
              <div className="cs-l" style={P(518, 64)}>Quantity</div>
              <div className="cs-l" style={P(610, 64)}>Rate</div>
              <div className="cs-l" style={P(690, 64)}>Amount</div>
              {feedRows.map((f, i) => (
                <div key={f.feedItemId}>
                  <div className="cs-l" style={P(394, 87 + 25 * i)}>{f.name}</div>
                  <input data-nav={`f-${i}-qty`} aria-label={`${f.name} quantity`} className="cs-f cs-n" inputMode="decimal" style={P(504, 84 + 25 * i, 76, 22)} value={f.qty}
                    onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, qty: e.target.value.replace(/[^\d.]/g, '') } : r))}
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'qty')} />
                  <input data-nav={`f-${i}-rate`} aria-label={`${f.name} rate`} className="cs-f cs-n" inputMode="decimal" style={P(586, 84 + 25 * i, 76, 22)} value={f.rate}
                    onChange={e => setFeedRows(rs => rs.map((r, j) => j === i ? { ...r, rate: e.target.value.replace(/[^\d.]/g, '') } : r))}
                    onFocus={e => e.currentTarget.select()} onKeyDown={e => onFeedKey(e, i, 'rate')} />
                  <div className="cs-f cs-n" style={P(668, 84 + 25 * i, 92, 22)}>{feedAmt(f) ? amt(feedAmt(f)) : ''}</div>
                </div>
              ))}
              <div className="cs-l" style={P(394, 238)}><b>Total</b></div>
              <div className="cs-f cs-n" style={P(504, 236, 76, 22)}>{showNum(totalQty)}</div>
              <div className="cs-f" style={P(586, 236, 76, 22)}></div>
              <div className="cs-f cs-n" style={P(668, 236, 92, 22)}>{totalAmount ? amt(totalAmount) : ''}</div>
              <div className="cs-l" style={P(394, 265)}>TCS</div>
              <input data-nav="tcs" aria-label="TCS (amount, or type 1% for a rate)" className="cs-f cs-n" inputMode="decimal" style={P(504, 262, 76, 22)} value={tcsShown}
                onChange={e => {
                  const v = e.target.value;
                  if (v.includes('%')) { setTcsPct(v); setTcsRate(v.replace(/[^\d.]/g, '')); setTcsOverride(null); }
                  else { setTcsPct(null); setTcsOverride(v.replace(/[^\d.]/g, '')); }
                }}
                onBlur={() => setTcsPct(null)}
                onFocus={e => e.currentTarget.select()}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); focusNav('save'); } }} />
              <div className="cs-l" style={P(590, 267)}><b>Grand Total</b></div>
              <div className="cs-f cs-n" style={P(668, 262, 92, 22)}>{grandTotal ? amt(grandTotal) : ''}</div>

              <div className="cs-tool">
                <button data-nav="save" disabled={busy} style={{ width: 52 }} title="Save (Ctrl+S)" aria-label="Save" onClick={() => save()}>&#128190;</button>
                <button style={{ width: 52 }} title="Delete" aria-label="Delete" onClick={remove}>&#8999;</button>
                <button style={{ width: 50 }} title="Previous bill" aria-label="Previous bill" onClick={() => go('prev')}>&#9664;</button>
                <button style={{ width: 50 }} title="Next bill" aria-label="Next bill" onClick={() => go('next')}>&#9654;</button>
                <button style={{ width: 52 }} onClick={() => printPage('dot', true)}>Dot<br /><u>M</u>atrix<br />Printer</button>
                <button style={{ width: 50 }} onClick={() => printPage('a5', false)}>A5 Bill<br />View</button>
                <button style={{ width: 50 }} onClick={() => printPage('a5', true)}>A5 Bill<br /><u>P</u>rint</button>
                <button style={{ width: 50 }} title="Close (new blank bill, F2)" aria-label="Close" onClick={() => newBill()}>&#9746;</button>
              </div>

              {showCust && (
                <div className="cs-look" ref={listRef}>
                  <table><thead><tr><th>Customer Name</th><th>Place</th></tr></thead>
                    <tbody>{custMatches.map((c, i) => (
                      <tr key={c.id} data-hi={i === custHi} className={i === custHi ? 'hi' : ''} onMouseDown={e => { e.preventDefault(); pickCustomer(c); }}>
                        <td>{c.name}</td><td>{c.place}</td></tr>))}</tbody></table>
                </div>
              )}
              {showBranch && !showCust && (
                <div className="cs-look" ref={listRef}>
                  <table><thead><tr><th>Branch Name</th><th>Place</th><th>Code</th></tr></thead>
                    <tbody>{lookup.map((b, k) => {
                      const i = rows.findIndex(r => r.key === activeRow);
                      return (
                        <tr key={b.id} data-hi={k === hi} className={k === hi ? 'hi' : ''} onMouseDown={e => { e.preventDefault(); pickBranch(i, b); }}>
                          <td>{b.name}</td><td>{b.place}</td><td>{b.code}</td></tr>);
                    })}</tbody></table>
                </div>
              )}
              {lookupOpen
                ? <div className="cs-status">Press F3 For Master Creation</div>
                : msg && <div className={`cs-status ${msg.type === 'err' ? 'err' : ''}`}>{msg.text}</div>}
            </div>
          </div>
        </div>
      </div>
      {printData && <PrintModal bill={printData} onClose={() => setPrintData(null)} />}
    </main>
  );
}
