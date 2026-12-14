import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { requireApiKey } from '../../../../lib/tallyApi';
import { TS } from '../../../../lib/tallyStatus';

export const dynamic = 'force-dynamic';

/**
 * Called by the Tally utility after it imported records into Tally.
 * Body: { type: "sales" | "receipts", ids?: number[], billNos?: number[], voucherNums?: string[], tallyMasterIds?: { "<id or billNo/voucherNum>": "<master id>" } }
 * `ids` are the "id" values from the pull response. Marks the records Synced (with the time) so they are not pulled again.
 */
export async function POST(req: NextRequest) {
  const denied = requireApiKey(req); if (denied) return denied;
  let b: any;
  try { b = await req.json(); } catch { return NextResponse.json({ status: 'error', error: 'Body must be JSON.' }, { status: 400 }); }
  const type = b?.type === 'receipts' || b?.type === 'receipt' ? 'receipts' : b?.type === 'sales' ? 'sales' : null;
  if (!type) return NextResponse.json({ status: 'error', error: 'type must be "sales" or "receipts".' }, { status: 400 });
  const list = (v: unknown) => (Array.isArray(v) ? v : v == null ? [] : [v]);
  const ids = list(b.ids).map(Number).filter(n => Number.isInteger(n));
  const nums = list(type === 'sales' ? b.billNos : b.voucherNums);
  if (!ids.length && !nums.length) return NextResponse.json({ status: 'error', error: type === 'sales' ? 'Send ids or billNos.' : 'Send ids or voucherNums.' }, { status: 400 });
  const masters: Record<string, unknown> = b.tallyMasterIds && typeof b.tallyMasterIds === 'object' ? b.tallyMasterIds : {};
  const masterFor = (id: number, ref: string) => { const m = masters[String(id)] ?? masters[ref]; return m == null || m === '' ? undefined : String(m); };
  const now = new Date();

  try {
    const found: { id: number; ref: string }[] = type === 'sales'
      ? (await db.bill.findMany({ where: { OR: [{ id: { in: ids } }, { billNo: { in: nums.map(Number).filter(Number.isInteger) } }] }, select: { id: true, billNo: true } }))
          .map(r => ({ id: r.id, ref: String(r.billNo) }))
      : (await db.receipt.findMany({ where: { OR: [{ id: { in: ids } }, { voucherNum: { in: nums.map(String) } }] }, select: { id: true, voucherNum: true } }))
          .map(r => ({ id: r.id, ref: r.voucherNum }));
    const data = (f: { id: number; ref: string }) => ({ tallyStatus: TS.synced, syncedAt: now, tallyMasterId: masterFor(f.id, f.ref) });
    await db.$transaction(found.map(f => type === 'sales'
      ? db.bill.update({ where: { id: f.id }, data: data(f) })
      : db.receipt.update({ where: { id: f.id }, data: data(f) })));
    const done = new Set(found.map(f => f.id)); const doneRefs = new Set(found.map(f => f.ref));
    const notFound = [...ids.filter(i => !done.has(i)), ...nums.filter(n => !doneRefs.has(String(n)))];
    return NextResponse.json({ status: 'success', type, updated: found.length, syncedAt: now.toISOString(), notFound });
  } catch {
    return NextResponse.json({ status: 'error', error: 'Could not update the records.' }, { status: 500 });
  }
}
