'use server';
// Rates & Bags: dated item rates, bag weights, item names, order and active flag. Never touches Tally fields or saved bills.
import { revalidatePath, revalidateTag } from 'next/cache';
import { db } from '../lib/db';
import { MASTERS_TAG } from '../lib/masters';
import { assertDayOpen } from '../lib/closedDays';
import { rateOn, type RateRow } from '../lib/rates';
import { sessionUser } from '../lib/password';

const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = (s: string) => new Date(s + 'T00:00:00.000Z');
const addDays = (s: string, n: number) => iso(new Date(day(s).getTime() + n * 86400000));

export async function saveRates(p: { date: string; rates: Record<number, number>; onward: boolean }): Promise<{ ok: true; changed: number } | { ok: false; error: string }> {
  try {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) return { ok: false, error: 'Enter a valid date.' };
    const closed = await assertDayOpen(day(p.date)); // a closed day's rates cannot be edited
    if (closed) return { ok: false, error: closed };
    const [feeds, table] = await Promise.all([db.feedItem.findMany(), db.itemRate.findMany()]);
    const rows: RateRow[] = table.map(r => ({ feedItemId: r.feedItemId, date: iso(r.date), rate: r.rate }));
    const who = await sessionUser();
    const ops: any[] = [];
    let changed = 0;
    for (const f of feeds) {
      const v = p.rates[f.id];
      if (v === undefined || !Number.isFinite(v) || v < 0) continue;
      const old = rateOn(f, rows, p.date);
      if (v === old) continue;
      changed++;
      ops.push(db.itemRate.upsert({ where: { feedItemId_date: { feedItemId: f.id, date: day(p.date) } }, update: { rate: v, updatedAt: new Date() }, create: { feedItemId: f.id, date: day(p.date), rate: v } }));
      // "this date only": the next day goes back to the rate that was in force (unless that day already has its own rate)
      const next = addDays(p.date, 1);
      if (!p.onward && !rows.some(r => r.feedItemId === f.id && r.date === next))
        ops.push(db.itemRate.create({ data: { feedItemId: f.id, date: day(next), rate: old } }));
      ops.push(db.rateLog.create({ data: { feedItemId: f.id, itemName: f.name, forDate: day(p.date), oldRate: old, newRate: v, changedBy: who } }));
    }
    if (ops.length) await db.$transaction(ops);
    revalidateTag(MASTERS_TAG); revalidatePath('/rates'); revalidatePath('/billing'); revalidatePath('/cash-sales');
    return { ok: true, changed };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}

/** Name, bag weight, order and active flag only. The Tally stock item name and product code are never changed here. */
export async function saveItems(rows: { id: number; name: string; bagWeight: number; sortOrder: number; active: boolean }[]): Promise<{ ok: boolean; error?: string }> {
  try {
    for (const r of rows) {
      if (!r.name.trim()) return { ok: false, error: 'An item name cannot be empty.' };
      if (!(r.bagWeight > 0)) return { ok: false, error: `Bag weight for ${r.name} must be more than 0.` };
    }
    if (!rows.some(r => r.active)) return { ok: false, error: 'At least one item must stay active.' };
    await db.$transaction(rows.map(r => db.feedItem.update({ where: { id: r.id }, data: { name: r.name.trim(), bagWeight: r.bagWeight, sortOrder: Math.round(r.sortOrder) || 0, active: r.active } })));
    revalidateTag(MASTERS_TAG); revalidatePath('/rates'); revalidatePath('/billing'); revalidatePath('/cash-sales');
    return { ok: true };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}
