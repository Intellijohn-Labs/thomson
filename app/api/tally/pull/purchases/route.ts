import { NextRequest, NextResponse } from 'next/server';
import { db } from '../../../../../lib/db';
import { serializePurchasesToTallyJson } from '../../../../../lib/tally-json';
import { loadTallySettings } from '../../../../../lib/tallySettings';
import { TallyExportError, assertSettings } from '../../../../../lib/tallySettingsDefs';
import { dateRange, requireApiKey } from '../../../../../lib/tallyApi';
import { TS } from '../../../../../lib/tallyStatus';

export const dynamic = 'force-dynamic';

/** Pending purchases in the purchase JSON format (same structure as Sales.json, with supplier fields). ?from=&to= filter by purchase date; ?all=true also returns purchases already synced. */
export async function GET(req: NextRequest) {
  const denied = requireApiKey(req); if (denied) return denied;
  const sp = req.nextUrl.searchParams;
  const range = dateRange(sp);
  if ('error' in range) return NextResponse.json({ status: 'error', error: range.error }, { status: 400 });
  try {
    const settings = await loadTallySettings();
    assertSettings('sales', settings);
    const rows = await db.purchase.findMany({
      where: { ...(sp.get('all') === 'true' ? {} : { tallyStatus: TS.pending }), ...(Object.keys(range.where).length ? { date: range.where } : {}) },
      orderBy: { srNo: 'asc' }, take: 1000,
      include: { items: { orderBy: { id: 'asc' } } },
    });
    // One bad purchase must not block the good ones: serialise one by one and report the skipped ones.
    const purchases: unknown[] = []; const skipped: { id: number; srNo: number; error: string }[] = [];
    for (const p of rows) {
      try { purchases.push(...serializePurchasesToTallyJson([p], settings)); }
      catch (e) { skipped.push({ id: p.id, srNo: p.srNo, error: e instanceof Error ? e.message : 'Could not export' }); }
    }
    return NextResponse.json({ status: 'success', count: purchases.length, purchases, skipped }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    if (e instanceof TallyExportError) return NextResponse.json({ status: 'error', error: e.message, details: e.details }, { status: 422 });
    return NextResponse.json({ status: 'error', error: 'Could not load purchases.' }, { status: 500 });
  }
}
