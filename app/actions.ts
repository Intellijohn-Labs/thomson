'use server';
import { db } from '../lib/db';
import { r2 } from '../lib/format';
import type { BillDTO, SavePayload } from '../lib/types';
import { revalidatePath, revalidateTag } from 'next/cache';
import { MASTERS_TAG, getFeeds, getBranchesByName } from '../lib/masters';
import { assertDayOpen } from '../lib/closedDays';
import { getCompany, AGENCY_TAG, HEADING_KEYS } from '../lib/agency';
import { TS } from '../lib/tallyStatus';
import { getStarts, nextNumber } from '../lib/numbers';

const FIRST_BILL_NO = 14738;

export async function getNextBillNo(): Promise<number> {
  const last = await db.bill.aggregate({ _max: { billNo: true } });
  return nextNumber(last._max.billNo, FIRST_BILL_NO, (await getStarts()).credit);
}

function toDTO(b: any): BillDTO {
  return {
    id: b.id, billNo: b.billNo, date: b.date.toISOString().slice(0, 10), customerId: b.customerId,
    remarks: b.remarks, tcsRate: b.tcsRate, tcs: b.tcs, totalQty: b.totalQty, totalAmount: b.totalAmount,
    grandTotal: b.grandTotal, tallyStatus: b.tallyStatus, damagedQty: b.damagedQty ?? 0, damagedRate: b.damagedRate ?? 0,
    items: b.items.map((i: any) => ({ feedItemId: i.feedItemId, name: i.name, qty: i.qty, rate: i.rate })),
    branches: b.branches.map((x: any) => ({ branchId: x.branchId, code: x.code, name: x.name, qty: x.qty })),
  };
}

export async function getBillByNo(billNo: number): Promise<BillDTO | null> {
  const b = await db.bill.findUnique({
    where: { billNo }, include: { items: { orderBy: { id: 'asc' } }, branches: { orderBy: { id: 'asc' } } },
  });
  return b ? toDTO(b) : null;
}

/** Returns the bill number to jump to, or null if none. */
export async function navBill(kind: 'first' | 'last' | 'prev' | 'next', current?: number): Promise<number | null> {
  if (kind === 'first') return (await db.bill.findFirst({ orderBy: { billNo: 'asc' } }))?.billNo ?? null;
  if (kind === 'last') return (await db.bill.findFirst({ orderBy: { billNo: 'desc' } }))?.billNo ?? null;
  if (kind === 'prev') {
    const where = current ? { billNo: { lt: current } } : {};
    return (await db.bill.findFirst({ where, orderBy: { billNo: 'desc' } }))?.billNo ?? null;
  }
  if (!current) return null;
  return (await db.bill.findFirst({ where: { billNo: { gt: current } }, orderBy: { billNo: 'asc' } }))?.billNo ?? null;
}

/** Previous/next bill in one server call (finds the bill number, then loads that bill). */
export async function getNavBill(kind: 'prev' | 'next', current?: number): Promise<BillDTO | null> {
  const no = await navBill(kind, current);
  return no == null ? null : getBillByNo(no);
}

/** The bills just before and just after this one, loaded together so Previous / Next can show at once. */
export async function getNeighbors(billNo: number): Promise<{ prev: BillDTO | null; next: BillDTO | null }> {
  const [prev, next] = await Promise.all([
    db.bill.findFirst({ where: { billNo: { lt: billNo } }, orderBy: { billNo: 'desc' }, include: { items: { orderBy: { id: 'asc' } }, branches: { orderBy: { id: 'asc' } } } }),
    db.bill.findFirst({ where: { billNo: { gt: billNo } }, orderBy: { billNo: 'asc' }, include: { items: { orderBy: { id: 'asc' } }, branches: { orderBy: { id: 'asc' } } } }),
  ]);
  return { prev: prev ? toDTO(prev) : null, next: next ? toDTO(next) : null };
}

