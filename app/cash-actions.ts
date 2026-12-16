'use server';
// Cash sales: same steps as credit sales (app/actions.ts) but on their own tables and their own bill-number series.
// Cash bills are never sent to Tally and never appear in any Tally JSON.
import { db } from '../lib/db';
import { getFeeds, getBranchesByName } from '../lib/masters';
import { r2 } from '../lib/format';
import type { BillDTO, SavePayload } from '../lib/types';
import { revalidatePath } from 'next/cache';
import { assertDayOpen } from '../lib/closedDays';
import { getCompany } from '../lib/agency';
import { getStarts, nextNumber } from '../lib/numbers';

const FIRST_CASH_BILL_NO = 1;

export async function getNextBillNo(): Promise<number> {
  const last = await db.cashBill.aggregate({ _max: { billNo: true } });
  return nextNumber(last._max.billNo, FIRST_CASH_BILL_NO, (await getStarts()).cash);
}

function toDTO(b: any): BillDTO {
  return {
    id: b.id, billNo: b.billNo, date: b.date.toISOString().slice(0, 10), customerId: b.customerId,
    remarks: b.remarks, tcsRate: b.tcsRate, tcs: b.tcs, totalQty: b.totalQty, totalAmount: b.totalAmount,
    grandTotal: b.grandTotal, tallyStatus: '', damagedQty: b.damagedQty ?? 0, damagedRate: b.damagedRate ?? 0,
    items: b.items.map((i: any) => ({ feedItemId: i.feedItemId, name: i.name, qty: i.qty, rate: i.rate })),
    branches: b.branches.map((x: any) => ({ branchId: x.branchId, code: x.code, name: x.name, qty: x.qty })),
  };
}

export async function getBillByNo(billNo: number): Promise<BillDTO | null> {
  const b = await db.cashBill.findUnique({ where: { billNo } });
  return b ? toDTO(b) : null;
}

export async function navBill(kind: 'first' | 'last' | 'prev' | 'next', current?: number): Promise<number | null> {
  if (kind === 'first') return (await db.cashBill.findFirst({ orderBy: { billNo: 'asc' } }))?.billNo ?? null;
  if (kind === 'last') return (await db.cashBill.findFirst({ orderBy: { billNo: 'desc' } }))?.billNo ?? null;
  if (kind === 'prev') return (await db.cashBill.findFirst({ where: current ? { billNo: { lt: current } } : {}, orderBy: { billNo: 'desc' } }))?.billNo ?? null;
  if (!current) return null;
  return (await db.cashBill.findFirst({ where: { billNo: { gt: current } }, orderBy: { billNo: 'asc' } }))?.billNo ?? null;
}

export async function getNavBill(kind: 'prev' | 'next', current?: number): Promise<BillDTO | null> {
  const no = await navBill(kind, current);
  return no == null ? null : getBillByNo(no);
}

/** The bills just before and just after this one, loaded together so Previous / Next can show at once. */
export async function getNeighbors(billNo: number): Promise<{ prev: BillDTO | null; next: BillDTO | null }> {
  const [prev, next] = await Promise.all([
    db.cashBill.findFirst({ where: { billNo: { lt: billNo } }, orderBy: { billNo: 'desc' }, include: { items: { orderBy: { id: 'asc' } }, branches: { orderBy: { id: 'asc' } } } }),
    db.cashBill.findFirst({ where: { billNo: { gt: billNo } }, orderBy: { billNo: 'asc' }, include: { items: { orderBy: { id: 'asc' } }, branches: { orderBy: { id: 'asc' } } } }),
  ]);
  return { prev: prev ? toDTO(prev) : null, next: next ? toDTO(next) : null };
}

