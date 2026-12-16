'use server';
import { revalidatePath, revalidateTag } from 'next/cache';
import { db } from '../lib/db';
import { START_KEYS, STARTS_TAG, receiptNo, type Starts } from '../lib/numbers';

/** Highest number already used in each series (the starting number may never be lower than "highest + 1"). */
export async function highestUsed(): Promise<Starts> {
  const [c, k, p, r] = await Promise.all([
    db.bill.aggregate({ _max: { billNo: true } }), db.cashBill.aggregate({ _max: { billNo: true } }),
    db.purchase.aggregate({ _max: { srNo: true } }), db.receipt.findMany({ select: { voucherNum: true } }),
  ]);
  return { credit: c._max.billNo ?? 0, cash: k._max.billNo ?? 0, purchase: p._max.srNo ?? 0, receipt: Math.max(0, ...r.map(x => receiptNo(x.voucherNum))) };
}

export async function saveStarts(v: Record<keyof Starts, string>): Promise<{ ok: boolean; error?: string }> {
  try {
    const hi = await highestUsed();
    const names: Record<keyof Starts, string> = { credit: 'Credit Sales bill number', cash: 'Cash Sales bill number', purchase: 'Purchase serial number', receipt: 'Receipt number' };
    const out: [string, string][] = [];
    for (const k of Object.keys(START_KEYS) as (keyof Starts)[]) {
      const raw = String(v[k] ?? '').trim();
      if (raw === '') { out.push([START_KEYS[k], '']); continue; }
      const n = Number(raw);
      if (!Number.isInteger(n) || n < 1) return { ok: false, error: `${names[k]} must be a whole number, 1 or more.` };
      if (n <= hi[k]) return { ok: false, error: `${names[k]}: ${n} is already used or lower than the highest existing number (${hi[k]}). Enter ${hi[k] + 1} or more.` };
      out.push([START_KEYS[k], String(n)]);
    }
    await db.$transaction(out.map(([key, value]) => db.setting.upsert({ where: { key }, update: { value }, create: { key, value } })));
    revalidateTag(STARTS_TAG); revalidatePath('/golive'); revalidatePath('/billing'); revalidatePath('/cash-sales'); revalidatePath('/purchase'); revalidatePath('/receipts');
    return { ok: true };
  } catch (e: any) { return { ok: false, error: e?.message ?? 'Failed' }; }
}
