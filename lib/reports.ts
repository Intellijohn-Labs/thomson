import { db } from './db';
import { PRODUCTS, productOf, type Product } from './stock';

export type Col = { key: string; label: string; right?: boolean };
export type Cell = string | number;
export type Row = Record<string, Cell> & { _bold?: 1 };
export type ReportTable = { title: string; subtitle: string; columns: Col[]; rows: Row[] };
export type Params = { from?: string; to?: string; type?: string };

export type ReportDef = { slug: string; form: string; title: string; mode: 'bills' | 'dates'; kind?: 'credit' | 'cash'; type?: boolean };

const split = (g: string, gl: string, k: 'credit' | 'cash', n: number): ReportDef =>
  ({ slug: `splitup-${g}-${k}`, form: `FORM.${n}`, title: `${gl.toUpperCase()} ${k.toUpperCase()} SALES SPLITUP`, mode: 'bills', kind: k });
export const REPORTS: ReportDef[] = [
  { slug: 'credit-statement', form: 'FORM.8', title: 'SALES STATEMENT', mode: 'bills', kind: 'credit' },
  { slug: 'cash-statement', form: 'FORM.9', title: 'CASH SALES STATEMENT', mode: 'bills', kind: 'cash' },
  { slug: 'credit-billwise', form: 'FORM.10', title: 'BILL WISE STATEMENT', mode: 'bills', kind: 'credit' },
  { slug: 'cash-billwise', form: 'FORM.11', title: 'CASH BILL WISE STATEMENT', mode: 'bills', kind: 'cash' },
  { slug: 'customer-wise', form: 'FORM.12', title: 'CUSTOMER WISE REPORT', mode: 'dates', type: true },
  { slug: 'summary', form: 'FORM.13', title: 'SALES SUMMARY', mode: 'dates' },
  split('prestarter', 'Pre-starter', 'cash', 14), split('prestarter', 'Pre-starter', 'credit', 15),
  split('starter', 'Starter', 'cash', 16), split('starter', 'Starter', 'credit', 17),
  split('finisher', 'Finisher', 'cash', 18), split('finisher', 'Finisher', 'credit', 19),
];
export const reportDef = (slug: string) => REPORTS.find(r => r.slug === slug) ?? null;
const GROUP_OF: Record<string, Product> = { prestarter: 'Pre Starter', starter: 'Starter', finisher: 'Finisher' };

const dmy = (d: Date) => d.toISOString().slice(0, 10).split('-').reverse().join('/');
const iso = (s?: string) => (s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + 'T00:00:00.000Z') : undefined);
const num = (s?: string) => (s && /^\d+$/.test(s) ? Number(s) : undefined);
const m2 = (x: number) => x.toFixed(2);
const q = (x: number) => String(Math.round(x * 1000) / 1000);

type B = { billNo: number; date: Date; customer: { name: string; place: string }; items: { name: string; qty: number; rate: number; amount: number }[];
  totalQty: number; totalAmount: number; tcs: number; grandTotal: number };

async function loadBills(kind: 'credit' | 'cash', where: object): Promise<B[]> {
  const args: any = { where, orderBy: { billNo: 'asc' }, include: { customer: true, items: { orderBy: { id: 'asc' } } } };
  return (kind === 'cash' ? db.cashBill.findMany(args) : db.bill.findMany(args)) as any;
}
const billWhere = (p: Params) => {
  const gte = num(p.from), lte = num(p.to);
  return gte != null || lte != null ? { billNo: { ...(gte != null ? { gte } : {}), ...(lte != null ? { lte } : {}) } } : {};
};
const dateWhere = (p: Params) => {
  const gte = iso(p.from), to = iso(p.to);
  const lt = to ? new Date(to.getTime() + 86400000) : undefined; // up to the end of the 'to' day (bill dates may carry a time)
  return gte || lt ? { date: { ...(gte ? { gte } : {}), ...(lt ? { lt } : {}) } } : {};
};
const rangeText = (p: Params, mode: 'bills' | 'dates') =>
  mode === 'bills' ? `Bill no. ${p.from || 'first'} to ${p.to || 'last'}` : `Date ${p.from ? dmy(iso(p.from)!) : 'first'} to ${p.to ? dmy(iso(p.to)!) : 'last'}`;

