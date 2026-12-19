import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../lib/db';
import { requireApiKey } from '../../../../lib/tallyApi';
import { TS } from '../../../../lib/tallyStatus';
import { parseAck } from '../../../../lib/tallyAck';

export const dynamic = 'force-dynamic';

/**
 * Called by the Tally utility after it imported records into Tally. Marks them Synced (with the time) so they are not pulled again.
 * Tally team format:  { "Response": [ { "ids": 1, "type": "sales" | "receipts" | "purchase", "tallyMasterIds": "ID:13424" }, ... ] }
 * Earlier format (still accepted): { type: "sales" | "receipts" | "purchase", ids?: number[], billNos?: number[], voucherNums?: string[], voucherNos?: number[], tallyMasterIds?: { "<id or billNo/voucherNum>": "<master id>" } }
 * `ids` are the "id" values from the pull response. The master id text is stored exactly as sent (for example "ID:13424").
 */
export async function POST(req: NextRequest) {
  const denied = requireApiKey(req); if (denied) return denied;
  let b: any;
  try { b = await req.json(); } catch { return NextResponse.json({ status: 'error', error: 'Body must be JSON.' }, { status: 400 }); }
  const parsed = parseAck(b);
  if (!parsed.ok) return NextResponse.json({ status: 'error', error: parsed.error }, { status: 400 });
  const now = new Date();

  try {
    const results: { type: string; ids: number[]; updated: number; notFound: (string | number)[] }[] = [];
    const writes: any[] = [];
    for (const g of parsed.groups) {
      const masterFor = (id: number, ref: string) => g.masters[String(id)] ?? g.masters[ref];
      const nums = g.nums;
      const numInts = nums.map(Number).filter(Number.isInteger);
      const found: { id: number; ref: string }[] = g.type === 'sales'
        ? (await db.bill.findMany({ where: { OR: [{ id: { in: g.ids } }, { billNo: { in: numInts } }] }, select: { id: true, billNo: true } }))
            .map(r => ({ id: r.id, ref: String(r.billNo) }))
        : g.type === 'purchase'
          ? (await db.purchase.findMany({ where: { OR: [{ id: { in: g.ids } }, { srNo: { in: numInts } }] }, select: { id: true, srNo: true } }))
              .map(r => ({ id: r.id, ref: String(r.srNo) }))
          : (await db.receipt.findMany({ where: { OR: [{ id: { in: g.ids } }, { voucherNum: { in: nums.map(String) } }] }, select: { id: true, voucherNum: true } }))
              .map(r => ({ id: r.id, ref: r.voucherNum }));
      const data = (f: { id: number; ref: string }) => ({ tallyStatus: TS.synced, syncedAt: now, tallyMasterId: masterFor(f.id, f.ref) });
      for (const f of found) writes.push(g.type === 'sales' ? db.bill.update({ where: { id: f.id }, data: data(f) }) : g.type === 'purchase' ? db.purchase.update({ where: { id: f.id }, data: data(f) }) : db.receipt.update({ where: { id: f.id }, data: data(f) }));
      const done = new Set(found.map(f => f.id)); const doneRefs = new Set(found.map(f => f.ref));
      results.push({ type: g.type, ids: g.ids, updated: found.length, notFound: [...g.ids.filter(i => !done.has(i)), ...nums.filter(n => !doneRefs.has(String(n)))] });
    }
    await db.$transaction(writes);
    const updated = results.reduce((n, r) => n + r.updated, 0);
    const notFound = results.flatMap(r => r.notFound);
    if (parsed.format === 'legacy') return NextResponse.json({ status: 'success', type: results[0].type, updated, syncedAt: now.toISOString(), notFound });
    return NextResponse.json({ status: 'success', updated, syncedAt: now.toISOString(), notFound, results });
  } catch {
    return NextResponse.json({ status: 'error', error: 'Could not update the records.' }, { status: 500 });
  }
}
