'use server';
import { getStarts, nextNumber, receiptNo } from '../lib/numbers';
import { db } from '../lib/db';
import { r2 } from '../lib/format';
import { revalidatePath } from 'next/cache';

export type ReceiptInput = {
  voucherNum?: string; date: string; voucherType: string; bankLedger: string; customerId: number; amount: number;
  allocations: { billReference: string; amount: number }[];
  instrumentNo?: string; instrumentDate?: string; narration?: string;
};

export async function saveReceipt(p: ReceiptInput): Promise<{ ok: boolean; error?: string }> {
  if (!p.customerId) return { ok: false, error: 'Select a customer.' };
  if (!(p.amount > 0)) return { ok: false, error: 'Enter an amount greater than 0.' };
  if (!p.bankLedger.trim()) return { ok: false, error: 'Enter the bank / cash ledger name.' };
  const allocs = p.allocations.map(a => ({ billReference: a.billReference.trim(), amount: r2(Number(a.amount) || 0) }));
  if (!allocs.length || allocs.some(a => !a.billReference)) return { ok: false, error: 'Add at least one bill reference; every line needs a bill number.' };
  if (allocs.some(a => !(a.amount > 0))) return { ok: false, error: 'Every bill line needs an amount greater than 0.' };
  const total = r2(allocs.reduce((s, a) => s + a.amount, 0));
  if (total !== r2(p.amount)) {
    return { ok: false, error: `Bill amounts add up to ${total.toFixed(2)} but the receipt amount is ${r2(p.amount).toFixed(2)}. They must be equal.` };
  }
  try {
    let voucherNum = p.voucherNum?.trim();
    if (!voucherNum) {
      // one more than the highest RCT number used, never below the Starting number (File > Go-live)
      const [last, start] = await Promise.all([db.receipt.findFirst({ orderBy: { id: 'desc' } }), getStarts()]);
      voucherNum = `RCT/${String(nextNumber(last ? Math.max(receiptNo(last.voucherNum), last.id) : 0, 1, start.receipt)).padStart(5, '0')}`;
    }
    await db.receipt.create({ data: {
      voucherNum, date: new Date(p.date + 'T00:00:00.000Z'), voucherType: p.voucherType, bankLedger: p.bankLedger.trim(),
      customerId: p.customerId, amount: r2(p.amount),
      billReference: allocs.map(a => a.billReference).join(', '), // legacy single-text column, kept for old data
      instrumentNo: p.instrumentNo?.trim() || null,
      instrumentDate: p.instrumentDate ? new Date(p.instrumentDate + 'T00:00:00.000Z') : null,
      narration: p.narration?.trim() || null,
      allocations: { create: allocs },
    } });
    revalidatePath('/receipts');
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.code === 'P2002' ? 'Voucher number already exists.' : e?.message ?? 'Failed' };
  }
}

export async function deleteReceipt(id: number) {
  await db.receipt.delete({ where: { id } });
  revalidatePath('/receipts');
}

export async function setReceiptStatus(ids: number[], status: 'Pending' | 'Synced') {
  await db.receipt.updateMany({ where: { id: { in: ids } }, data: { tallyStatus: status } });
  revalidatePath('/receipts');
}
