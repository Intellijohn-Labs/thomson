'use server';
import { revalidatePath } from 'next/cache';
import { db } from '../lib/db';

const D = (iso: string) => new Date(iso + 'T00:00:00.000Z');
const dayRange = (iso: string) => ({ gte: D(iso), lt: new Date(D(iso).getTime() + 86400000) }); // any time during that day
const valid = (iso: string) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(D(iso).getTime());

export async function listClosedDays(): Promise<string[]> {
  return (await db.closedDay.findMany({ orderBy: { date: 'desc' } })).map(d => d.date.toISOString().slice(0, 10));
}

export async function dayInfo(iso: string): Promise<{ credit: number; cash: number; closed: boolean }> {
  if (!valid(iso)) return { credit: 0, cash: 0, closed: false };
  const [credit, cash, closed] = await Promise.all([db.bill.count({ where: { date: dayRange(iso) } }), db.cashBill.count({ where: { date: dayRange(iso) } }), db.closedDay.count({ where: { date: D(iso) } })]);
  return { credit, cash, closed: closed > 0 };
}

/** Locks the bills of one day against edit/delete. Tally status is not touched. */
export async function closeDay(iso: string): Promise<{ ok: boolean; error?: string }> {
  if (!valid(iso)) return { ok: false, error: 'Enter a valid date.' };
  try { await db.closedDay.upsert({ where: { date: D(iso) }, update: {}, create: { date: D(iso) } }); revalidatePath('/day'); return { ok: true }; }
  catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}

export async function openDay(iso: string): Promise<{ ok: boolean; error?: string }> {
  if (!valid(iso)) return { ok: false, error: 'Choose a closed day.' };
  await db.closedDay.deleteMany({ where: { date: D(iso) } }); revalidatePath('/day');
  return { ok: true };
}
