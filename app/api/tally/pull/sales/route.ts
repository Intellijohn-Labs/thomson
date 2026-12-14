import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { serializeBillsToTallyJson } from '../../../../../lib/tally-json';
import { loadTallySettings } from '../../../../../lib/tallySettings';
import { TallyExportError, assertSettings } from '../../../../../lib/tallySettingsDefs';
import { dateRange, requireApiKey } from '../../../../../lib/tallyApi';
import { TS } from '../../../../../lib/tallyStatus';

export const dynamic = 'force-dynamic';

/** Pending sales bills in the Sales.json format. ?from=&to= filter by bill date; ?all=true also returns bills already synced. */
export async function GET(req: NextRequest) {
  const denied = requireApiKey(req); if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const range = dateRange(sp);
  if ('error' in range) return NextResponse.json({ status: 'error', error: range.error }, { status: 400 });
  try {
    const settings = await loadTallySettings();
    assertSettings('sales', settings);
    const rows = await db.bill.findMany({
      where: { ...(sp.get('all') === 'true' ? {} : { tallyStatus: TS.pending }), ...(Object.keys(range.where).length ? { date: range.where } : {}) },
      orderBy: { billNo: 'asc' }, take: 1000,
      include: { customer: true, items: { orderBy: { id: 'asc' }, include: { feedItem: true } } },
    });
    // One bad bill (e.g. it has TCS) must not block the good ones: serialise one by one and report the skipped ones.
    const sales: unknown[] = []; const skipped: { id: number; billNo: number; error: string }[] = [];
    for (const b of rows) {
      try { sales.push(...serializeBillsToTallyJson([b], settings)); }
      catch (e) { skipped.push({ id: b.id, billNo: b.billNo, error: e instanceof Error ? e.message : 'Could not export' }); }
    }
    return NextResponse.json({ status: 'success', count: sales.length, sales, skipped }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof TallyExportError) return NextResponse.json({ status: 'error', error: e.message, details: e.details }, { status: 422 });
    return NextResponse.json({ status: 'error', error: 'Could not load sales.' }, { status: 500 });
  }
}