export async function saveBill(p: SavePayload): Promise<{ ok: true; billNo: number; bill: BillDTO } | { ok: false; error: string }> {
  try {
    if (!p.customerId) return { ok: false, error: 'Select a customer.' };
    const items = p.items.filter(i => i.qty > 0);
    const branches = p.branches.filter(b => b.branchId && b.qty > 0);
    if (!items.length) return { ok: false, error: 'Enter quantity for at least one feed item.' };
    // one parallel round: the existing bill (date + Tally status) and the feed/branch rows
    const [prev, feeds, brs] = await Promise.all([
      p.id ? db.bill.findUnique({ where: { id: p.id }, select: { date: true, tallyStatus: true } }) : Promise.resolve(null),
      getFeeds(), // cached master lists (cleared when an admin edits them): no database query
      getBranchesByName(),
    ]);
    if (p.id) { // a bill on a closed day cannot be edited (Tally status actions are not affected)
      const locked = await assertDayOpen(prev?.date, new Date(p.date + 'T00:00:00.000Z'));
      if (locked) return { ok: false, error: locked };
    }

    const itemRows = items.map(i => {
      const f = feeds.find(x => x.id === i.feedItemId)!;
      return { feedItemId: f.id, name: f.name, tallyStockItem: f.tallyStockItem, qty: i.qty, rate: i.rate, amount: r2(i.qty * i.rate) };
    });
    const branchRows = branches.map(b => {
      const x = brs.find(y => y.id === b.branchId)!;
      return { branchId: x.id, code: x.code, name: x.name, place: x.place, tallyLedger: x.tallyLedger, qty: b.qty };
    });
    const totalQty = itemRows.reduce((s, i) => s + i.qty, 0);
    const totalAmount = r2(itemRows.reduce((s, i) => s + i.amount, 0));
    const tcs = r2(p.tcs);
    const grandTotal = Math.round(totalAmount + tcs);
    const data = {
      date: new Date(p.date + 'T00:00:00.000Z'), customerId: p.customerId, remarks: p.remarks,
      totalQty, totalAmount, tcsRate: p.tcsRate, tcs, grandTotal,
      damagedQty: Math.max(0, Number(p.damagedQty) || 0), damagedRate: Math.max(0, Number(p.damagedRate) || 0), // stored only; not in totals
    };

    const start = (await getStarts()).credit;
    const saved = await db.$transaction(async tx => {
      if (p.id) {
        // A bill that already reached Tally and is then edited must not silently look "Pending" again.
        const tallyStatus = prev?.tallyStatus === TS.synced ? TS.edited : prev?.tallyStatus ?? TS.pending;
        await tx.billItem.deleteMany({ where: { billId: p.id } });
        await tx.billBranch.deleteMany({ where: { billId: p.id } });
        const b = await tx.bill.update({
          where: { id: p.id },
          data: { ...data, tallyStatus, items: { createMany: { data: itemRows } }, branches: { createMany: { data: branchRows } } }
        });
        return { ...b, items: itemRows, branches: branchRows }; // built from what was just written: no re-read
      }
      const max = await tx.bill.aggregate({ _max: { billNo: true } });
      const next = nextNumber(max._max.billNo, FIRST_BILL_NO, start);
      const b = await tx.bill.create({
        data: { ...data, billNo: next, items: { createMany: { data: itemRows } }, branches: { createMany: { data: branchRows } } }
      });
      return { ...b, items: itemRows, branches: branchRows }; // built from what was just written: no re-read
    });
    revalidatePath('/bills');
    return { ok: true, billNo: saved.billNo, bill: toDTO(saved) };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'Save failed' };
  }
}

export async function deleteBill(id: number): Promise<{ ok: boolean; error?: string }> {
  const prev = await db.bill.findUnique({ where: { id }, select: { date: true } });
  const locked = await assertDayOpen(prev?.date);
  if (locked) return { ok: false, error: locked };
  await db.bill.delete({ where: { id } });
  revalidatePath('/bills');
  return { ok: true };
}

export async function setTallyStatus(ids: number[], status: 'Pending' | 'Synced') {
  await db.bill.updateMany({ where: { id: { in: ids } }, data: { tallyStatus: status } });
  revalidatePath('/bills');
}

