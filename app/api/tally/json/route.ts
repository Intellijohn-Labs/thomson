import { db } from '../../../../lib/db';
import { serializeBillsToTallyJson, serializeReceiptsToTallyJson } from '../../../../lib/tally-json';
import { NextRequest, NextResponse } from 'next/server';
import { isPushBlocked } from '../../../../lib/tallyStatus';

const parseIds = (s: string | null) => (s ?? '').split(',').map(Number).filter(Boolean);

async function load(type: string, ids: number[]) {
  if (type === 'receipt') {
    const rows = await db.receipt.findMany({ where: { id: { in: ids } }, orderBy: { id: 'asc' }, include: { customer: true } });
    return { rows, build: (rs: typeof rows) => serializeReceiptsToTallyJson(rs) };
  }
  const rows = await db.bill.findMany({
    where: { id: { in: ids } }, orderBy: { billNo: 'asc' },
    include: { customer: true, items: { orderBy: { id: 'asc' }, include: { feedItem: true } } },
  });
  return { rows, build: (rs: typeof rows) => serializeBillsToTallyJson(rs) };
}

/** Download: /api/tally/json?type=sales|receipt&ids=1,2 */
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const type = sp.get('type') === 'receipt' ? 'receipt' : 'sales';
  const { rows, build } = await load(type, parseIds(sp.get('ids')));
  if (!rows.length) return new NextResponse('No records selected', { status: 400 });
  const body = JSON.stringify((build as any)(rows), null, 2);
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="${type === 'receipt' ? 'receipt' : 'Sales'}.json"`,
    },
  });
}

/** Push: body { type, ids, force? } -> POST JSON to TALLY_JSON_ENDPOINT; marks Synced on HTTP success. */
export async function POST(req: NextRequest) {
  const { type: t, ids, force } = await req.json();
  const type = t === 'receipt' ? 'receipt' : 'sales';
  const { rows, build } = await load(type, ids ?? []);
  if (!rows.length) return NextResponse.json({ ok: false, error: 'No records selected' }, { status: 400 });

  const skipped = force ? [] : rows.filter((r: any) => isPushBlocked(r.tallyStatus));
  const todo = rows.filter((r: any) => force || !isPushBlocked(r.tallyStatus));
  const label = (r: any) => (type === 'receipt' ? r.voucherNum : String(r.billNo));
  if (!todo.length) {
    return NextResponse.json({ ok: false, error: 'All selected records were already sent, edited after sync, or need checking. Use force to send anyway (may create duplicates in Tally).', skipped: skipped.map(label) });
  }

  const endpoint = process.env.TALLY_JSON_ENDPOINT;
  if (!endpoint) return NextResponse.json({ ok: false, error: 'TALLY_JSON_ENDPOINT is not configured in .env', skipped: skipped.map(label) });

  try {
    const res = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify((build as any)(todo)), signal: AbortSignal.timeout(20000),
    });
    const text = await res.text();
    if (!res.ok) return NextResponse.json({ ok: false, error: `Endpoint responded ${res.status}: ${text.slice(0, 300)}`, skipped: skipped.map(label) });
    const where = { id: { in: todo.map((r: any) => r.id) } };
    if (type === 'receipt') await db.receipt.updateMany({ where, data: { tallyStatus: 'Synced' } });
    else await db.bill.updateMany({ where, data: { tallyStatus: 'Synced' } });
    return NextResponse.json({ ok: true, sent: todo.length, skipped: skipped.map(label), response: text.slice(0, 300) });
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: 'Could not reach TALLY_JSON_ENDPOINT: ' + (e?.message ?? 'error'), skipped: skipped.map(label) });
  }
}