export async function saveBill(p: SavePayload): Promise<{ ok: true; billNo: number; bill: BillDTO } | { ok: false; error: string }> {
  try {
    if (!p.customerId) return { ok: false, error: 'Select a customer.' };
    const items = p.items.filter(i => i.qty > 0);
    const branches = p.branches.filter(b => b.branchId && b.qty > 0);
    if (!items.length) return { ok: false, error: 'Enter quantity for at least one feed item.' };
    const date = new Date(p.date + 'T00:00:00.000Z');
    const [prev, feeds, brs] = await Promise.all([
      p.id ? db.cashBill.findUnique({ where: { id: p.id }, select: { date: true } }) : Promise.resolve(null),
      getFeeds(), // cached master lists (cleared when an admin edits them): no database query
      getBranchesByName(),
    ]);
    if (p.id) {
      const locked = await assertDayOpen(prev?.date, date); // a closed day cannot be edited
      if (locked) return { ok: false, error: locked };
    }
    const itemRows = items.map(i => {
      const f = feeds.find(x => x.id === i.feedItemId)!;
      return { feedItemId: f.id, name: f.name, qty: i.qty, rate: i.rate, amount: r2(i.qty * i.rate) };
    });
    const branchRows = branches.map(b => {
      const x = brs.find(y => y.id === b.branchId)!;
      return { branchId: x.id, code: x.code, name: x.name, place: x.place, qty: b.qty };
    });
    const totalQty = itemRows.reduce((s, i) => s + i.qty, 0);
    const totalAmount = r2(itemRows.reduce((s, i) => s + i.amount, 0));
    const tcs = r2(p.tcs);
    const grandTotal = Math.round(totalAmount + tcs);
    const data = {
      date, customerId: p.customerId, remarks: p.remarks, totalQty, totalAmount, tcsRate: p.tcsRate, tcs, grandTotal,
      damagedQty: Math.max(0, Number(p.damagedQty) || 0), damagedRate: Math.max(0, Number(p.damagedRate) || 0),
    };
    const start = (await getStarts()).cash;
    const saved = await db.$transaction(async tx => {
      if (p.id) {
        await tx.cashBillItem.deleteMany({ where: { billId: p.id } });
        await tx.cashBillBranch.deleteMany({ where: { billId: p.id } });
        const b = await tx.cashBill.update({ where: { id: p.id }, data: { ...data, items: { createMany: { data: itemRows } }, branches: { createMany: { data: branchRows } } } });
        return { ...b, items: itemRows, branches: branchRows }; // built from what was just written: no re-read
      }
      const max = await tx.cashBill.aggregate({ _max: { billNo: true } });
      const next = nextNumber(max._max.billNo, FIRST_CASH_BILL_NO, start);
      const b = await tx.cashBill.create({ data: { ...data, billNo: next, items: { createMany: { data: itemRows } }, branches: { createMany: { data: branchRows } } } });
      return { ...b, items: itemRows, branches: branchRows }; // built from what was just written: no re-read
    });
    revalidatePath('/cash-sales');
    return { ok: true, billNo: saved.billNo, bill: toDTO(saved) };
  } catch (e: any) {
    return { ok: false, error: e?.message ?? 'Save failed' };
  }
}

export async function deleteBill(id: number): Promise<{ ok: boolean; error?: string }> {
  const prev = await db.cashBill.findUnique({ where: { id }, select: { date: true } });
  const locked = await assertDayOpen(prev?.date);
  if (locked) return { ok: false, error: locked };
  await db.cashBill.delete({ where: { id } });
  revalidatePath('/cash-sales');
  return { ok: true };
}

export async function getPrintBill(billNo: number) {
  const b = await db.cashBill.findUnique({ where: { billNo }, include: { customer: true, items: { orderBy: { id: 'asc' } }, branches: { orderBy: { id: 'asc' } } } });
  if (!b) return null;
  return {
    billNo: b.billNo, date: b.date.toISOString().slice(0, 10), remarks: b.remarks, voucherType: 'CASH SALES', company: await getCompany(),
    totalQty: b.totalQty, totalAmount: b.totalAmount, tcs: b.tcs, tcsRate: b.tcsRate, grandTotal: b.grandTotal,
    customer: { name: b.customer.name, address: b.customer.address, place: b.customer.place, gstin: b.customer.gstin },
    items: b.items.filter(i => i.qty > 0).map(i => ({ name: i.name, qty: i.qty, rate: i.rate, amount: i.amount })),
    branches: b.branches.filter(x => x.qty > 0).map(x => ({ code: x.code, name: x.name, place: x.place, qty: x.qty })),
  };
}