export async function buildReport(slug: string, p: Params): Promise<ReportTable | null> {
  const def = reportDef(slug); if (!def) return null;
  const head = (t: string) => ({ title: `${def.form} ${t}`, subtitle: rangeText(p, def.mode) });

  if (slug.endsWith('-statement')) {
    const bills = await loadBills(def.kind!, billWhere(p));
    const grp = (b: B, g: Product) => b.items.filter(i => productOf(i.name) === g).reduce((s, i) => s + i.qty, 0);
    const rows: Row[] = bills.map(b => ({ billNo: b.billNo, date: dmy(b.date), customer: b.customer.name, pre: q(grp(b, 'Pre Starter')), st: q(grp(b, 'Starter')), fin: q(grp(b, 'Finisher')), bags: q(b.totalQty), amount: m2(b.grandTotal) }));
    const sum = (f: (b: B) => number) => bills.reduce((s, b) => s + f(b), 0);
    rows.push({ _bold: 1, billNo: '', date: '', customer: `TOTAL (${bills.length} bills)`, pre: q(sum(b => grp(b, 'Pre Starter'))), st: q(sum(b => grp(b, 'Starter'))), fin: q(sum(b => grp(b, 'Finisher'))), bags: q(sum(b => b.totalQty)), amount: m2(sum(b => b.grandTotal)) });
    return { ...head(def.title), columns: [{ key: 'billNo', label: 'Bill No.' }, { key: 'date', label: 'Date' }, { key: 'customer', label: 'Customer' }, { key: 'pre', label: 'Pre Starter', right: true }, { key: 'st', label: 'Starter', right: true }, { key: 'fin', label: 'Finisher', right: true }, { key: 'bags', label: 'Bags', right: true }, { key: 'amount', label: 'Amount', right: true }], rows };
  }

  if (slug.endsWith('-billwise')) {
    const bills = await loadBills(def.kind!, billWhere(p));
    const rows: Row[] = [];
    for (const b of bills) {
      rows.push({ _bold: 1, billNo: b.billNo, date: dmy(b.date), name: `${b.customer.name}${b.customer.place ? ', ' + b.customer.place : ''}`, qty: '', rate: '', amount: '' });
      for (const i of b.items.filter(x => x.qty > 0)) rows.push({ billNo: '', date: '', name: i.name, qty: q(i.qty), rate: m2(i.rate), amount: m2(i.amount) });
      if (b.tcs > 0) rows.push({ billNo: '', date: '', name: 'TCS', qty: '', rate: '', amount: m2(b.tcs) });
      rows.push({ _bold: 1, billNo: '', date: '', name: 'Bill total', qty: q(b.totalQty), rate: '', amount: m2(b.grandTotal) });
    }
    const T = bills.reduce((s, b) => ({ q: s.q + b.totalQty, a: s.a + b.grandTotal }), { q: 0, a: 0 });
    rows.push({ _bold: 1, billNo: '', date: '', name: `GRAND TOTAL (${bills.length} bills)`, qty: q(T.q), rate: '', amount: m2(T.a) });
    return { ...head(def.title), columns: [{ key: 'billNo', label: 'Bill No.' }, { key: 'date', label: 'Date' }, { key: 'name', label: 'Customer / Particulars' }, { key: 'qty', label: 'Qty', right: true }, { key: 'rate', label: 'Rate', right: true }, { key: 'amount', label: 'Amount', right: true }], rows };
  }

  if (slug.startsWith('splitup-')) {
    const group = GROUP_OF[slug.split('-')[1]];
    const bills = await loadBills(def.kind!, billWhere(p));
    const rows: Row[] = []; let tq = 0, ta = 0;
    for (const b of bills) for (const i of b.items.filter(x => x.qty > 0 && productOf(x.name) === group)) {
      rows.push({ billNo: b.billNo, date: dmy(b.date), customer: b.customer.name, item: i.name, qty: q(i.qty), rate: m2(i.rate), amount: m2(i.amount) }); tq += i.qty; ta += i.amount;
    }
    rows.push({ _bold: 1, billNo: '', date: '', customer: 'TOTAL', item: '', qty: q(tq), rate: '', amount: m2(ta) });
    return { title: `${def.form} ${def.title}`, subtitle: rangeText(p, 'bills'), columns: [{ key: 'billNo', label: 'Bill No.' }, { key: 'date', label: 'Date' }, { key: 'customer', label: 'Customer' }, { key: 'item', label: 'Item' }, { key: 'qty', label: 'Qty', right: true }, { key: 'rate', label: 'Rate', right: true }, { key: 'amount', label: 'Amount', right: true }], rows };
  }

  if (slug === 'customer-wise') {
    const kind = p.type === 'cash' ? 'cash' : 'credit';
    const bills = await loadBills(kind, dateWhere(p));
    const by = new Map<string, B[]>();
    for (const b of bills) by.set(b.customer.name, [...(by.get(b.customer.name) ?? []), b]);
    const rows: Row[] = []; let tb = 0, tq = 0, ta = 0;
    for (const [name, list] of [...by].sort((a, b) => a[0].localeCompare(b[0]))) {
      const bq = list.reduce((s, b) => s + b.totalQty, 0), ba = list.reduce((s, b) => s + b.grandTotal, 0);
      rows.push({ _bold: 1, name: `${name}${list[0].customer.place ? ', ' + list[0].customer.place : ''}`, date: `${list.length} bill(s)`, bags: q(bq), amount: m2(ba) });
      for (const b of list) rows.push({ name: `   Bill ${b.billNo}`, date: dmy(b.date), bags: q(b.totalQty), amount: m2(b.grandTotal) });
      tb += list.length; tq += bq; ta += ba;
    }
    rows.push({ _bold: 1, name: `TOTAL (${by.size} customers)`, date: `${tb} bill(s)`, bags: q(tq), amount: m2(ta) });
    return { title: `${def.form} ${def.title} - ${kind.toUpperCase()}`, subtitle: rangeText(p, 'dates'), columns: [{ key: 'name', label: 'Customer / Bill' }, { key: 'date', label: 'Date' }, { key: 'bags', label: 'Bags', right: true }, { key: 'amount', label: 'Amount', right: true }], rows };
  }

  // summary: one line per day, credit and cash side by side
  const [cr, ca] = await Promise.all([loadBills('credit', dateWhere(p)), loadBills('cash', dateWhere(p))]);
  const days = new Map<string, { cb: number; cq: number; ca: number; kb: number; kq: number; ka: number }>();
  const add = (b: B, k: 'c' | 'k') => {
    const key = b.date.toISOString().slice(0, 10); const d = days.get(key) ?? { cb: 0, cq: 0, ca: 0, kb: 0, kq: 0, ka: 0 };
    if (k === 'c') { d.cb++; d.cq += b.totalQty; d.ca += b.grandTotal; } else { d.kb++; d.kq += b.totalQty; d.ka += b.grandTotal; }
    days.set(key, d);
  };
  cr.forEach(b => add(b, 'c')); ca.forEach(b => add(b, 'k'));
  const rows: Row[] = []; const T = { cb: 0, cq: 0, ca: 0, kb: 0, kq: 0, ka: 0 };
  for (const [k, d] of [...days].sort()) {
    rows.push({ date: dmy(new Date(k + 'T00:00:00Z')), cb: d.cb, cq: q(d.cq), ca: m2(d.ca), kb: d.kb, kq: q(d.kq), ka: m2(d.ka), total: m2(d.ca + d.ka) });
    (Object.keys(T) as (keyof typeof T)[]).forEach(x => { T[x] += d[x]; });
  }
  rows.push({ _bold: 1, date: 'TOTAL', cb: T.cb, cq: q(T.cq), ca: m2(T.ca), kb: T.kb, kq: q(T.kq), ka: m2(T.ka), total: m2(T.ca + T.ka) });
  return { ...head(def.title), columns: [{ key: 'date', label: 'Date' }, { key: 'cb', label: 'Credit bills', right: true }, { key: 'cq', label: 'Credit bags', right: true }, { key: 'ca', label: 'Credit amount', right: true }, { key: 'kb', label: 'Cash bills', right: true }, { key: 'kq', label: 'Cash bags', right: true }, { key: 'ka', label: 'Cash amount', right: true }, { key: 'total', label: 'Total amount', right: true }], rows };
}

export function toCsv(t: ReportTable): string {
  const esc = (v: Cell) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const lines = [[t.title], [t.subtitle], [], t.columns.map(c => c.label), ...t.rows.map(r => t.columns.map(c => r[c.key] ?? ''))];
  return '﻿' + lines.map(l => l.map(esc).join(',')).join('\r\n');
}

/** First and last bill number of a series (to prefill "BILL NO. FROM / UPTO"). */
export async function billRange(kind: 'credit' | 'cash'): Promise<{ min: number | null; max: number | null }> {
  const args = { _min: { billNo: true }, _max: { billNo: true } } as const;
  const a = kind === 'cash' ? await db.cashBill.aggregate(args) : await db.bill.aggregate(args);
  return { min: a._min.billNo, max: a._max.billNo };
}
