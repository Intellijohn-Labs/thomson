'use server';
// Import customers, branches and item rates from a CSV / Excel table (already read in the browser). Works on the schema the app is connected to.
import { revalidatePath, revalidateTag } from 'next/cache';
import { db } from '../lib/db';
import { MASTERS_TAG } from '../lib/masters';
import { rateOn } from '../lib/rates';
import { saveRates } from './rates-actions';
import { assertDayOpen } from '../lib/closedDays';

export type ImportKind = 'customers' | 'branches' | 'rates';
export type RowResult = { line: number; status: 'new' | 'update' | 'skip' | 'error'; message: string; key: string };
type Raw = Record<string, string>;

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, '');
const pick = (r: Raw, ...names: string[]) => { for (const k of Object.keys(r)) if (names.includes(norm(k))) return String(r[k] ?? '').trim(); return ''; };
const todayIST = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
function parseDate(t: string): string | null {
  if (!t) return todayIST();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t); if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(t); if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return null;
}
const iso = (d: Date) => d.toISOString().slice(0, 10);

type Plan = { res: RowResult[]; apply: (updateExisting: boolean) => Promise<{ created: number; updated: number }> };

async function plan(kind: ImportKind, rows: Raw[]): Promise<Plan> {
  const res: RowResult[] = [];
  const add = (line: number, status: RowResult['status'], message: string, key: string) => res.push({ line, status, message, key });
  const seen = new Map<string, number>();
  const dup = (line: number, key: string) => { const f = seen.get(key); if (f) return f; seen.set(key, line); return 0; };

  if (kind === 'customers') {
    const existing = await db.customer.findMany({ select: { id: true, name: true, kind: true } });
    const ops: { id?: number; data: any }[] = [];
    rows.forEach((r, i) => {
      const line = i + 2, name = pick(r, 'name', 'customername', 'customer');
      if (!name) return add(line, 'error', 'Name is empty.', '');
      const k = pick(r, 'kind', 'type').toLowerCase() === 'cash' ? 'cash' : 'credit';
      const key = `${name.toLowerCase()}|${k}`;
      const d = dup(line, key); if (d) return add(line, 'error', `Same customer as line ${d} in this file.`, name);
      const num = (t: string) => (t === '' || !Number.isFinite(Number(t)) ? null : Number(t));
      const data = { name, kind: k, address: pick(r, 'address'), place: pick(r, 'place'), gstin: pick(r, 'gstin'), phone: pick(r, 'phone', 'mobile'), tallyLedger: pick(r, 'tallyledger', 'tallyledgername'),
        pin: pick(r, 'pin', 'pincode') || null, district: pick(r, 'district') || null, tin: pick(r, 'tin') || null, cstNo: pick(r, 'cstno', 'cst') || null, openingDr: num(pick(r, 'openingdr', 'opening')), advanceCr: num(pick(r, 'advancecr', 'advance')) };
      const ex = existing.find(e => e.name.trim().toLowerCase() === name.toLowerCase() && e.kind === k);
      if (ex) { add(line, 'update', 'Already exists (kept unless you choose to update).', name); ops.push({ id: ex.id, data }); }
      else { add(line, 'new', `New ${k} customer.`, name); ops.push({ data }); }
    });
    const okLines = res.filter(x => x.status !== 'error').map(x => x.line);
    return { res, apply: async upd => {
      let created = 0, updated = 0; const todo: any[] = [];
      let n = 0; for (const x of res) { if (x.status === 'error') continue; const op = ops[n++]; if (op.id) { if (upd) { todo.push(db.customer.update({ where: { id: op.id }, data: op.data })); updated++; } } else { todo.push(db.customer.create({ data: op.data })); created++; } }
      void okLines; if (todo.length) await db.$transaction(todo); return { created, updated };
    } };
  }

  if (kind === 'branches') {
    const [existing, customers] = await Promise.all([db.branch.findMany({ select: { id: true, code: true } }), db.customer.findMany({ select: { id: true, name: true, kind: true } })]);
    const ops: { id?: number; data: any }[] = [];
    rows.forEach((r, i) => {
      const line = i + 2, code = pick(r, 'code', 'branchcode'), name = pick(r, 'name', 'branchname');
      if (!code) return add(line, 'error', 'Branch code is empty.', '');
      if (!name) return add(line, 'error', 'Branch name is empty.', code);
      const d = dup(line, code.toLowerCase()); if (d) return add(line, 'error', `Same code as line ${d} in this file.`, code);
      const cn = pick(r, 'customer', 'customername', 'parentcustomer');
      let customerId: number | null = null;
      if (cn) {
        const c = customers.find(x => x.name.trim().toLowerCase() === cn.toLowerCase() && x.kind === 'credit') ?? customers.find(x => x.name.trim().toLowerCase() === cn.toLowerCase());
        if (!c) return add(line, 'error', `Customer "${cn}" was not found. Import the customers first.`, code);
        customerId = c.id;
      }
      const data = { code, name, place: pick(r, 'place'), tallyLedger: pick(r, 'tallyledger', 'tallyledgername'), customerId };
      const ex = existing.find(e => e.code === code);
      if (ex) { add(line, 'update', 'Branch code already exists (kept unless you choose to update).', code); ops.push({ id: ex.id, data }); }
      else { add(line, 'new', cn ? `New branch of ${cn}.` : 'New branch (no customer).', code); ops.push({ data }); }
    });
    return { res, apply: async upd => {
      let created = 0, updated = 0; const todo: any[] = []; let n = 0;
      for (const x of res) { if (x.status === 'error') continue; const op = ops[n++]; if (op.id) { if (upd) { todo.push(db.branch.update({ where: { id: op.id }, data: op.data })); updated++; } } else { todo.push(db.branch.create({ data: op.data })); created++; } }
      if (todo.length) await db.$transaction(todo); return { created, updated };
    } };
  }

  // rates: always dated, so old bills and earlier dates are never touched
  const [feeds, table] = await Promise.all([db.feedItem.findMany(), db.itemRate.findMany()]);
  const rt = table.map(t => ({ feedItemId: t.feedItemId, date: iso(t.date), rate: t.rate }));
  const byDate = new Map<string, Record<number, number>>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i], line = i + 2, item = pick(r, 'item', 'itemname', 'name', 'particulars'), rateText = pick(r, 'rate'), date = parseDate(pick(r, 'date', 'effectivefrom'));
    const f = feeds.find(x => x.name.trim().toLowerCase() === item.toLowerCase());
    if (!f) { add(line, 'error', item ? `Item "${item}" was not found (names must match exactly; new items are not created here).` : 'Item is empty.', item); continue; }
    const rate = Number(rateText);
    if (rateText === '' || !Number.isFinite(rate) || rate < 0) { add(line, 'error', 'Rate must be a number.', item); continue; }
    if (!date) { add(line, 'error', 'Date must be dd/mm/yyyy or yyyy-mm-dd.', item); continue; }
    const d = dup(line, `${item.toLowerCase()}|${date}`); if (d) { add(line, 'error', `Same item and date as line ${d}.`, item); continue; }
    const closed = await assertDayOpen(new Date(date + 'T00:00:00.000Z')); if (closed) { add(line, 'error', closed, item); continue; }
    const cur = rateOn(f, rt, date);
    if (cur === rate) { add(line, 'skip', `Already ${cur} on ${date}.`, item); continue; }
    add(line, 'update', `${cur} -> ${rate} from ${date}.`, item);
    (byDate.get(date) ?? byDate.set(date, {}).get(date)!)[f.id] = rate;
  }
  return { res, apply: async upd => {
    if (!upd) return { created: 0, updated: 0 };
    let updated = 0;
    for (const [date, rates] of [...byDate.entries()].sort()) { const r = await saveRates({ date, rates, onward: true }); if (!r.ok) throw new Error(r.error); updated += r.changed; }
    return { created: 0, updated };
  } };
}

export async function previewImport(kind: ImportKind, rows: Raw[]): Promise<{ ok: true; results: RowResult[] } | { ok: false; error: string }> {
  try { if (!rows.length) return { ok: false, error: 'The file has no data rows.' }; if (rows.length > 5000) return { ok: false, error: 'Please import at most 5000 rows at a time.' }; return { ok: true, results: (await plan(kind, rows)).res }; }
  catch (e: any) { return { ok: false, error: e?.message ?? 'Could not read the file.' }; }
}

export async function applyImport(kind: ImportKind, rows: Raw[], updateExisting: boolean): Promise<{ ok: true; created: number; updated: number } | { ok: false; error: string }> {
  try {
    const p = await plan(kind, rows);
    const r = await p.apply(updateExisting);
    revalidateTag(MASTERS_TAG); revalidatePath('/admin'); revalidatePath('/billing'); revalidatePath('/cash-sales'); revalidatePath('/rates'); revalidatePath('/golive');
    return { ok: true, ...r };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Import failed' }; }
}
