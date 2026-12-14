import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { serializeReceiptsToTallyJson } from '../../../../../lib/tally-json';
import { loadTallySettings } from '../../../../../lib/tallySettings';
import { TallyExportError, assertSettings } from '../../../../../lib/tallySettingsDefs';
import { dateRange, requireApiKey } from '../../../../../lib/tallyApi';
import { TS } from '../../../../../lib/tallyStatus';

export const dynamic = 'force-dynamic';

/** Pending receipts as receipt.json rows (debit row + one credit row per bill). ?from=&to= filter by date; ?all=true also returns synced ones. */
export async function GET(req: NextRequest) {
  const denied = requireApiKey(req); if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const range = dateRange(sp);
  if ('error' in range) return NextResponse.json({ status: 'error', error: range.error }, { status: 400 });
  try {
    const settings = await loadTallySettings();
    assertSettings('receipt', settings);
    const rows = await db.receipt.findMany({
      where: { ...(sp.get('all') === 'true' ? {} : { tallyStatus: TS.pending }), ...(Object.keys(range.where).length ? { date: range.where } : {}) },
      orderBy: { id: 'asc' }, take: 1000,
      include: { customer: true, allocations: { orderBy: { id: 'asc' } } },
    });
    const receipts: unknown[] = []; const skipped: { id: number; voucherNum: string; error: string }[] = [];
    let count = 0;
    for (const r of rows) {
      try { receipts.push(...serializeReceiptsToTallyJson([r], settings).data); count++; }
      catch (e) { skipped.push({ id: r.id, voucherNum: r.voucherNum, error: e instanceof Error ? e.message : 'Could not export' }); }
    }
    // count = number of receipts (vouchers); `receipts` holds their rows (1 debit + 1 credit per bill each), as in receipt.json "data".
    return NextResponse.json({ status: 'success', count, receipts, skipped }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof TallyExportError) return NextResponse.json({ status: 'error', error: e.message, details: e.details }, { status: 422 });
    return NextResponse.json({ status: 'error', error: 'Could not load receipts.' }, { status: 500 });
  }
}
