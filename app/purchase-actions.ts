'use server';
// Purchases (stock in). Tally pulls them through /api/tally/pull/purchases; they do not touch any bill or Sales JSON.
import { db } from '../lib/db';
import { r2 } from '../lib/format';
import { PRODUCTS, openingKey, productOf, type Product } from '../lib/stock';
import { revalidatePath, revalidateTag } from 'next/cache';
import { MASTERS_TAG } from '../lib/masters';
import { getStarts, nextNumber } from '../lib/numbers';
import { TS } from '../lib/tallyStatus';

export type PurchaseDTO = {
  id: number; srNo: number; invoiceNo: string; date: string; supplierId: number | null; name: string; place: string; gstin: string; remarks: string;
  supplierInvoiceDate: string; tallyStatus: string; // supplierInvoiceDate 'YYYY-MM-DD' or '' when not entered
  items: { product: string; qty: number; rate: number }[];
};
export type SupplierDTO = { id: number; name: string; place: string; gstin: string };

const toDTO = (p: any): PurchaseDTO => ({
  id: p.id, srNo: p.srNo, invoiceNo: p.invoiceNo, date: p.date.toISOString().slice(0, 10), supplierId: p.supplierId, name: p.name, place: p.place, gstin: p.gstin,
  remarks: p.remarks, supplierInvoiceDate: p.supplierInvoiceDate ? p.supplierInvoiceDate.toISOString().slice(0, 10) : '', tallyStatus: p.tallyStatus ?? TS.pending, items: p.items.map((i: any) => ({ product: i.product, qty: i.qty, rate: i.rate })),
});

export async function getNextSrNo(): Promise<number> {
  const m = await db.purchase.aggregate({ _max: { srNo: true } });
  return nextNumber(m._max.srNo, 1, (await getStarts()).purchase);
}

/**
 * Current stock per product group = opening stock + all purchased bags - all sold bags (credit and cash bills, every date).
 * Sold bags are the bill item quantities whose item name starts with the group name (Pre Starter / Starter / Finisher, any bag size).
 * "Damaged Feed" is not counted.
 */
async function stockAndOpening(): Promise<{ stock: Record<Product, number>; opening: Record<Product, number> }> {
  const [open, bought, sold, soldCash] = await Promise.all([
    db.setting.findMany({ where: { key: { in: PRODUCTS.map(openingKey) } } }),
    db.purchaseItem.groupBy({ by: ['product'], _sum: { qty: true } }),
    db.billItem.groupBy({ by: ['name'], _sum: { qty: true } }),
    db.cashBillItem.groupBy({ by: ['name'], _sum: { qty: true } }),
  ]);
  const stock = { 'Pre Starter': 0, Starter: 0, Finisher: 0 } as Record<Product, number>;
  const opening = { 'Pre Starter': 0, Starter: 0, Finisher: 0 } as Record<Product, number>;
  for (const p of PRODUCTS) opening[p] = Number(open.find(r => r.key === openingKey(p))?.value) || 0;
  for (const o of open) { const p = PRODUCTS.find(x => openingKey(x) === o.key); if (p) stock[p] += Number(o.value) || 0; }
  for (const b of bought) { const p = productOf(b.product); if (p) stock[p] += b._sum.qty ?? 0; }
  for (const s of [...sold, ...soldCash]) { const p = productOf(s.name); if (p) stock[p] -= s._sum.qty ?? 0; }
  return { stock, opening };
}

export async function getStock(): Promise<Record<Product, number>> { return (await stockAndOpening()).stock; }

export async function getOpeningStock(): Promise<Record<Product, number>> { return (await stockAndOpening()).opening; }

/** Stock and opening stock together (one set of queries; used when the Purchase page opens). */
export async function getStockAndOpening() { return stockAndOpening(); }

