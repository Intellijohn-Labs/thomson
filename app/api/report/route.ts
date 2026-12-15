import { NextRequest, NextResponse } from 'next/server';
import { buildReport, toCsv } from '../../../lib/reports';

export const dynamic = 'force-dynamic';

/** Excel download: /api/report?slug=credit-statement&from=1&to=50  (CSV with a byte-order mark, opens in Excel). */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const t = await buildReport(sp.get('slug') ?? '', { from: sp.get('from') ?? undefined, to: sp.get('to') ?? undefined, type: sp.get('type') ?? undefined });
  if (!t) return NextResponse.json({ ok: false, error: 'Unknown report' }, { status: 404 });
  return new NextResponse(toCsv(t), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${sp.get('slug')}.csv"` } });
}