/* ---------- Admin CRUD (whitelisted) ---------- */
const MODELS = {
  customer: { delegate: () => db.customer, fields: ['name', 'address', 'place', 'gstin', 'phone', 'tallyLedger', 'pin', 'state', 'country', 'district', 'tin', 'cstNo', 'kind', 'openingDr', 'advanceCr'], num: [] as string[], intNull: [] as string[], floatNull: ['openingDr', 'advanceCr'] as string[] },
  branch: { delegate: () => db.branch, fields: ['code', 'name', 'place', 'tallyLedger', 'customerId'], num: [], intNull: ['customerId'], floatNull: [] as string[] },
  feed: { delegate: () => db.feedItem, fields: ['name', 'rate', 'bagWeight', 'tallyStockItem', 'sortOrder', 'productCode', 'unit', 'gstRate'], num: ['rate', 'bagWeight', 'sortOrder', 'gstRate'], intNull: [], floatNull: [] as string[] },
} as const;
export type AdminModel = keyof typeof MODELS;

export async function saveRecord(model: AdminModel, row: Record<string, any>): Promise<{ ok: boolean; error?: string }> {
  const m = MODELS[model];
  const data: Record<string, any> = {};
  for (const f of m.fields) {
    let v = row[f];
    if ((m.floatNull as readonly string[]).includes(f)) v = v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v);
    else if ((m.num as readonly string[]).includes(f)) v = Number(v) || 0;
    else if ((m.intNull as readonly string[]).includes(f)) v = v === '' || v == null ? null : Number(v);
    else v = String(v ?? '').trim();
    data[f] = v;
  }
  if (model === 'customer') data.kind = data.kind === 'cash' ? 'cash' : 'credit';
  if (!data.name) return { ok: false, error: 'Name is required.' };
  if (model === 'branch' && !data.code) return { ok: false, error: 'Branch code is required.' };
  try {
    const d: any = m.delegate();
    if (row.id) await d.update({ where: { id: row.id }, data });
    else await d.create({ data });
    revalidateTag(MASTERS_TAG); revalidatePath('/admin'); revalidatePath('/billing');
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.code === 'P2002' ? 'Duplicate value (branch code must be unique).' : e?.message ?? 'Failed' };
  }
}

export async function deleteRecord(model: AdminModel, id: number): Promise<{ ok: boolean; error?: string }> {
  try {
    await (MODELS[model].delegate() as any).delete({ where: { id } });
    revalidateTag(MASTERS_TAG); revalidatePath('/admin'); revalidatePath('/billing');
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.code === 'P2003' ? 'Cannot delete: this record is used by saved bills.' : e?.message ?? 'Failed' };
  }
}

/* ---------- Print ---------- */
export async function getPrintBill(billNo: number) {
  const b = await db.bill.findUnique({
    where: { billNo },
    include: { customer: true, items: { orderBy: { id: 'asc' } }, branches: { orderBy: { id: 'asc' } } },
  });
  if (!b) return null;
  return {
    billNo: b.billNo, date: b.date.toISOString().slice(0, 10), remarks: b.remarks,
    totalQty: b.totalQty, totalAmount: b.totalAmount, tcs: b.tcs, tcsRate: b.tcsRate, grandTotal: b.grandTotal, company: await getCompany(),
    customer: { name: b.customer.name, address: b.customer.address, place: b.customer.place, gstin: b.customer.gstin },
    items: b.items.filter(i => i.qty > 0).map(i => ({ name: i.name, qty: i.qty, rate: i.rate, amount: i.amount })),
    branches: b.branches.filter(x => x.qty > 0).map(x => ({ code: x.code, name: x.name, place: x.place, qty: x.qty })),
  };
}

/* ---------- Tally settings ---------- */
export async function saveTallySettings(values: Record<string, string>): Promise<{ ok: boolean; error?: string }> {
  const allowed = ['integrationId', 'tallyName', 'godown', 'branch', 'salesEndpoint', 'receiptEndpoint'];
  try {
    // Tally values, then the optional heading details ("as in Tally": new Setting rows used only for printed headings and
    // reports, never in Tally output). All written together in one transaction.
    const pairs: [string, string][] = [
      ...allowed.map((k): [string, string] => [k, String(values[k] ?? '').trim()]),
      ...HEADING_KEYS.map((k): [string, string] => [`agency.${k}`, String(values[`agency.${k}`] ?? '').trim()]),
    ];
    await db.$transaction(pairs.map(([key, value]) => db.setting.upsert({ where: { key }, update: { value }, create: { key, value } })));
    revalidateTag(AGENCY_TAG); revalidatePath('/', 'layout');
    revalidatePath('/admin');
    return { ok: true };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}