export async function saveOpeningStock(v: Record<string, string>): Promise<{ ok: boolean; error?: string }> {
  try {
    for (const p of PRODUCTS) {
      const value = String(Number(v[p]) || 0);
      await db.setting.upsert({ where: { key: openingKey(p) }, update: { value }, create: { key: openingKey(p), value } });
    }
    return { ok: true };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}

export async function getPurchaseBySr(srNo: number): Promise<PurchaseDTO | null> {
  const p = await db.purchase.findUnique({ where: { srNo }, include: { items: { orderBy: { id: 'asc' } } } });
  return p ? toDTO(p) : null;
}

export async function getNavPurchase(kind: 'prev' | 'next', current?: number): Promise<PurchaseDTO | null> {
  const where = kind === 'prev' ? (current ? { srNo: { lt: current } } : {}) : current ? { srNo: { gt: current } } : null;
  if (where === null) return null;
  const p = await db.purchase.findFirst({ where, orderBy: { srNo: kind === 'prev' ? 'desc' : 'asc' }, include: { items: { orderBy: { id: 'asc' } } } });
  return p ? toDTO(p) : null;
}

export async function savePurchase(p: Omit<PurchaseDTO, 'id' | 'srNo' | 'tallyStatus'> & { id?: number; tallyStatus?: string }): Promise<{ ok: true; srNo: number } | { ok: false; error: string }> {
  try {
    if (p.supplierInvoiceDate && Number.isNaN(new Date(p.supplierInvoiceDate + 'T00:00:00.000Z').getTime())) return { ok: false, error: 'The supplier invoice date is not a valid date.' };
    if (!p.name.trim()) return { ok: false, error: 'Select or enter the supplier name.' };
    const items = p.items.filter(i => i.qty > 0 && (PRODUCTS as readonly string[]).includes(i.product))
      .map(i => ({ product: i.product, qty: i.qty, rate: i.rate, amount: r2(i.qty * i.rate) }));
    if (!items.length) return { ok: false, error: 'Enter a quantity for at least one product.' };
    const data = { invoiceNo: p.invoiceNo.trim(), date: new Date(p.date + 'T00:00:00.000Z'), supplierId: p.supplierId, name: p.name.trim(), place: p.place, gstin: p.gstin, remarks: p.remarks,
      supplierInvoiceDate: p.supplierInvoiceDate ? new Date(p.supplierInvoiceDate + 'T00:00:00.000Z') : null };
    const start = (await getStarts()).purchase;
    const srNo = await db.$transaction(async tx => {
      if (p.id) {
        await tx.purchaseItem.deleteMany({ where: { purchaseId: p.id } });
        // A purchase that already reached Tally and is then edited must not silently look "Pending" again (same rule as bills).
        const prev = await tx.purchase.findUnique({ where: { id: p.id }, select: { tallyStatus: true } });
        const tallyStatus = prev?.tallyStatus === TS.synced ? TS.edited : prev?.tallyStatus ?? TS.pending;
        return (await tx.purchase.update({ where: { id: p.id }, data: { ...data, tallyStatus, items: { create: items } } })).srNo;
      }
      const m = await tx.purchase.aggregate({ _max: { srNo: true } });
      return (await tx.purchase.create({ data: { ...data, srNo: nextNumber(m._max.srNo, 1, start), items: { create: items } } })).srNo;
    });
    revalidatePath('/purchase');
    return { ok: true, srNo };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Save failed' }; }
}

export async function deletePurchase(id: number): Promise<{ ok: boolean; error?: string }> {
  try { await db.purchase.delete({ where: { id } }); revalidatePath('/purchase'); return { ok: true }; }
  catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}

export async function addSupplier(s: { name: string; place: string; gstin: string }): Promise<{ ok: true; supplier: SupplierDTO } | { ok: false; error: string }> {
  const name = s.name.trim();
  if (!name) return { ok: false, error: 'Name is required.' };
  try {
    const r = await db.supplier.create({ data: { name, place: s.place.trim(), gstin: s.gstin.trim() } });
    revalidatePath('/purchase');
    revalidateTag(MASTERS_TAG);
    return { ok: true, supplier: { id: r.id, name: r.name, place: r.place, gstin: r.gstin } };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}
